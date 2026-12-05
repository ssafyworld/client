import { defineStore } from 'pinia'
import { ref } from 'vue'

import type { StudyStat } from '@/api/study'

export const useStudyStore = defineStore('study', () => {
  const totalMs = ref(0)
  const balanceMs = ref(0)
  const studying = ref(false)

  function setStats(stat: Pick<StudyStat, 'total_ms' | 'balance_ms'>) {
    totalMs.value = stat.total_ms
    balanceMs.value = stat.balance_ms
  }

  function reset() {
    totalMs.value = 0
    balanceMs.value = 0
    studying.value = false
  }

  return { totalMs, balanceMs, studying, setStats, reset }
})
