import { type GameObjects, Input, type Scene } from 'phaser'

import { EventBus } from '@/game/EventBus'
import { HUD_LOGOUT } from '@/game/hud/hudState'
import { HudPanel } from '@/game/hud/panels/HudPanel'
import { MUTED_TEXT, PLATE_TEXT, WoodButton } from '@/game/hud/style'
import { ACTIONS, type ActionId, getKeymap, keyName, rebind } from '@/game/input/keymap'

const WIDTH = 760
const HEIGHT = 560
const HEADER = 116
const TAB_Y = 90
const TAB_WIDTH = 140
const TAB_GAP = 8
const ROWS = Math.ceil(ACTIONS.length / 2)
const ROW_TOP = 164
const ROW_HEIGHT = 56
const KEY_OFFSET = 250
const KEY_WIDTH = 140
const WAITING = '키 입력...'

const TABS = [
  { id: 'keyboard', label: '키보드' },
  { id: 'account', label: '계정' },
] as const

type TabId = (typeof TABS)[number]['id']

export class SettingsPanel extends HudPanel {
  private readonly keys: Map<ActionId, WoodButton>
  private readonly tabs: Map<TabId, WoodButton>
  private readonly contents: Record<TabId, (GameObjects.Text | WoodButton)[]>
  private waiting: ActionId | null = null

  constructor(scene: Scene) {
    super(scene, '게임 설정', WIDTH, HEIGHT, HEADER)
    this.tabs = new Map(
      TABS.map(({ id, label }, index) => {
        const x = this.left + 16 + TAB_WIDTH / 2 + index * (TAB_WIDTH + TAB_GAP)
        const tab = new WoodButton(scene, x, this.top + TAB_Y, label, () => this.select(id), TAB_WIDTH)
        this.add(tab)
        return [id, tab]
      }),
    )

    const keyboard: (GameObjects.Text | WoodButton)[] = []
    this.keys = new Map(
      ACTIONS.map(({ id, label }, index) => {
        const x = this.left + 40 + Math.floor(index / ROWS) * (WIDTH / 2 - 20)
        const y = this.top + ROW_TOP + (index % ROWS) * ROW_HEIGHT
        const name = scene.add.text(x, y, label, PLATE_TEXT).setOrigin(0, 0.5)
        const onClick = () => {
          this.waiting = id
          this.refresh()
        }
        const key = new WoodButton(scene, x + KEY_OFFSET, y, '', onClick, KEY_WIDTH)
        keyboard.push(name, key)
        return [id, key]
      }),
    )
    const guide = scene.add
      .text(0, -this.top - 64, '키를 누르면 바뀝니다. ESC는 취소', { ...PLATE_TEXT, color: MUTED_TEXT })
      .setOrigin(0.5)
    keyboard.push(guide)

    const onLogout = () => {
      this.cancel()
      EventBus.emit(HUD_LOGOUT)
    }
    const logout = new WoodButton(scene, 0, (HEADER - 16) / 2, '로그아웃', onLogout)

    this.contents = { keyboard, account: [logout] }
    this.add([...keyboard, logout])
    this.select('keyboard')
  }

  get capturing() {
    return this.isOpen && this.waiting !== null
  }

  capture(keyCode: number) {
    if (!this.waiting) return
    if (keyCode === Input.Keyboard.KeyCodes.ESC || rebind(this.waiting, keyCode)) this.waiting = null
    this.refresh()
  }

  override open() {
    this.select('keyboard')
    super.open()
  }

  override cancel() {
    this.waiting = null
    super.cancel()
  }

  override refresh() {
    const keymap = getKeymap()
    for (const [action, text] of this.keys) {
      text.setText(action === this.waiting ? WAITING : keyName(keymap[action]))
    }
  }

  private select(selected: TabId) {
    this.waiting = null
    for (const [id, tab] of this.tabs) {
      tab.setSelected(id === selected)
      for (const item of this.contents[id]) item.setVisible(id === selected)
    }
    this.refresh()
  }
}
