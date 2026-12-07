import { defineStore } from 'pinia'
import { ref } from 'vue'

import { type AppearancePatch, authApi, type LoginPayload, type Me, type SignupPayload } from '@/api/auth'
import { ApiError } from '@/api/http'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<Me | null>(null)
  let initialized: Promise<void> | null = null

  function init() {
    initialized ??= authApi
      .me()
      .then((me) => {
        user.value = me
      })
      .catch((error: unknown) => {
        user.value = null
        if (!(error instanceof ApiError && error.status === 403)) initialized = null
      })
    return initialized
  }

  async function signup(payload: SignupPayload) {
    user.value = await authApi.signup(payload)
  }

  async function login(payload: LoginPayload) {
    user.value = await authApi.login(payload)
  }

  async function refresh() {
    user.value = await authApi.me()
  }

  async function setNickname(nickname: string) {
    user.value = await authApi.setNickname(nickname)
  }

  async function updateAppearance(patch: AppearancePatch) {
    user.value = await authApi.updateAppearance(patch)
  }

  async function logout() {
    try {
      await authApi.logout()
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 403)) throw error
    }
    user.value = null
  }

  return { user, init, signup, login, refresh, setNickname, updateAppearance, logout }
})
