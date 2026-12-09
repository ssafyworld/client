import { Callbacks, ColyseusSDK, type Room } from '@colyseus/sdk'

import { EventBus } from '@/game/EventBus'
import type { Equipment } from '@/utils/equipment'

const ROOM_NAME = 'world'
const TOKEN_KEY = 'ssafyworld.reconnectionToken'
const RECONNECT_ATTEMPTS = 3
const RECONNECT_RETRY_MS = 700
const CHAT_LOG_MAX = 100

export const WORLD_STATUS = 'world:status'
export const WORLD_PLAYER_ADD = 'world:player-add'
export const WORLD_PLAYER_CHANGE = 'world:player-change'
export const WORLD_PLAYER_REMOVE = 'world:player-remove'
export const WORLD_CORRECTION = 'world:correction'
export const WORLD_CHAT = 'world:chat'
export const WORLD_CHAT_REJECTED = 'world:chat-rejected'
export const WORLD_CHAT_LOG = 'world:chat-log'
export const WORLD_GAME_TIME = 'world:game-time'
export const CHAT_FOCUS = 'chat:focus'
export const WORLD_STUDY_SYNC = 'world:study-sync'
export const WORLD_SURVIVAL_GO = 'world:survival-go'
export const WORLD_SURVIVAL_REJECTED = 'world:survival-rejected'

export interface SurvivalInvite {
  match: number
  accepted: boolean
}

export type SurvivalRejectReason = 'full' | 'unavailable'

export type WorldStatus = 'idle' | 'connecting' | 'online' | 'reconnecting' | 'rejected' | 'offline'

export type Facing = 'left' | 'right'

export interface PlayerSnapshot {
  sessionId: string
  nickname: string
  colors: string[]
  x: number
  y: number
  vx: number
  vy: number
  facing: Facing
  moving: boolean
  studying: boolean
  studyStartedAt: number | null
  expression: string
  equipment: Equipment
}

export type GamePhase = 'sunrise' | 'day' | 'sunset' | 'night'

const GAME_PHASES: readonly string[] = ['sunrise', 'day', 'sunset', 'night']

export interface GameTime {
  phase: GamePhase
  startedAt: number
  endsAt: number
}

export interface ChatMessage {
  id: string
  sessionId: string
  nickname: string
  text: string
  at: number
}

export type ChatRejectReason = 'rate-limited' | 'too-long' | 'empty' | 'invalid' | 'unavailable'

export interface MoveMessage {
  x: number
  y: number
  facing: Facing
  moving: boolean
}

interface PlayerSchema {
  nickname: string
  colors: Iterable<string>
  x: number
  y: number
  vx: number
  vy: number
  facing: string
  moving: boolean
  studying: boolean
  studyStartedAt: number
  expression: string
  hat: string
  glasses: string
  top: string
}

export interface GameTimeSchema {
  timePhase: string
  timePhaseStartedAt: number
  timePhaseEndsAt: number
}

interface WorldSchema extends GameTimeSchema {
  survivalStartsAt: number
  survivalJoined: number
}

interface StateCallbacks {
  onAdd: (
    property: 'players',
    handler: (player: PlayerSchema, sessionId: string) => void,
    immediate?: boolean,
  ) => () => void
  onRemove: (property: 'players', handler: (player: PlayerSchema, sessionId: string) => void) => () => void
  onChange: (instance: PlayerSchema | GameTimeSchema, handler: () => void) => () => void
}

const REJECT_MESSAGES: Record<string, string> = {
  'already-connected': '이미 다른 곳에서 접속 중입니다.',
  unauthenticated: '로그인이 필요합니다.',
  'origin-not-allowed': '허용되지 않은 주소입니다.',
  'profile-required': '닉네임을 먼저 정해 주세요.',
  'api-unavailable': '서버가 응답하지 않습니다.',
}

let sdk: ColyseusSDK | null = null
let room: Room | null = null
let status: WorldStatus = 'idle'
let statusMessage = ''
let generation = 0
let gameTime: GameTime | null = null
let serverOffsetMs = 0
const players = new Map<string, PlayerSnapshot>()
let chatLog: ChatMessage[] = []
let chatRoomId = ''
let invite: SurvivalInvite | null = null
let survivalStartsAt: number | null = null
let survivalJoined = 0

function setStatus(next: WorldStatus, message = '') {
  status = next
  statusMessage = message
  EventBus.emit(WORLD_STATUS, next, message)
}

