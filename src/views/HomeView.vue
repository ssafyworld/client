<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'

import { CAMPUS_OPTIONS } from '@/api/auth'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()
const error = ref('')

const campusLabel = computed(
  () => CAMPUS_OPTIONS.find((campus) => campus.value === auth.user?.campus)?.label,
)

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
  <section v-if="auth.user" class="card">
    <h1>{{ auth.user.nickname ?? auth.user.username }}님, 환영합니다</h1>
    <dl class="profile">
      <dt>아이디</dt>
      <dd>{{ auth.user.username }}</dd>
      <dt>이름</dt>
      <dd>{{ auth.user.real_name }}</dd>
      <dt>학번</dt>
      <dd>{{ auth.user.student_id }}</dd>
      <dt>캠퍼스</dt>
      <dd>{{ campusLabel }}</dd>
      <dt>반</dt>
      <dd>{{ auth.user.class_number }}반</dd>
    </dl>
    <p v-if="error" class="error">{{ error }}</p>
    <button class="button" @click="logout">로그아웃</button>
  </section>
</template>

<style scoped>
.profile {
  display: grid;
  grid-template-columns: 80px 1fr;
  gap: 8px;
  margin: 0 0 24px;
}

.profile dt {
  color: #6b7385;
}

.profile dd {
  margin: 0;
}
</style>
