import { defineStore } from 'pinia'
import { ref } from 'vue'

import type { StolenBalance, StudyStat } from '@/api/study'

export const useStudyStore = defineStore('study', () => {
  const totalMs = ref(0)
  const balanceMs = ref(0)
  const debtMs = ref(0)
  const studying = ref(false)
  let stealSeq = 0

  function setStats(stat: Pick<StudyStat, 'total_ms' | 'balance_ms' | 'debt_ms'>) {
    totalMs.value = stat.total_ms
    balanceMs.value = stat.balance_ms
    debtMs.value = stat.debt_ms
  }

  function applyStolenBalance(balance: StolenBalance) {
    if (balance.steal_seq <= stealSeq) return
    stealSeq = balance.steal_seq
    balanceMs.value = balance.balance_ms
    debtMs.value = balance.debt_ms
  }

  function reset() {
    stealSeq = 0
    totalMs.value = 0
    balanceMs.value = 0
    debtMs.value = 0
    studying.value = false
  }

  return { totalMs, balanceMs, debtMs, studying, setStats, applyStolenBalance, reset }
})
