<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import PhaserGame from '@/components/PhaserGame.vue'
import { EventBus } from '@/game/EventBus'
import { PLAYER_NAME, STUDY_ENDED, STUDY_STOP } from '@/game/objects/Player'
import { useAuthStore } from '@/stores/auth'
import { useStudyStore } from '@/stores/study'
import { formatDuration } from '@/utils/duration'

const auth = useAuthStore()
const study = useStudyStore()
const router = useRouter()
const error = ref('')
const displayName = computed(() => (auth.user ? (auth.user.nickname ?? auth.user.username) : ''))

function sendName() {
  EventBus.emit(PLAYER_NAME, displayName.value)
}

watch(displayName, sendName)

onMounted(() => EventBus.on(STUDY_ENDED, study.addStudyTime))
onBeforeUnmount(() => {
  EventBus.emit(STUDY_STOP)
  EventBus.off(STUDY_ENDED, study.addStudyTime)
})

function changeBodyColor(event: Event) {
  EventBus.emit('avatar-color', (event.target as HTMLInputElement).value)
}

async function logout() {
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
    <PhaserGame @scene-ready="sendName" />
    <div v-if="auth.user" class="hud">
      <input class="body-color" type="color" value="#ffb0a9" title="몸통 색" @change="changeBodyColor" />
      <span class="nickname">{{ displayName }}</span>
      <span class="study-time" title="총 공부 시간 / 남은 공부 시간">
        총 {{ formatDuration(study.totalMs) }} / 남은 {{ formatDuration(study.balanceMs) }}
      </span>
      <button class="logout" @click="logout">로그아웃</button>
    </div>
    <p v-if="error" class="error hud-error">{{ error }}</p>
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

.body-color {
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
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

.hud-error {
  position: absolute;
  top: 64px;
  right: 16px;
  padding: 6px 10px;
  border-radius: 6px;
  background: #fff;
}
</style>
