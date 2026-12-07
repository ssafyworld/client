import type { CostumeSlot } from '@/utils/equipment'

import { request } from './http'

export interface ShopItem {
  id: string
  category: CostumeSlot
  name: string
  price_ms: number
  owned: boolean
  equipped: boolean
}

export const shopApi = {
  items: () => request<{ items: ShopItem[]; balance_ms: number }>('GET', '/api/shop/items/'),
  purchase: (itemId: string) =>
    request<{ item_id: string; balance_ms: number }>('POST', '/api/shop/purchase/', { item_id: itemId }),
}
