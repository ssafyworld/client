import { request, sendKeepalive } from './http'

const START_TIMEOUT_MS = 5000

export interface StudyStat {
  total_ms: number
  balance_ms: number
  debt_ms: number
  studying: boolean
}

export interface StolenBalance {
  balance_ms: number
  debt_ms: number
  steal_seq: number
}

export interface StudyStopResult extends StudyStat {
  elapsed_ms: number
}

export const studyApi = {
  get: () => request<StudyStat>('GET', '/api/study/'),
  start: () => request<StudyStat>('POST', '/api/study/start/', undefined, { timeoutMs: START_TIMEOUT_MS }),
  stop: () => request<StudyStopResult>('POST', '/api/study/stop/'),
  stopOnUnload: () => sendKeepalive('POST', '/api/study/stop/'),
}
