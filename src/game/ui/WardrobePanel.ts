import { GameObjects, Input, type Scene, type Textures, type Types } from 'phaser'

import type { AppearancePatch } from '@/api/auth'
import { hudState } from '@/game/hud/hudState'
import { titleBar } from '@/game/hud/panels/HudPanel'
import {
  addChickIcon,
  drawChickLayers,
  PREVIEW_FRAME,
  previewFrame,
  WEAPON_PREVIEW_FRAME,
} from '@/game/objects/chickLayers'
import { type Expression, EXPRESSIONS } from '@/game/objects/Player'
import {
  closeButton,
  DARK_TEXT,
  FONT_FAMILY,
  nineSlice,
  WINDOW_CORNER,
  WoodButton,
} from '@/game/hud/style'
import { type CostumeEntry, CostumeGrid } from '@/game/ui/CostumeGrid'
import { Slider, SLIDER_CHANGE } from '@/game/ui/Slider'
import { tabIconKey } from '@/game/ui/tabIcons'
import {
  AVATAR_BASE_COLORS,
  avatarBaseColor,
  deriveAvatarColors,
  hexToHsv,
  hsvToHex,
  type Hsv,
  recolorPixels,
} from '@/utils/avatarColors'
import { COSTUME_SLOTS, type CostumeSlot, type Equipment, NO_EQUIPMENT } from '@/utils/equipment'

export const WARDROBE_SAVE = 'wardrobe-save'

const WIDTH = 780
const HEIGHT = 546
const PREVIEW_KEY = 'wardrobe-preview'
const PREVIEW_SCALE = 4
const PREVIEW_X = 215
const PREVIEW_Y = 23
const PREVIEW_BOX = 230
const PREVIEW_DROP = 8
const CONTENT_LEFT = -350
const CONTENT_TOP = -117
const GRID_TOP = CONTENT_TOP + 18
const TAB_WIDTH = 96
const TAB_HEIGHT = 40
const TAB_GAP = 12
const SWATCH_SIZE = 40
const SWATCH_GAP = 16
const SLIDER_WIDTH = 280
const SLIDER_GAP = 56
const SLIDER_HEIGHT = 16
const COLUMNS = 4
const CELL = 88
const CELL_GAP = 12
const OUTLINE = 0x3b2413
const BORDER = 16
const HEADER = 118
const FOOTER = 72
const ACTION_WIDTH = 140
const TAB_ICON_SCALE = 2
const NONE = ''
const COSTUME_LAYOUT = { columns: COLUMNS, rows: 3, cellWidth: CELL, cellHeight: CELL, gap: CELL_GAP }
const TEXT: Types.GameObjects.Text.TextStyle = {
  fontFamily: FONT_FAMILY,
  fontSize: '16px',
  color: DARK_TEXT,
}
const EXPRESSION_LABELS: Record<Expression, string> = {
  default: '기본',
  frown: '찡그림',
  x: '기절',
  cry: '울음',
  smile: '웃음',
  angry: '화남',
  blank: '멍',
}
const CHANNELS = [
  { key: 'h', label: '색상' },
  { key: 's', label: '채도' },
  { key: 'v', label: '명도' },
] as const
const TABS = [
  { key: 'color', title: '피부색' },
  { key: 'expression', title: '표정' },
  { key: 'hat', title: '모자' },
  { key: 'glasses', title: '안경' },
  { key: 'top', title: '상의' },
  { key: 'weapon', title: '무기' },
] as const

type TabKey = (typeof TABS)[number]['key']

const toRgb = (hex: string) => parseInt(hex.slice(1), 16)

export class WardrobePanel extends GameObjects.Container {
  private readonly preview: Textures.CanvasTexture
  private readonly basePixels: Map<string, ImageData>
  private tab: TabKey = 'color'
  private readonly swatches: GameObjects.Rectangle[]
  private readonly sliders: Record<keyof Hsv, Slider>
  private readonly hexLabel: GameObjects.Text
  private readonly title: GameObjects.Text
  private readonly cells: Map<Expression, GameObjects.NineSlice>
  private readonly tabButtons: Map<TabKey, GameObjects.NineSlice>
  private readonly tabContents: Map<TabKey, GameObjects.Container>
  private readonly grids: Map<CostumeSlot, CostumeGrid>
  private equipment: Equipment = NO_EQUIPMENT
  private openedEquipment: Equipment = NO_EQUIPMENT
  private base: Hsv = hexToHsv(avatarBaseColor(AVATAR_BASE_COLORS))
  private expression: Expression = 'default'
  private openedColors: string[] = []
  private openedExpression: Expression = 'default'

