<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import ChatPanel from '@/components/ChatPanel.vue'
import PhaserGame from '@/components/PhaserGame.vue'
import { ApiError } from '@/api/http'
import { studyApi } from '@/api/study'
import { EventBus } from '@/game/EventBus'
import {
  PLAYER_COLORS,
  PLAYER_NAME,
  STUDY_START_FAILED,
  STUDY_START_REQUEST,
  STUDY_STARTED,
  STUDY_STOP_REQUEST,
  STUDY_STOPPED,
} from '@/game/objects/Player'
import { COSTUME_SAVE, COSTUME_SAVE_SETTLED } from '@/game/ui/CostumePanel'
import {
  WORLD_GAME_TIME,
  connectWorld,
  disconnectWorld,
  getGameTime,
  sendPresenceRefresh,
  serverNow,
  type GamePhase,
  type GameTime,
} from '@/realtime/world'
import { useAuthStore } from '@/stores/auth'
import { useStudyStore } from '@/stores/study'
import { formatDuration } from '@/utils/duration'

const TOAST_MS = 3000
const CLOCK_TICK_MS = 1000
const PHASE_LABELS: Record<GamePhase, string> = {
  sunrise: '해돋이',
  day: '낮',
  sunset: '해질녘',
  night: '밤',
}

const auth = useAuthStore()
const study = useStudyStore()
const router = useRouter()
const error = ref('')
const savingCostume = ref(false)
const toast = ref('')
let toastTimer: ReturnType<typeof setTimeout> | undefined
let stopping: Promise<void> | null = null
const displayName = computed(() => auth.user?.nickname ?? '')
const gameTime = ref<GameTime | null>(getGameTime())
const clock = ref(serverNow())
let clockTimer: ReturnType<typeof setInterval> | undefined
const phaseLabel = computed(() => (gameTime.value ? PHASE_LABELS[gameTime.value.phase] : ''))
const phaseRemaining = computed(() => (gameTime.value ? formatDuration(gameTime.value.endsAt - clock.value) : ''))

function onGameTime(next: GameTime | null) {
  gameTime.value = next
  clock.value = serverNow()
}

const avatarColors = computed(() => auth.user?.avatar_colors ?? undefined)

function sendName() {
  EventBus.emit(PLAYER_NAME, displayName.value)
}

function sendColors() {
  EventBus.emit(PLAYER_COLORS, avatarColors.value)
}

function onSceneReady() {
  sendName()
  sendColors()
}

watch(displayName, sendName)
watch(avatarColors, sendColors)

function showToast(message: string) {
  clearTimeout(toastTimer)
  toast.value = message
  toastTimer = setTimeout(() => (toast.value = ''), TOAST_MS)
}

async function saveCostume(colors: string[]) {
  savingCostume.value = true
  try {
    await auth.setAvatarColors(colors)
    sendPresenceRefresh()
  } catch (saveError) {
    showToast(saveError instanceof ApiError ? saveError.message : '서버에 연결할 수 없습니다.')
  } finally {
    savingCostume.value = false
    EventBus.emit(COSTUME_SAVE_SETTLED)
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
  EventBus.on(COSTUME_SAVE, saveCostume)
  EventBus.on(WORLD_GAME_TIME, onGameTime)
  clockTimer = setInterval(() => (clock.value = serverNow()), CLOCK_TICK_MS)
  window.addEventListener('pagehide', onPageHide)
  window.addEventListener('pageshow', onPageShow)
  void loadStudyStats()
  void connectWorld()
})
onBeforeUnmount(() => {
  if (study.studying) void stopStudy()
  void disconnectWorld()
  EventBus.off(STUDY_START_REQUEST, startStudy)
  EventBus.off(STUDY_STOP_REQUEST, stopStudy)
  EventBus.off(COSTUME_SAVE, saveCostume)
  EventBus.off(WORLD_GAME_TIME, onGameTime)
  clearInterval(clockTimer)
  window.removeEventListener('pagehide', onPageHide)
  window.removeEventListener('pageshow', onPageShow)
  clearTimeout(toastTimer)
})

async function logout() {
  if (savingCostume.value) return
  error.value = ''
  if (study.studying) await stopStudy()
  try {
    await auth.logout()
    await disconnectWorld()
    study.reset()
    await router.push({ name: 'login' })
  } catch {
    error.value = '로그아웃에 실패했습니다.'
  }
}
</script>

<template>
  <section class="world">
    <PhaserGame @scene-ready="onSceneReady" />
    <div v-if="auth.user" class="hud">
      <span class="nickname">{{ displayName }}</span>
      <span class="study-time" title="총 공부 시간 / 남은 공부 시간">
        총 {{ formatDuration(study.totalMs) }} / 남은 {{ formatDuration(study.balanceMs) }}
      </span>
      <span v-if="gameTime" class="game-time" title="게임 시간 / 다음 단계까지">
        {{ phaseLabel }} {{ phaseRemaining }}
      </span>
      <button class="logout" :disabled="savingCostume" @click="logout">로그아웃</button>
    </div>
    <p v-if="error" class="error hud-error">{{ error }}</p>
    <div v-if="savingCostume" class="saving">
      <span class="spinner" />
      <span>요청 중...</span>
    </div>
    <ChatPanel v-if="auth.user" />
    <p v-if="toast" class="toast">{{ toast }}</p>
  </section>
</template>

<style scoped>
.world {
  position: fixed;
  inset: 0;
  background: #1f2430;
}

.hud {
  position: absolute;
  top: 16px;
  right: 16px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  max-width: 280px;
  padding: 8px 12px;
  border-radius: 8px;
  background: rgb(255 255 255 / 90%);
  font-size: 14px;
}

.study-time,
.game-time {
  font-variant-numeric: tabular-nums;
}

.logout {
  padding: 6px 10px;
  border: 0;
  border-radius: 6px;
  background: #3396f4;
  color: #fff;
  font-size: 13px;
  cursor: pointer;
}

.logout:disabled {
  opacity: 0.5;
  cursor: default;
}

.saving {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  background: rgb(0 0 0 / 40%);
  color: #fff;
  font-size: 18px;
}

.spinner {
  width: 24px;
  height: 24px;
  border: 3px solid rgb(255 255 255 / 30%);
  border-top-color: #fff;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.toast {
  position: absolute;
  bottom: 32px;
  left: 50%;
  transform: translateX(-50%);
  padding: 8px 14px;
  border-radius: 6px;
  background: #2b2233;
  color: #ff8a80;
}

.hud-error {
  position: absolute;
  top: 64px;
  right: 16px;
  padding: 6px 10px;
  border-radius: 6px;
  background: #fff;
}
</style>
