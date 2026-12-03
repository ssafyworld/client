<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'

import { formErrors, type FieldErrors } from '@/api/http'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()

const form = reactive({ username: '', password: '' })
const FIELDS = ['username', 'password']
const errors = ref<FieldErrors>({})
const submitting = ref(false)

async function submit() {
  submitting.value = true
  errors.value = {}
  try {
    await auth.login(form)
    await router.push({ name: 'home' })
  } catch (error) {
    errors.value = formErrors(error, FIELDS)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <form class="card" @submit.prevent="submit">
    <h1>로그인</h1>
    <label class="field">
      아이디
      <input v-model="form.username" autocomplete="username" required />
      <p v-for="message in errors.username" :key="message" class="error">{{ message }}</p>
    </label>
    <label class="field">
      비밀번호
      <input v-model="form.password" type="password" autocomplete="current-password" required />
      <p v-for="message in errors.password" :key="message" class="error">{{ message }}</p>
    </label>
    <p v-for="message in errors.form" :key="message" class="error">{{ message }}</p>
    <button class="button" :disabled="submitting">로그인</button>
    <p class="footer">계정이 없나요? <RouterLink :to="{ name: 'signup' }">회원가입</RouterLink></p>
  </form>
</template>
