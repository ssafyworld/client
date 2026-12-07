import { defineStore } from 'pinia'
import { shallowRef } from 'vue'

import { shopApi, type ShopItem } from '@/api/shop'

export const useShopStore = defineStore('shop', () => {
  const items = shallowRef<ShopItem[] | null>(null)
  let revision = 0

  async function load() {
    const started = ++revision
    const result = await shopApi.items()
    if (started !== revision) return null
    items.value = result.items
    return result.balance_ms
  }

  async function purchase(itemId: string) {
    const result = await shopApi.purchase(itemId)
    revision++
    items.value = items.value?.map((item) => (item.id === itemId ? { ...item, owned: true } : item)) ?? null
    return result.balance_ms
  }

  function reset() {
    revision++
    items.value = null
  }

  return { items, load, purchase, reset }
})
