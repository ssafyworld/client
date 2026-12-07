export const COSTUME_SLOTS = ['hat', 'glasses', 'top'] as const
export type CostumeSlot = (typeof COSTUME_SLOTS)[number]
export type Equipment = Record<CostumeSlot, string | null>

export const NO_EQUIPMENT: Equipment = { hat: null, glasses: null, top: null }

export function sameEquipment(a: Equipment, b: Equipment) {
  return COSTUME_SLOTS.every((slot) => a[slot] === b[slot])
}