function toSnapshot(sessionId: string, player: PlayerSchema): PlayerSnapshot {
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
    studying: player.studying,
    studyStartedAt: player.studyStartedAt > 0 ? player.studyStartedAt : null,
    expression: player.expression,
    equipment: {
      hat: player.hat || null,
      glasses: player.glasses || null,
      top: player.top || null,
      weapon: null,
    },
  }
}

function clearPlayers() {
  for (const sessionId of Array.from(players.keys())) {
    EventBus.emit(WORLD_PLAYER_REMOVE, sessionId)
  }
  players.clear()
}

export function toGameTime(state: GameTimeSchema): GameTime | null {
  if (!GAME_PHASES.includes(state.timePhase)) return null
  if (state.timePhaseEndsAt <= state.timePhaseStartedAt) return null
  return {
    phase: state.timePhase as GamePhase,
    startedAt: state.timePhaseStartedAt,
    endsAt: state.timePhaseEndsAt,
  }
}

function readState(state: WorldSchema) {
  if (state.survivalStartsAt > 0) {
    survivalStartsAt = state.survivalStartsAt
    if (invite && invite.match < survivalStartsAt) invite = null
  }
  survivalJoined = state.survivalJoined ?? 0
  const next = toGameTime(state)
  if (!next) return
  gameTime = next
  EventBus.emit(WORLD_GAME_TIME, gameTime)
}

function clearGameTime() {
  serverOffsetMs = 0
  invite = null
  survivalStartsAt = null
  survivalJoined = 0
  if (!gameTime) return
  gameTime = null
  EventBus.emit(WORLD_GAME_TIME, null)
}

function addToChatLog(messages: readonly ChatMessage[]) {
  const byId = new Map(chatLog.map((message) => [message.id, message]))
  for (const message of messages) byId.set(message.id, message)
  chatLog = Array.from(byId.values())
    .sort((a, b) => a.at - b.at)
    .slice(-CHAT_LOG_MAX)
  EventBus.emit(WORLD_CHAT_LOG)
}

function readToken() {
  return sessionStorage.getItem(TOKEN_KEY)
}

function saveToken(joined: Room) {
  sessionStorage.setItem(TOKEN_KEY, joined.reconnectionToken)
}

function clearToken() {
  sessionStorage.removeItem(TOKEN_KEY)
}

function rejectionMessage(error: unknown) {
  const raw = error instanceof Error ? error.message : ''
  const key = Object.keys(REJECT_MESSAGES).find((code) => raw.includes(code))
  return key ? REJECT_MESSAGES[key]! : '월드에 접속하지 못했습니다.'
}