  constructor(scene: Scene, x: number, y: number, avatar: string) {
    super(scene, x, y)
    scene.add.existing(this)
    this.setVisible(false)

    const frame = scene.textures.getFrame(avatar, PREVIEW_FRAME)
    if (scene.textures.exists(PREVIEW_KEY)) scene.textures.remove(PREVIEW_KEY)
    const preview = scene.textures.createCanvas(PREVIEW_KEY, frame.cutWidth, frame.cutHeight)
    if (!preview) throw new Error('failed to create wardrobe preview texture')
    this.preview = preview
    const ctx = preview.getContext()
    this.basePixels = new Map(
      [PREVIEW_FRAME, WEAPON_PREVIEW_FRAME].map((name) => {
        const { source, cutX, cutY, cutWidth, cutHeight } = scene.textures.getFrame(avatar, name)
        ctx.clearRect(0, 0, cutWidth, cutHeight)
        ctx.drawImage(source.image as CanvasImageSource, cutX, cutY, cutWidth, cutHeight, 0, 0, cutWidth, cutHeight)
        return [name, ctx.getImageData(0, 0, cutWidth, cutHeight)] as const
      }),
    )

    const top = -HEIGHT / 2
    const background = nineSlice(scene, -WIDTH / 2, top, 'window_frame', WIDTH, HEIGHT, WINDOW_CORNER).setInteractive()
    const body = nineSlice(
      scene,
      -WIDTH / 2 + BORDER,
      top + HEADER,
      'window_plate',
      WIDTH - BORDER * 2,
      HEIGHT - HEADER - FOOTER,
    )
    this.add([background, body, ...titleBar(scene, top, '옷장')])

    const previewBack = nineSlice(
      scene,
      PREVIEW_X - PREVIEW_BOX / 2,
      PREVIEW_Y - PREVIEW_BOX / 2,
      'window_slot',
      PREVIEW_BOX,
      PREVIEW_BOX,
    )
    const previewImage = scene.add.image(PREVIEW_X, PREVIEW_Y + PREVIEW_DROP, PREVIEW_KEY).setScale(PREVIEW_SCALE)
    this.add([previewBack, previewImage])

    this.title = scene.add.text(CONTENT_LEFT, top + 130, '', { ...TEXT, fontSize: '24px' })
    this.add(this.title)

    this.tabButtons = new Map()
    this.tabContents = new Map()
    TABS.forEach(({ key }, i) => {
      const tx = CONTENT_LEFT + TAB_WIDTH / 2 + i * (TAB_WIDTH + TAB_GAP)
      const ty = top + 90
      const button = nineSlice(scene, tx - TAB_WIDTH / 2, ty - TAB_HEIGHT / 2, 'window_button', TAB_WIDTH, TAB_HEIGHT)
        .setInteractive({ useHandCursor: true })
        .on(Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
          this.selectTab(key)
          this.refresh()
        })
      const image = scene.add.image(tx, ty, tabIconKey(key)).setScale(TAB_ICON_SCALE)
      this.tabButtons.set(key, button)
      this.add([button, image])
    })

    const colorTab = scene.add.container(0, 0)
    const sliderEntries = CHANNELS.map(({ key, label }, i) => {
      const sy = CONTENT_TOP + 40 + i * SLIDER_GAP
      const text = scene.add.text(CONTENT_LEFT, sy - 24, label, TEXT)
      const slider = new Slider(scene, CONTENT_LEFT, sy, SLIDER_WIDTH, SLIDER_HEIGHT, (t) =>
        toRgb(hsvToHex({ ...this.base, [key]: t })),
      )
      slider.on(SLIDER_CHANGE, (value: number) => {
        this.base = { ...this.base, [key]: value }
        this.refresh()
      })
      return { key, text, slider }
    })
    this.sliders = Object.fromEntries(sliderEntries.map(({ key, slider }) => [key, slider])) as Record<
      keyof Hsv,
      Slider
    >
    this.hexLabel = scene.add.text(CONTENT_LEFT, CONTENT_TOP + 40 + 3 * SLIDER_GAP - 24, '', TEXT)
    const resetButton = new WoodButton(
      scene,
      CONTENT_LEFT + SLIDER_WIDTH - 47,
      CONTENT_TOP + 40 + 3 * SLIDER_GAP - 14,
      '기본값',
      () => this.reset(),
    )
    this.swatches = AVATAR_BASE_COLORS.map((_, i) =>
      scene.add
        .rectangle(
          CONTENT_LEFT + i * (SWATCH_SIZE + SWATCH_GAP) + SWATCH_SIZE / 2,
          CONTENT_TOP + 40 + 3 * SLIDER_GAP + 40,
          SWATCH_SIZE,
          SWATCH_SIZE,
        )
        .setStrokeStyle(2, OUTLINE),
    )
    colorTab.add([
      ...sliderEntries.flatMap(({ text, slider }) => [text, slider]),
      this.hexLabel,
      resetButton,
      ...this.swatches,
    ])
    this.tabContents.set('color', colorTab)

