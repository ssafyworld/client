const CYCLE_MS = 90 * 60_000
const GAME_MINUTES_PER_REAL_MINUTE = 16
const DAY_MINUTES = 24 * 60
const CYCLE_START_MINUTES = 6 * 60
const STEP_MINUTES = 10
const WEEKDAYS = '일월화수목금토'

export function gameMinutesAt(serverNow: number) {
  const elapsed = ((serverNow % CYCLE_MS) / 60_000) * GAME_MINUTES_PER_REAL_MINUTE
  return Math.floor(elapsed + CYCLE_START_MINUTES) % DAY_MINUTES
}

export function formatGameClock(minutes: number) {
  const stepped = Math.floor(minutes / STEP_MINUTES) * STEP_MINUTES
  const hour = Math.floor(stepped / 60)
  const period = hour < 12 ? '오전' : '오후'
  return `${period} ${hour % 12 || 12}:${String(stepped % 60).padStart(2, '0')}`
}

export function formatDate(date: Date) {
  return `${date.getMonth() + 1}.${date.getDate()} ${WEEKDAYS[date.getDay()]}`
}