function isRejection(error: unknown) {
  const raw = error instanceof Error ? error.message : ''
  return Object.keys(REJECT_MESSAGES).some((code) => raw.includes(code))
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function tryReconnect(client: ColyseusSDK, token: string, current: number) {
  for (let attempt = 0; attempt < RECONNECT_ATTEMPTS; attempt++) {
    if (current !== generation) return null
    try {
      return await client.reconnect(token)
    } catch {
      await wait(RECONNECT_RETRY_MS)
    }
  }
  return null
}

function attach(joined: Room, current: number) {
  room = joined
  saveToken(joined)
  clearPlayers()
  if (chatRoomId !== joined.roomId) {
    chatRoomId = joined.roomId
    chatLog = []
    EventBus.emit(WORLD_CHAT_LOG)
  }

  joined.onMessage('correction', (position: { x: number; y: number }) => {
    EventBus.emit(WORLD_CORRECTION, position)
  })
  joined.onMessage('chat', (message: ChatMessage) => {
    addToChatLog([message])
    EventBus.emit(WORLD_CHAT, message)
  })
  joined.onMessage('chat-history', (message: { messages: ChatMessage[] }) => {
    if (Array.isArray(message.messages)) addToChatLog(message.messages)
  })
  joined.onMessage('chat-rejected', (message: { reason: ChatRejectReason }) => {
    EventBus.emit(WORLD_CHAT_REJECTED, message.reason)
  })
  joined.onMessage('study-sync', () => EventBus.emit(WORLD_STUDY_SYNC))
  joined.onMessage('survival-invite', (message: SurvivalInvite) => {
    invite = { match: message.match, accepted: message.accepted }
  })
  joined.onMessage('survival-accepted', (message: { match: number }) => {
    invite = { match: message.match, accepted: true }
  })
  joined.onMessage('survival-rejected', (message: { reason: SurvivalRejectReason }) => {
    EventBus.emit(WORLD_SURVIVAL_REJECTED, message.reason)
  })
  joined.onMessage('survival-go', (message: { match: number }) => {
    EventBus.emit(WORLD_SURVIVAL_GO, message.match)
  })
  joined.onMessage('server-time', (message: { now: number }) => {
    if (Number.isFinite(message.now)) serverOffsetMs = message.now - Date.now()
  })

  const callbacks = Callbacks.get(joined as never) as unknown as StateCallbacks
  callbacks.onAdd(
    'players',
    (player, sessionId) => {
      const snapshot = toSnapshot(sessionId, player)
      players.set(sessionId, snapshot)
      EventBus.emit(WORLD_PLAYER_ADD, snapshot)
      callbacks.onChange(player, () => {
        const next = toSnapshot(sessionId, player)
        players.set(sessionId, next)
        EventBus.emit(WORLD_PLAYER_CHANGE, next)
      })
    },
    true,
  )
  callbacks.onRemove('players', (_player, sessionId) => {
    players.delete(sessionId)
    EventBus.emit(WORLD_PLAYER_REMOVE, sessionId)
  })
  const worldState = joined.state as WorldSchema
  readState(worldState)
  callbacks.onChange(worldState, () => readState(worldState))

  joined.onDrop(() => {
    if (current === generation) setStatus('reconnecting')
  })
  joined.onReconnect(() => {
    if (current !== generation) return
    saveToken(joined)
    setStatus('online')
    sendPresenceRefresh()
  })
  joined.onLeave(() => {
    if (current !== generation) return
    room = null
    clearPlayers()
    clearGameTime()
    clearToken()
    setStatus('offline', '연결이 끊어졌습니다.')
  })
  joined.onError(() => {
    if (current !== generation) return
    clearPlayers()
    clearGameTime()
    setStatus('offline', '연결 오류가 발생했습니다.')
  })

  setStatus('online')
  sendPresenceRefresh()
}

export function getClient() {
  sdk ??= new ColyseusSDK(import.meta.env.VITE_REALTIME_URL)
  return sdk
}

export async function connectWorld() {
  if (status === 'connecting') return
  if (room && status !== 'offline') return
  if (room) {
    const stale = room
    room = null
    void stale.leave().catch(() => undefined)
  }
  const current = ++generation
  setStatus('connecting')
  const client = getClient()

  try {
    const token = readToken()
    let joined: Room | null = null
    if (token) {
      joined = await tryReconnect(client, token, current)
      if (!joined) clearToken()
    }
    joined ??= await client.joinOrCreate(ROOM_NAME)
    if (current !== generation) {
      void joined.leave()
      return
    }
    attach(joined, current)
  } catch (error) {
    if (current !== generation) return
    setStatus(isRejection(error) ? 'rejected' : 'offline', rejectionMessage(error))
  }
}

export async function disconnectWorld() {
  generation++
  const leaving = room
  room = null
  clearPlayers()
  clearGameTime()
  clearToken()
  chatLog = []
  EventBus.emit(WORLD_CHAT_LOG)
  setStatus('idle')
  if (leaving) await leaving.leave().catch(() => undefined)
}

export function getWorldStatus() {
  return { status, message: statusMessage }
}

export function getSelfSessionId() {
  return room?.sessionId ?? null
}

export function getPlayers(): PlayerSnapshot[] {
  return Array.from(players.values())
}

export function getChatLog(): readonly ChatMessage[] {
  return chatLog
}

export function getGameTime() {
  return gameTime
}

export function serverNow() {
  return Date.now() + serverOffsetMs
}

export function sendMove(message: MoveMessage) {
  room?.send('move', message)
}

export function sendChat(text: string) {
  room?.send('chat', { text })
}

export function sendPresenceRefresh() {
  room?.send('presence-refresh')
}

export function getSurvivalStartsAt() {
  return survivalStartsAt
}

export function getSurvivalJoined() {
  return survivalJoined
}

export function getSurvivalInvite() {
  return invite
}

export function sendSurvivalAccept() {
  room?.send('survival-accept')
}

export function sendSurvivalDecline() {
  room?.send('survival-decline')
}