    const expressionTab = scene.add.container(0, 0)
    this.cells = new Map(
      EXPRESSIONS.map((expression, i) => {
        const col = i % COLUMNS
        const row = Math.floor(i / COLUMNS)
        const cx = CONTENT_LEFT + CELL / 2 + col * (CELL + CELL_GAP)
        const cy = GRID_TOP + CELL / 2 + row * (CELL + CELL_GAP)
        const cell = nineSlice(scene, cx - CELL / 2, cy - CELL / 2, 'window_slot', CELL, CELL)
          .setInteractive({ useHandCursor: true })
          .on(Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.selectExpression(expression))
        const icon = addChickIcon(scene, cx, cy - 8, NO_EQUIPMENT, expression)
        const label = scene.add
          .text(cx, cy + CELL / 2 - 8, EXPRESSION_LABELS[expression], { ...TEXT, fontSize: '12px' })
          .setOrigin(0.5, 1)
        expressionTab.add([cell, ...icon, label])
        return [expression, cell] as const
      }),
    )
    this.tabContents.set('expression', expressionTab)
    this.grids = new Map(
      COSTUME_SLOTS.map((slot) => {
        const grid = new CostumeGrid(scene, CONTENT_LEFT, GRID_TOP, COSTUME_LAYOUT, (key) =>
          this.selectCostume(slot, key),
        )
        this.tabContents.set(slot, scene.add.container(0, 0, [grid]))
        return [slot, grid] as const
      }),
    )
    this.add([...this.tabContents.values()])

    const buttonY = HEIGHT / 2 - 36
    const confirmButton = new WoodButton(scene, 0, buttonY, '결정하기', () => this.confirm(), ACTION_WIDTH)
    const close = closeButton(scene, WIDTH / 2 - 36, top + 36, () => this.cancel())
    this.add([confirmButton, close])

    this.selectTab('color')
    this.refresh()
  }

  get isOpen() {
    return this.visible
  }

  open(colors: readonly string[], expression: Expression, equipment: Equipment) {
    this.base = hexToHsv(avatarBaseColor(colors))
    this.expression = expression
    this.equipment = equipment
    this.openedEquipment = equipment
    for (const grid of this.grids.values()) grid.resetScroll()
    this.showOwned()
    this.openedColors = this.hexColors
    this.openedExpression = expression
    this.selectTab('color')
    this.refresh()
    this.setVisible(true)
  }

  confirm() {
    if (!this.visible) return
    this.setVisible(false)
    const patch: AppearancePatch = {}
    const colors = this.hexColors
    if (colors.some((color, i) => color !== this.openedColors[i])) patch.avatar_colors = colors
    if (this.expression !== this.openedExpression) patch.expression = this.expression
    for (const slot of COSTUME_SLOTS) {
      if (this.equipment[slot] !== this.openedEquipment[slot]) patch[slot] = this.equipment[slot]
    }
    if (Object.keys(patch).length > 0) this.emit(WARDROBE_SAVE, patch)
  }

  cancel() {
    this.setVisible(false)
  }

  showOwned() {
    for (const [slot, grid] of this.grids) {
      const owned = (hudState.shopItems ?? []).filter((item) => item.owned && item.category === slot)
      const none: CostumeEntry[] = slot === 'weapon' ? [] : [{ key: NONE, equipment: NO_EQUIPMENT, label: '없음' }]
      const entries: CostumeEntry[] = [
        ...none,
        ...owned.map(({ id, name }) => ({ key: id, equipment: { ...NO_EQUIPMENT, [slot]: id }, label: name })),
      ]
      grid.show(entries, this.equipment[slot] ?? NONE)
    }
  }

  private selectCostume(slot: CostumeSlot, key: string) {
    this.equipment = { ...this.equipment, [slot]: key === NONE ? null : key }
    this.refresh()
  }

  private get hexColors() {
    return deriveAvatarColors(hsvToHex(this.base))
  }

  private selectTab(key: TabKey) {
    this.tab = key
    this.title.setText(TABS.find((tab) => tab.key === key)!.title)
    for (const [tabKey, content] of this.tabContents) content.setVisible(tabKey === key)
    for (const [tabKey, button] of this.tabButtons) {
      button.setFrame(tabKey === key ? 'window_slot_selected' : 'window_button')
    }
  }

  private selectExpression(expression: Expression) {
    this.expression = expression
    this.refresh()
  }

  private reset() {
    this.base = hexToHsv(avatarBaseColor(AVATAR_BASE_COLORS))
    this.refresh()
  }

  private refresh() {
    const hexes = this.hexColors
    for (const { key } of CHANNELS) this.sliders[key].setValue(this.base[key]).redraw()
    this.hexLabel.setText(hsvToHex(this.base))
    this.swatches.forEach((swatch, i) => swatch.setFillStyle(toRgb(hexes[i]!)))
    for (const [expression, cell] of this.cells) {
      cell.setFrame(expression === this.expression ? 'window_slot_selected' : 'window_slot')
    }

    const shown = this.tab === 'weapon' ? this.equipment : { ...this.equipment, weapon: null }
    const base = this.basePixels.get(previewFrame(shown))!
    const pixels = new ImageData(new Uint8ClampedArray(base.data), base.width, base.height)
    recolorPixels(pixels.data, hexes)
    const ctx = this.preview.getContext()
    ctx.putImageData(pixels, 0, 0)
    drawChickLayers(this.scene, ctx, shown, this.expression)
    this.preview.refresh()
  }

  override destroy(fromScene?: boolean) {
    const textures = this.scene?.textures
    super.destroy(fromScene)
    if (textures?.exists(PREVIEW_KEY)) textures.remove(PREVIEW_KEY)
  }
}
