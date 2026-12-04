import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useStudyStore = defineStore('study', () => {
  const totalMs = ref(0)
  const balanceMs = ref(0)

  function addStudyTime(ms: number) {
    if (!Number.isFinite(ms) || ms <= 0) return
    totalMs.value += ms
    balanceMs.value += ms
  }

  function reset() {
    totalMs.value = 0
    balanceMs.value = 0
  }

  return { totalMs, balanceMs, addStudyTime, reset }
})
