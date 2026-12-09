<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import PhaserGame from '@/components/PhaserGame.vue'
import type { AppearancePatch } from '@/api/auth'
import { ApiError } from '@/api/http'
import { studyApi } from '@/api/study'
import { EventBus } from '@/game/EventBus'
import { HUD_LOGOUT, resetHud, updateHud } from '@/game/hud/hudState'
import { SHOP_LOAD, SHOP_PURCHASE } from '@/game/hud/panels/ShopPanel'
import {
  PLAYER_COLORS,
  PLAYER_EQUIPMENT,
  PLAYER_EXPRESSION,
  PLAYER_NAME,
  STUDY_START_FAILED,
  STUDY_START_REQUEST,
  STUDY_STARTED,
  STUDY_STOP_REQUEST,
  STUDY_STOPPED,
} from '@/game/objects/Player'
import { WARDROBE_SAVE } from '@/game/ui/WardrobePanel'
import {
  connectSurvival,
  leaveSurvival,
  prepareSurvival,
  SURVIVAL_BALANCE,
  SURVIVAL_EXIT,
} from '@/realtime/survival'
import {
  connectWorld,
  disconnectWorld,
  sendPresenceRefresh,
  WORLD_STATUS,
  WORLD_STUDY_SYNC,
  WORLD_SURVIVAL_GO,
  type WorldStatus,
} from '@/realtime/world'
import { useAuthStore } from '@/stores/auth'
import { useShopStore } from '@/stores/shop'
import { useStudyStore } from '@/stores/study'

const auth = useAuthStore()
const study = useStudyStore()
const shop = useShopStore()
const router = useRouter()
const saving = ref(false)
const stoppingStudy = ref(false)
let stopping: Promise<void> | null = null
let starting: Promise<void> | null = null
let attemptedMatch: number | null = null
let statsStale = false
let disposed = false
const displayName = computed(() => auth.user?.nickname ?? '')

const avatarColors = computed(() => auth.user?.avatar_colors ?? undefined)
const avatarExpression = computed(() => auth.user?.expression)
const avatarEquipment = computed(() => auth.user?.equipment)

watch(
  () => ({
    nickname: displayName.value,
    totalMs: study.totalMs,
    balanceMs: study.balanceMs - study.debtMs,
    studying: study.studying,
    saving: saving.value || stoppingStudy.value,
    shopItems: shop.items,
  }),
  updateHud,
  { immediate: true },
)

function sendName() {
  EventBus.emit(PLAYER_NAME, displayName.value)
}

function sendColors() {
  EventBus.emit(PLAYER_COLORS, avatarColors.value)
}

function sendExpression() {
  EventBus.emit(PLAYER_EXPRESSION, avatarExpression.value)
}

function sendEquipment() {
  EventBus.emit(PLAYER_EQUIPMENT, avatarEquipment.value)
}

function onSceneReady() {
  sendName()
  sendColors()
  sendExpression()
  sendEquipment()
}

watch(displayName, sendName)
watch(avatarColors, sendColors)
watch(avatarExpression, sendExpression)
watch(avatarEquipment, sendEquipment)

function showToast(message: string) {
  if (disposed) return
  updateHud({ toast: { message, at: performance.now() } })
}

async function saveWardrobe(patch: AppearancePatch) {
  saving.value = true
  try {
    await auth.updateAppearance(patch)
    sendPresenceRefresh()
  } catch (saveError) {
    showToast(saveError instanceof ApiError ? saveError.message : '서버에 연결할 수 없습니다.')
  } finally {
    saving.value = false
  }
}

async function loadShop() {
  try {
    const balanceMs = await shop.load()
    if (balanceMs !== null) study.balanceMs = balanceMs
  } catch {
    showToast('아이템 목록을 불러오지 못했습니다.')
  }
}

async function purchaseItem(itemId: string) {
  saving.value = true
  try {
    study.balanceMs = await shop.purchase(itemId)
  } catch (purchaseError) {
    await loadShop()
    showToast(purchaseError instanceof ApiError ? purchaseError.message : '서버에 연결할 수 없습니다.')
  } finally {
    saving.value = false
  }
}

async function loadStudyStats() {
  try {
    study.setStats(await studyApi.get())
  } catch {
    showToast('공부 시간을 불러오지 못했습니다.')
  }
}

async function syncStudy() {
  if (!study.studying) return
  try {
    const stat = await studyApi.get()
    if (!study.studying || stopping || stat.studying) return
    study.setStats(stat)
    study.studying = false
    sendPresenceRefresh()
    EventBus.emit(STUDY_STOPPED)
    showToast('연결이 끊겨 공부가 종료되었습니다.')
  } catch {
    showToast('공부 상태를 확인하지 못했습니다.')
  }
}

