<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'

import PhaserGame from '@/components/PhaserGame.vue'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()
const error = ref('')

async function logout() {
  error.value = ''
  try {
    await auth.logout()
    await router.push({ name: 'login' })
  } catch {
    error.value = '로그아웃에 실패했습니다.'
  }
}
</script>

<template>
  <section class="world">
    <PhaserGame />
    <div v-if="auth.user" class="hud">
      <span class="nickname">{{ auth.user.nickname ?? auth.user.username }}</span>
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
