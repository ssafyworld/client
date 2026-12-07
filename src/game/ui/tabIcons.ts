import { COSTUME_SLOTS, type CostumeSlot } from '@/utils/equipment'

const NAMES = ['color', 'expression', ...COSTUME_SLOTS] as const

export const tabIconKey = (name: 'color' | 'expression' | CostumeSlot) => `tab-icon-${name}`

export const TAB_ICONS = NAMES.map((name) => ({ key: tabIconKey(name), path: `ui/icon-${name}.png` }))
