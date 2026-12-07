import { Input } from 'phaser'

import { EventBus } from '@/game/EventBus'

const STORAGE_KEY = 'ssafyworld.keymap'
const { KeyCodes } = Input.Keyboard

export const KEYMAP_CHANGED = 'keymap-changed'

export const ACTIONS = [
  { id: 'moveUp', label: '위로 이동', key: KeyCodes.W },
  { id: 'moveDown', label: '아래로 이동', key: KeyCodes.S },
  { id: 'moveLeft', label: '왼쪽 이동', key: KeyCodes.A },
  { id: 'moveRight', label: '오른쪽 이동', key: KeyCodes.D },
  { id: 'chat', label: '채팅', key: KeyCodes.T },
  { id: 'study', label: '공부 모드', key: KeyCodes.F },
  { id: 'wardrobe', label: '옷장', key: KeyCodes.C },
  { id: 'settings', label: '게임 설정', key: KeyCodes.O },
  { id: 'profile', label: '프로필', key: KeyCodes.P },
  { id: 'shop', label: '상점', key: KeyCodes.B },
] as const

export type ActionId = (typeof ACTIONS)[number]['id']
export type Keymap = Record<ActionId, number>

const KEY_NAMES = new Map<number, string>(
  Object.entries(KeyCodes as unknown as Record<string, number>).map(([name, code]) => [code, name]),
)
const RESERVED = new Set<number>([
  KeyCodes.ESC,
  KeyCodes.TAB,
  KeyCodes.CTRL,
  KeyCodes.ALT,
  KeyCodes.CAPS_LOCK,
  ...Array.from({ length: 12 }, (_, i) => KeyCodes.F1 + i),
])

export function isBindable(keyCode: unknown): keyCode is number {
  return typeof keyCode === 'number' && KEY_NAMES.has(keyCode) && !RESERVED.has(keyCode)
}

export function keyName(keyCode: number) {
  return KEY_NAMES.get(keyCode)?.replaceAll('_', ' ') ?? '?'
}

function defaults() {
  return Object.fromEntries(ACTIONS.map(({ id, key }) => [id, key])) as Keymap
}

function load(): Keymap {
  const result = defaults()
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Record<ActionId, unknown>> | null
    for (const { id } of ACTIONS) {
      const keyCode = stored?.[id]
      if (isBindable(keyCode)) result[id] = keyCode
    }
  } catch {
    return defaults()
  }
  return new Set(Object.values(result)).size === ACTIONS.length ? result : defaults()
}

let current = load()

export function getKeymap(): Readonly<Keymap> {
  return current
}

export function actionFor(keyCode: number) {
  return ACTIONS.find(({ id }) => current[id] === keyCode)?.id
}

export function rebind(action: ActionId, keyCode: number) {
  if (!isBindable(keyCode)) return false
  const next = { ...current }
  const holder = actionFor(keyCode)
  if (holder) next[holder] = current[action]
  next[action] = keyCode
  current = next
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current))
  } catch {
    console.warn('키 설정을 저장하지 못했습니다')
  }
  EventBus.emit(KEYMAP_CHANGED)
  return true
}
