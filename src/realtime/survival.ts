import { Callbacks, type Room } from '@colyseus/sdk'

import type { StolenBalance } from '@/api/study'
import { EventBus } from '@/game/EventBus'
import {
  type GameTime,
  type GameTimeSchema,
  getClient,
  type MoveMessage,
  type PlayerSnapshot,
  toGameTime,
} from '@/realtime/world'
import { formatDuration } from '@/utils/duration'

const ROOM_NAME = 'survival'

export const SURVIVAL_STATUS = 'survival:status'
export const SURVIVAL_PLAYER_ADD = 'survival:player-add'
export const SURVIVAL_PLAYER_CHANGE = 'survival:player-change'
export const SURVIVAL_PLAYER_REMOVE = 'survival:player-remove'
export const SURVIVAL_CORRECTION = 'survival:correction'
export const SURVIVAL_NOTICE = 'survival:notice'
export const SURVIVAL_EXIT = 'survival:exit'
export const SURVIVAL_BALANCE = 'survival:balance'
export const SURVIVAL_HIT = 'survival:hit'

export const SURVIVAL_HEARTS = 5
export const SURVIVAL_COOLDOWN_MS = 500
export const SURVIVAL_STEAL_MS = 5000

export type SurvivalStatus = 'idle' | 'joining' | 'active'
export type SurvivalPhase = 'waiting' | 'fighting' | 'ended'

export interface FighterSnapshot extends PlayerSnapshot {
  hearts: number
  stunnedUntil: number
  stealTarget: string
  stealEndsAt: number
  attackSeq: number
}

export interface SurvivalInfo {
  phase: SurvivalPhase
  fightStartsAt: number
  matchEndsAt: number
}

type SurvivalSchema = SurvivalInfo & GameTimeSchema

interface FighterSchema {
  nickname: string
  colors: Iterable<string>
  x: number
  y: number
  vx: number
  vy: number
  facing: string
  moving: boolean
  expression: string
  hat: string
  glasses: string
  top: string
  weapon: string
  hearts: number
  stunnedUntil: number
  stealTarget: string
  stealEndsAt: number
  attackSeq: number
}

export interface HitMessage {
  attacker: string
  target: string
  x: number
  y: number
  knockSeq: number
}

interface StealMessage {
  amountMs: number
  nickname: string
  balance: StolenBalance
}

interface StateCallbacks {
  onAdd: (
    property: 'players',
    handler: (player: FighterSchema, sessionId: string) => void,
    immediate?: boolean,
  ) => () => void
  onRemove: (property: 'players', handler: (player: FighterSchema, sessionId: string) => void) => () => void
  onChange: (instance: FighterSchema | SurvivalSchema, handler: () => void) => () => void
}

const JOIN_FAILURES: Record<string, string> = {
  'survival-not-invited': '초대받지 않아 입장할 수 없습니다.',
  'survival-left': '이번 판에는 다시 입장할 수 없습니다.',
  'survival-closed': '입장 시간이 지났습니다.',
  'already-connected': '이미 다른 곳에서 접속 중입니다.',
  'api-unavailable': '서버가 응답하지 않습니다.',
}

let room: Room | null = null
let status: SurvivalStatus = 'idle'
let generation = 0
let info: SurvivalInfo | null = null
let gameTime: GameTime | null = null
let serverOffsetMs = 0
let lastAttackAt = 0
let knockSeq = 0
const fighters = new Map<string, FighterSnapshot>()

function setStatus(next: SurvivalStatus) {
  status = next
  EventBus.emit(SURVIVAL_STATUS, next)
}

function reset() {
  room = null
  info = null
  gameTime = null
  serverOffsetMs = 0
  lastAttackAt = 0
  knockSeq = 0
  for (const sessionId of Array.from(fighters.keys())) EventBus.emit(SURVIVAL_PLAYER_REMOVE, sessionId)
  fighters.clear()
  setStatus('idle')
}

function toSnapshot(sessionId: string, player: FighterSchema): FighterSnapshot {
  return {
    sessionId,
    nickname: player.nickname,
    colors: Array.from(player.colors),
    x: player.x,
    y: player.y,
    vx: player.vx,
    vy: player.vy,
    facing: player.facing === 'left' ? 'left' : 'right',
    moving: player.moving,
    studying: false,
    studyStartedAt: null,
    expression: player.expression,
    equipment: {
      hat: player.hat || null,
      glasses: player.glasses || null,
      top: player.top || null,
      weapon: player.weapon || null,
    },
    hearts: player.hearts,
    stunnedUntil: player.stunnedUntil,
    stealTarget: player.stealTarget,
    stealEndsAt: player.stealEndsAt,
    attackSeq: player.attackSeq,
  }
}

function readState(state: SurvivalSchema) {
  gameTime = toGameTime(state)
  if (!state.matchEndsAt) return
  info = { phase: state.phase, fightStartsAt: state.fightStartsAt, matchEndsAt: state.matchEndsAt }
}

