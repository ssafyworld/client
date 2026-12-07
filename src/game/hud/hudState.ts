import type { ShopItem } from '@/api/shop'
import { EventBus } from '@/game/EventBus'

export const HUD_STATE = 'hud:state'
export const HUD_LOGOUT = 'hud:logout'
export const HUD_STUDY_TOGGLE = 'hud:study-toggle'

export interface HudState {
  nickname: string
  totalMs: number
  balanceMs: number
  studying: boolean
  saving: boolean
  toast: { message: string; at: number } | null
  shopItems: readonly ShopItem[] | null
}

const initial = (): HudState => ({
  nickname: '',
  totalMs: 0,
  balanceMs: 0,
  studying: false,
  saving: false,
  toast: null,
  shopItems: null,
})

export const hudState = initial()
export const hudInput = { blocked: false }

export function updateHud(patch: Partial<HudState>) {
  Object.assign(hudState, patch)
  EventBus.emit(HUD_STATE)
}

export function resetHud() {
  Object.assign(hudState, initial())
  hudInput.blocked = false
}
