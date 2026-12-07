<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import { authApi, CAMPUS_OPTIONS, type SignupPayload } from '@/api/auth'
import { formErrors, type FieldErrors } from '@/api/http'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()

const form = reactive<SignupPayload>({
  username: '',
  password: '',
  real_name: '',
  student_id: '',
  campus: '',
  class_number: '',
  mattermost_username: '',
  verification_code: '',
})
const FIELDS = [
  'username',
  'password',
  'real_name',
  'student_id',
  'campus',
  'class_number',
  'mattermost_username',
  'verification_code',
]
const errors = ref<FieldErrors>({})
const submitting = ref(false)
const sendingCode = ref(false)
const codeSent = ref(false)
const codeErrors = ref<string[]>([])

watch(
  () => form.mattermost_username,
  () => {
    codeSent.value = false
    codeErrors.value = []
  },
)

async function requestCode() {
  if (sendingCode.value || !form.mattermost_username.trim()) return
  sendingCode.value = true
  codeSent.value = false
  codeErrors.value = []
  delete errors.value.mattermost_username
  delete errors.value.verification_code
  try {
    await authApi.requestMattermostCode(form.mattermost_username)
    codeSent.value = true
    form.verification_code = ''
  } catch (error) {
    codeErrors.value = Object.values(formErrors(error, ['mattermost_username'])).flat()
  } finally {
    sendingCode.value = false
  }
}

async function submit() {
  submitting.value = true
  errors.value = {}
  try {
    await auth.signup(form)
    await router.push({ name: 'avatar' })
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
      Mattermost 사용자 이름(@)
      <input
        v-model="form.mattermost_username"
        autocomplete="off"
        maxlength="65"
        required
        :readonly="sendingCode"
        @keydown.enter.prevent="requestCode"
      />
      <p v-for="message in errors.mattermost_username" :key="message" class="error">{{ message }}</p>
    </label>
    <div class="code-request">
      <button
        class="button"
        type="button"
        :disabled="sendingCode || !form.mattermost_username.trim()"
        @click="requestCode"
      >
        {{ sendingCode ? '보내는 중…' : '인증 코드 받기' }}
      </button>
      <p v-if="codeSent" role="status">Mattermost DM으로 코드를 보냈습니다.</p>
      <p v-for="message in codeErrors" :key="message" class="error">{{ message }}</p>
    </div>
    <label class="field">
      인증 코드
      <input
        v-model.trim="form.verification_code"
        inputmode="numeric"
        autocomplete="one-time-code"
        required
      />
      <p v-for="message in errors.verification_code" :key="message" class="error">{{ message }}</p>
    </label>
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

<style scoped>
.code-request {
  margin-bottom: 16px;
}
</style>