function notify(message: string) {
  EventBus.emit(SURVIVAL_NOTICE, message)
}

function attach(joined: Room, current: number) {
  room = joined
  joined.reconnection.enabled = false
  let exitMessage = '연결이 끊겨 서바이벌에서 나왔습니다.'

  joined.onMessage('server-time', (message: { now: number }) => {
    if (Number.isFinite(message.now)) serverOffsetMs = message.now - Date.now()
  })
  joined.onMessage('correction', (position: { x: number; y: number }) => {
    EventBus.emit(SURVIVAL_CORRECTION, position)
  })
  joined.onMessage('hit', (message: HitMessage) => {
    if (message.target === joined.sessionId) knockSeq = message.knockSeq
    EventBus.emit(SURVIVAL_HIT, message)
  })
  joined.onMessage('steal-success', (message: StealMessage) => {
    EventBus.emit(SURVIVAL_BALANCE, message.balance)
    notify(`${message.nickname}님에게서 ${formatDuration(message.amountMs)} 뺏었습니다.`)
  })
  joined.onMessage('robbed', (message: StealMessage) => {
    EventBus.emit(SURVIVAL_BALANCE, message.balance)
    notify(`${message.nickname}님에게 ${formatDuration(message.amountMs)} 뺏겼습니다.`)
  })
  joined.onMessage('steal-failed', () => notify('시간을 뺏지 못했습니다.'))
  joined.onMessage('survival-cancelled', () => {
    exitMessage = '인원이 모자라 이번 서바이벌이 취소되었습니다.'
  })
  joined.onMessage('survival-ended', () => {
    exitMessage = '서바이벌이 끝났습니다.'
  })

  const callbacks = Callbacks.get(joined as never) as unknown as StateCallbacks
  callbacks.onAdd(
    'players',
    (player, sessionId) => {
      if (current !== generation) return
      const snapshot = toSnapshot(sessionId, player)
      fighters.set(sessionId, snapshot)
      EventBus.emit(SURVIVAL_PLAYER_ADD, snapshot)
      callbacks.onChange(player, () => {
        if (current !== generation) return
        const next = toSnapshot(sessionId, player)
        const previous = fighters.get(sessionId)
        if (sessionId === joined.sessionId && previous && next.attackSeq > previous.attackSeq) {
          lastAttackAt = survivalNow()
        }
        fighters.set(sessionId, next)
        EventBus.emit(SURVIVAL_PLAYER_CHANGE, next)
      })
    },
    true,
  )
  callbacks.onRemove('players', (_player, sessionId) => {
    if (current !== generation) return
    fighters.delete(sessionId)
    EventBus.emit(SURVIVAL_PLAYER_REMOVE, sessionId)
  })
  const state = joined.state as SurvivalSchema
  readState(state)
  callbacks.onChange(state, () => {
    if (current === generation) readState(state)
  })

  joined.onLeave(() => {
    if (current !== generation) return
    generation++
    reset()
    EventBus.emit(SURVIVAL_EXIT, exitMessage)
  })

  setStatus('active')
}

export function prepareSurvival() {
  setStatus('joining')
}

export async function connectSurvival(match: number) {
  const current = ++generation
  setStatus('joining')
  try {
    const joined = await getClient().joinOrCreate(ROOM_NAME, { match })
    if (current !== generation) {
      void joined.leave()
      return
    }
    attach(joined, current)
  } catch (error) {
    if (current !== generation) return
    const raw = error instanceof Error ? error.message : ''
    const code = Object.keys(JOIN_FAILURES).find((key) => raw.includes(key))
    reset()
    EventBus.emit(SURVIVAL_EXIT, code ? JOIN_FAILURES[code] : '서바이벌에 입장하지 못했습니다.')
  }
}

export async function leaveSurvival() {
  generation++
  const leaving = room
  reset()
  if (leaving) await leaving.leave().catch(() => undefined)
}

export async function quitSurvival() {
  if (!room) return
  await leaveSurvival()
  EventBus.emit(SURVIVAL_EXIT, '서바이벌에서 나왔습니다.')
}

export function getSurvivalStatus() {
  return status
}

export function getSurvivalInfo() {
  return info
}

export function getSurvivalGameTime(): GameTime | null {
  return gameTime
}

export function getFighters() {
  return Array.from(fighters.values())
}

export function getSurvivalHeadcount() {
  return fighters.size
}

export function getSelfFighter() {
  return room ? fighters.get(room.sessionId) : undefined
}

export function getSurvivalSessionId() {
  return room?.sessionId ?? null
}

export function getLastAttackAt() {
  return lastAttackAt
}

export function survivalNow() {
  return Date.now() + serverOffsetMs
}

export function sendSurvivalMove(message: MoveMessage) {
  room?.send('move', { ...message, knockSeq })
}

export function sendAttack() {
  room?.send('attack')
}

export function sendSteal() {
  room?.send('steal')
}
