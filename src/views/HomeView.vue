<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import PhaserGame from '@/components/PhaserGame.vue'
import { ApiError } from '@/api/http'
import { EventBus } from '@/game/EventBus'
import { PLAYER_COLORS, PLAYER_NAME, STUDY_ENDED, STUDY_STOP } from '@/game/objects/Player'
import { COSTUME_SAVE, COSTUME_SAVE_SETTLED } from '@/game/ui/CostumePanel'
import { useAuthStore } from '@/stores/auth'
import { useStudyStore } from '@/stores/study'
import { formatDuration } from '@/utils/duration'

const TOAST_MS = 3000

const auth = useAuthStore()
const study = useStudyStore()
const router = useRouter()
const error = ref('')
const savingCostume = ref(false)
const toast = ref('')
let toastTimer: ReturnType<typeof setTimeout> | undefined
const displayName = computed(() => auth.user?.nickname ?? '')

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
  } catch (saveError) {
    showToast(saveError instanceof ApiError ? saveError.message : '서버에 연결할 수 없습니다.')
  } finally {
    savingCostume.value = false
    EventBus.emit(COSTUME_SAVE_SETTLED)
  }
}

onMounted(() => {
  EventBus.on(STUDY_ENDED, study.addStudyTime)
  EventBus.on(COSTUME_SAVE, saveCostume)
})
onBeforeUnmount(() => {
  EventBus.emit(STUDY_STOP)
  EventBus.off(STUDY_ENDED, study.addStudyTime)
  EventBus.off(COSTUME_SAVE, saveCostume)
  clearTimeout(toastTimer)
})

async function logout() {
  if (savingCostume.value) return
  error.value = ''
  EventBus.emit(STUDY_STOP)
  try {
    await auth.logout()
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
      <button class="logout" :disabled="savingCostume" @click="logout">로그아웃</button>
    </div>
    <p v-if="error" class="error hud-error">{{ error }}</p>
    <div v-if="savingCostume" class="saving">
      <span class="spinner" />
      <span>요청 중...</span>
    </div>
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

.study-time {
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
