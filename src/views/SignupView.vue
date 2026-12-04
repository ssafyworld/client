<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'

import { CAMPUS_OPTIONS, type SignupPayload } from '@/api/auth'
import { formErrors, type FieldErrors } from '@/api/http'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()

const form = reactive<SignupPayload>({
  username: '',
  password: '',
  nickname: '',
  real_name: '',
  student_id: '',
  campus: '',
  class_number: '',
})
const FIELDS = ['username', 'password', 'nickname', 'real_name', 'student_id', 'campus', 'class_number']
const errors = ref<FieldErrors>({})
const submitting = ref(false)

async function submit() {
  submitting.value = true
  errors.value = {}
  try {
    await auth.signup(form)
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
    <h1>회원가입</h1>
    <label class="field">
      아이디
      <input v-model="form.username" autocomplete="username" maxlength="30" required />
      <p v-for="message in errors.username" :key="message" class="error">{{ message }}</p>
    </label>
    <label class="field">
      비밀번호
      <input v-model="form.password" type="password" autocomplete="new-password" required />
      <p v-for="message in errors.password" :key="message" class="error">{{ message }}</p>
    </label>
    <label class="field">
      닉네임
      <input v-model="form.nickname" maxlength="20" required />
      <p v-for="message in errors.nickname" :key="message" class="error">{{ message }}</p>
    </label>
    <label class="field">
      이름
      <input v-model="form.real_name" autocomplete="name" maxlength="30" required />
      <p v-for="message in errors.real_name" :key="message" class="error">{{ message }}</p>
    </label>
    <label class="field">
      학번
      <input v-model="form.student_id" inputmode="numeric" maxlength="7" required />
      <p v-for="message in errors.student_id" :key="message" class="error">{{ message }}</p>
    </label>
    <label class="field">
      캠퍼스
      <select v-model="form.campus" required>
        <option value="" disabled>선택하세요</option>
        <option v-for="campus in CAMPUS_OPTIONS" :key="campus.value" :value="campus.value">
          {{ campus.label }}
        </option>
      </select>
      <p v-for="message in errors.campus" :key="message" class="error">{{ message }}</p>
    </label>
    <label class="field">
      반
      <input v-model.number="form.class_number" type="number" min="1" required />
      <p v-for="message in errors.class_number" :key="message" class="error">{{ message }}</p>
    </label>
    <p v-for="message in errors.form" :key="message" class="error">{{ message }}</p>
    <button class="button" :disabled="submitting">가입하기</button>
    <p class="footer">이미 계정이 있나요? <RouterLink :to="{ name: 'login' }">로그인</RouterLink></p>
  </form>
</template>
