<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import PhaserGame from '@/components/PhaserGame.vue'
import type { AppearancePatch } from '@/api/auth'
import { ApiError } from '@/api/http'
import { studyApi } from '@/api/study'
import { EventBus } from '@/game/EventBus'
import { HUD_LOGOUT, resetHud, updateHud } from '@/game/hud/hudState'
import {
  PLAYER_COLORS,
  PLAYER_EXPRESSION,
  PLAYER_NAME,
  STUDY_START_FAILED,
  STUDY_START_REQUEST,
  STUDY_STARTED,
  STUDY_STOP_REQUEST,
  STUDY_STOPPED,
} from '@/game/objects/Player'
import { WARDROBE_SAVE } from '@/game/ui/WardrobePanel'
import { connectWorld, disconnectWorld, sendPresenceRefresh } from '@/realtime/world'
import { useAuthStore } from '@/stores/auth'
import { useStudyStore } from '@/stores/study'

const auth = useAuthStore()
const study = useStudyStore()
const router = useRouter()
const savingWardrobe = ref(false)
let stopping: Promise<void> | null = null
let disposed = false
const displayName = computed(() => auth.user?.nickname ?? '')

const avatarColors = computed(() => auth.user?.avatar_colors ?? undefined)
const avatarExpression = computed(() => auth.user?.expression)

watch(
  () => ({
    nickname: displayName.value,
    totalMs: study.totalMs,
    balanceMs: study.balanceMs,
    studying: study.studying,
    saving: savingWardrobe.value,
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

function onSceneReady() {
  sendName()
  sendColors()
  sendExpression()
}

watch(displayName, sendName)
watch(avatarColors, sendColors)
watch(avatarExpression, sendExpression)

function showToast(message: string) {
  if (disposed) return
  updateHud({ toast: { message, at: performance.now() } })
}

async function saveWardrobe(patch: AppearancePatch) {
  savingWardrobe.value = true
  try {
    await auth.updateAppearance(patch)
    sendPresenceRefresh()
  } catch (saveError) {
    showToast(saveError instanceof ApiError ? saveError.message : '서버에 연결할 수 없습니다.')
  } finally {
    savingWardrobe.value = false
  }
}

async function loadStudyStats() {
  try {
    study.setStats(await studyApi.get())
  } catch {
    showToast('공부 시간을 불러오지 못했습니다.')
  }
}

async function startStudy() {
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
  stopping ??= studyApi
    .stop()
    .then(study.setStats)
    .catch(() => showToast('공부 시간 저장에 실패했습니다.'))
    .finally(() => {
      study.studying = false
      sendPresenceRefresh()
      stopping = null
      EventBus.emit(STUDY_STOPPED)
    })
  return stopping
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
  EventBus.on(HUD_LOGOUT, logout)
  window.addEventListener('pagehide', onPageHide)
  window.addEventListener('pageshow', onPageShow)
  void loadStudyStats()
  void connectWorld()
})
onBeforeUnmount(() => {
  disposed = true
  if (study.studying) void stopStudy()
  void disconnectWorld()
  EventBus.off(STUDY_START_REQUEST, startStudy)
  EventBus.off(STUDY_STOP_REQUEST, stopStudy)
  EventBus.off(WARDROBE_SAVE, saveWardrobe)
  EventBus.off(HUD_LOGOUT, logout)
  window.removeEventListener('pagehide', onPageHide)
  window.removeEventListener('pageshow', onPageShow)
  resetHud()
})

async function logout() {
  if (savingWardrobe.value) return
  if (study.studying) await stopStudy()
  try {
    await auth.logout()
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