function startStudy() {
  starting = requestStudyStart().finally(() => {
    starting = null
  })
}

async function requestStudyStart() {
  try {
    study.setStats(await studyApi.start())
    study.studying = true
    sendPresenceRefresh()
    EventBus.emit(STUDY_STARTED)
  } catch (startError) {
    EventBus.emit(STUDY_START_FAILED)
    showToast(startError instanceof ApiError ? startError.message : '서버에 연결할 수 없습니다.')
  }
}

function stopStudy() {
  stoppingStudy.value = true
  stopping ??= studyApi
    .stop()
    .then(study.setStats)
    .catch((stopError) => {
      if (stopError instanceof ApiError && stopError.status === 409) return loadStudyStats()
      showToast('공부 시간 저장에 실패했습니다.')
    })
    .finally(() => {
      study.studying = false
      sendPresenceRefresh()
      stopping = null
      stoppingStudy.value = false
      EventBus.emit(STUDY_STOPPED)
    })
  return stopping
}

async function enterSurvival(match: number) {
  if (match === attemptedMatch) return
  attemptedMatch = match
  prepareSurvival()
  await starting
  if (study.studying) await stopStudy()
  await disconnectWorld()
  if (disposed) return
  await connectSurvival(match)
}

function exitSurvival(message: string) {
  statsStale = true
  showToast(message)
  void connectWorld()
}

function onWorldStatus(status: WorldStatus) {
  if (status !== 'online' || !statsStale) return
  statsStale = false
  void loadStudyStats()
}

function onPageHide() {
  if (!study.studying) return
  studyApi.stopOnUnload()
  study.studying = false
  EventBus.emit(STUDY_STOPPED)
}

function onPageShow(event: PageTransitionEvent) {
  if (event.persisted) void loadStudyStats()
}

onMounted(() => {
  EventBus.on(STUDY_START_REQUEST, startStudy)
  EventBus.on(STUDY_STOP_REQUEST, stopStudy)
  EventBus.on(WARDROBE_SAVE, saveWardrobe)
  EventBus.on(SHOP_LOAD, loadShop)
  EventBus.on(SHOP_PURCHASE, purchaseItem)
  EventBus.on(HUD_LOGOUT, logout)
  EventBus.on(WORLD_STUDY_SYNC, syncStudy)
  EventBus.on(WORLD_STATUS, onWorldStatus)
  EventBus.on(WORLD_SURVIVAL_GO, enterSurvival)
  EventBus.on(SURVIVAL_EXIT, exitSurvival)
  EventBus.on(SURVIVAL_BALANCE, study.applyStolenBalance)
  window.addEventListener('pagehide', onPageHide)
  window.addEventListener('pageshow', onPageShow)
  void loadStudyStats()
  void connectWorld()
})
onBeforeUnmount(() => {
  disposed = true
  if (study.studying) void stopStudy()
  void leaveSurvival()
  void disconnectWorld()
  EventBus.off(STUDY_START_REQUEST, startStudy)
  EventBus.off(STUDY_STOP_REQUEST, stopStudy)
  EventBus.off(WARDROBE_SAVE, saveWardrobe)
  EventBus.off(SHOP_LOAD, loadShop)
  EventBus.off(SHOP_PURCHASE, purchaseItem)
  EventBus.off(HUD_LOGOUT, logout)
  EventBus.off(WORLD_STUDY_SYNC, syncStudy)
  EventBus.off(WORLD_STATUS, onWorldStatus)
  EventBus.off(WORLD_SURVIVAL_GO, enterSurvival)
  EventBus.off(SURVIVAL_EXIT, exitSurvival)
  EventBus.off(SURVIVAL_BALANCE, study.applyStolenBalance)
  window.removeEventListener('pagehide', onPageHide)
  window.removeEventListener('pageshow', onPageShow)
  shop.reset()
  resetHud()
})

async function logout() {
  if (saving.value) return
  if (study.studying) await stopStudy()
  try {
    await auth.logout()
    await leaveSurvival()
    await disconnectWorld()
    study.reset()
    await router.push({ name: 'login' })
  } catch {
    showToast('로그아웃에 실패했습니다.')
  }
}
</script>

<template>
  <section class="world">
    <PhaserGame @scene-ready="onSceneReady" />
  </section>
</template>

<style scoped>
.world {
  position: fixed;
  inset: 0;
  background: #1f2430;
}
</style>
