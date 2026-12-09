import type { GameObjects, Scene } from 'phaser'

import { hudState } from '@/game/hud/hudState'
import { HudPanel } from '@/game/hud/panels/HudPanel'
import { nineSlice, PLATE_TEXT, WINDOW_CORNER, WoodButton } from '@/game/hud/style'
import { CostumeGrid } from '@/game/ui/CostumeGrid'
import { tabIconKey } from '@/game/ui/tabIcons'
import { formatBalance } from '@/utils/duration'
import { COSTUME_SLOTS, type CostumeSlot, NO_EQUIPMENT } from '@/utils/equipment'

export const SHOP_PURCHASE = 'shop-purchase'
export const SHOP_LOAD = 'shop-load'

const WIDTH = 780
const HEIGHT = 544
const TITLE_BAR = 68
const HEADER = 118
const TAB_WIDTH = 72
const TAB_GAP = 8
const TAB_ICON_SCALE = 2
const TAB_LABELS: Record<CostumeSlot, string> = { hat: '모자', glasses: '안경', top: '상의', weapon: '무기' }
const GRID_LAYOUT = { columns: 6, rows: 2, cellWidth: 110, cellHeight: 128, gap: 8 }
const MARGIN = 34
const CONFIRM_WIDTH = 360
const CONFIRM_HEIGHT = 180

export class ShopPanel extends HudPanel {
  private readonly tabs: Map<CostumeSlot, WoodButton>
  private readonly grid: CostumeGrid
  private readonly heading: GameObjects.Text
  private readonly status: GameObjects.Text
  private readonly balance: GameObjects.Text
  private readonly buyButton: WoodButton
  private category: CostumeSlot = 'hat'
  private selected: string | null = null
  private readonly confirm: GameObjects.Container
  private readonly confirmText: GameObjects.Text
  private pending: string | null = null

  constructor(scene: Scene) {
    super(scene, '상점', WIDTH, HEIGHT, HEADER)
    this.tabs = new Map(
      COSTUME_SLOTS.map((slot, i) => {
        const x = this.left + MARGIN + TAB_WIDTH / 2 + i * (TAB_WIDTH + TAB_GAP)
        const button = new WoodButton(scene, x, this.top + 90, '', () => this.selectCategory(slot), TAB_WIDTH)
        button.add(scene.add.image(0, 0, tabIconKey(slot)).setScale(TAB_ICON_SCALE))
        return [slot, button] as const
      }),
    )
    this.heading = scene.add
      .text(this.left + MARGIN, this.top + 148, '', PLATE_TEXT)
      .setOrigin(0, 0.5)
    this.balance = scene.add.text(-this.left - MARGIN, this.top + 148, '', PLATE_TEXT).setOrigin(1, 0.5)
    this.grid = new CostumeGrid(scene, this.left + MARGIN, this.top + 176, GRID_LAYOUT, (id) => {
      this.selected = id
      this.updateBuyButton()
    })
    this.status = scene.add.text(0, 0, '불러오는 중...', PLATE_TEXT).setOrigin(0.5)
    this.buyButton = new WoodButton(
      scene,
      -this.left - MARGIN - 70,
      this.top + HEIGHT - 84,
      '구매',
      () => this.buy(),
      140,
    )
    const blocker = scene.add
      .rectangle(this.left, this.top + TITLE_BAR, WIDTH, HEIGHT - TITLE_BAR, 0x000000, 0.45)
      .setOrigin(0)
      .setInteractive()
    const box = nineSlice(
      scene,
      -CONFIRM_WIDTH / 2,
      -CONFIRM_HEIGHT / 2,
      'window_frame',
      CONFIRM_WIDTH,
      CONFIRM_HEIGHT,
      WINDOW_CORNER,
    )
    const plate = nineSlice(
      scene,
      -CONFIRM_WIDTH / 2 + 16,
      -CONFIRM_HEIGHT / 2 + 16,
      'window_plate',
      CONFIRM_WIDTH - 32,
      CONFIRM_HEIGHT - 32,
    )
    this.confirmText = scene.add.text(0, -24, '', { ...PLATE_TEXT, align: 'center' }).setOrigin(0.5)
    const yes = new WoodButton(scene, -64, 38, '예', () => this.confirmPurchase(), 100)
    const no = new WoodButton(scene, 64, 38, '아니오', () => this.closeConfirm(), 100)
    this.confirm = scene.add.container(0, 0, [blocker, box, plate, this.confirmText, yes, no]).setVisible(false)
    this.add([...this.tabs.values(), this.heading, this.balance, this.grid, this.status, this.buyButton, this.confirm])
  }

  override open() {
    this.category = 'hat'
    this.selected = null
    this.grid.resetScroll()
    this.closeConfirm()
    super.open()
  }

  override refresh() {
    for (const [slot, button] of this.tabs) button.setSelected(slot === this.category)
    this.heading.setText(TAB_LABELS[this.category])
    this.balance.setText(`보유 ${formatBalance(hudState.balanceMs)}`)
    this.status.setVisible(hudState.shopItems === null)
    const entries = (hudState.shopItems ?? [])
      .filter((item) => item.category === this.category)
      .map((item) => ({
        key: item.id,
        equipment: { ...NO_EQUIPMENT, [item.category]: item.id },
        label: item.name,
        note: item.owned ? '보유 중' : formatBalance(item.price_ms),
      }))
    this.grid.show(entries, this.selected)
    this.updateBuyButton()
    if (this.findItem(this.pending)?.owned) this.closeConfirm()
  }

  private selectCategory(slot: CostumeSlot) {
    this.category = slot
    this.selected = null
    this.grid.resetScroll()
    this.refresh()
  }

  private findItem(itemId: string | null) {
    return hudState.shopItems?.find(({ id }) => id === itemId)
  }

  private updateBuyButton() {
    const item = this.findItem(this.selected)
    this.buyButton.setVisible(item !== undefined && !item.owned)
  }

  private buy() {
    const item = this.findItem(this.selected)
    if (!item || item.owned) return
    this.pending = item.id
    this.confirmText.setText(`${item.name}\n${formatBalance(item.price_ms)}에 살까요?`)
    this.confirm.setVisible(true)
    this.grid.locked = true
  }

  private confirmPurchase() {
    const itemId = this.pending
    this.closeConfirm()
    if (itemId) this.emit(SHOP_PURCHASE, itemId)
  }

  private closeConfirm() {
    this.pending = null
    this.confirm.setVisible(false)
    this.grid.locked = false
  }
}
