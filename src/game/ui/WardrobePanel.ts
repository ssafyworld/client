import { GameObjects, Input, type Scene, type Textures, type Types } from 'phaser'

import type { AppearancePatch } from '@/api/auth'
import { type Expression, EXPRESSIONS, EYES_KEY } from '@/game/objects/Player'
import {
  closeButton,
  DARK_TEXT,
  FONT_FAMILY,
  nineSlice,
  WINDOW_CORNER,
  WoodButton,
} from '@/game/hud/style'
import { Slider, SLIDER_CHANGE } from '@/game/ui/Slider'
import {
  AVATAR_BASE_COLORS,
  avatarBaseColor,
  deriveAvatarColors,
  hexToHsv,
  hsvToHex,
  type Hsv,
  recolorPixels,
} from '@/utils/avatarColors'

export const WARDROBE_SAVE = 'wardrobe-save'

const WIDTH = 780
const HEIGHT = 500
const PREVIEW_KEY = 'wardrobe-preview'
const PREVIEW_FRAME = 'idle_0'
const PREVIEW_SCALE = 4
const PREVIEW_X = 215
const PREVIEW_Y = -20
const PREVIEW_BOX = 230
const CONTENT_LEFT = -350
const CONTENT_TOP = -140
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
const CELL_AVATAR_SCALE = 1
const OUTLINE = 0x3b2413
const BORDER = 16
const BAR_HEIGHT = 72
const ACTION_WIDTH = 140
const TAB_ICON_SCALE = 2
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
  { key: 'color', title: '피부색', icon: 'wardrobe-icon-color' },
  { key: 'expression', title: '표정', icon: 'wardrobe-icon-expression' },
] as const
export const WARDROBE_ICONS = TABS.map(({ key, icon }) => ({ key: icon, path: `ui/icon-${key}.png` }))

type TabKey = (typeof TABS)[number]['key']

const toRgb = (hex: string) => parseInt(hex.slice(1), 16)

export class WardrobePanel extends GameObjects.Container {
  private readonly preview: Textures.CanvasTexture
  private readonly basePixels: ImageData
  private readonly swatches: GameObjects.Rectangle[]
  private readonly sliders: Record<keyof Hsv, Slider>
  private readonly hexLabel: GameObjects.Text
  private readonly caption: GameObjects.Text
  private readonly title: GameObjects.Text
  private readonly cells: Map<Expression, GameObjects.NineSlice>
  private readonly tabButtons: Map<TabKey, GameObjects.NineSlice>
  private readonly tabContents: Map<TabKey, GameObjects.Container>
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
    ctx.drawImage(
      frame.source.image as CanvasImageSource,
      frame.cutX,
      frame.cutY,
      frame.cutWidth,
      frame.cutHeight,
      0,
      0,
      frame.cutWidth,
      frame.cutHeight,
    )
    this.basePixels = ctx.getImageData(0, 0, frame.cutWidth, frame.cutHeight)

    const top = -HEIGHT / 2
    const background = nineSlice(scene, -WIDTH / 2, top, 'window_frame', WIDTH, HEIGHT, WINDOW_CORNER).setInteractive()
    const body = nineSlice(
      scene,
      -WIDTH / 2 + BORDER,
      top + BAR_HEIGHT,
      'window_plate',
      WIDTH - BORDER * 2,
      HEIGHT - BAR_HEIGHT * 2,
    )
    this.add([background, body])

    const previewBack = nineSlice(
      scene,
      PREVIEW_X - PREVIEW_BOX / 2,
      PREVIEW_Y - PREVIEW_BOX / 2,
      'window_slot',
      PREVIEW_BOX,
      PREVIEW_BOX,
    )
    const previewImage = scene.add.image(PREVIEW_X, PREVIEW_Y, PREVIEW_KEY).setScale(PREVIEW_SCALE)
    this.caption = scene.add
      .text(PREVIEW_X, PREVIEW_Y + PREVIEW_BOX / 2 + 12, '', { ...TEXT, fontSize: '18px' })
      .setOrigin(0.5, 0)
    this.add([previewBack, previewImage, this.caption])

    this.title = scene.add.text(CONTENT_LEFT, top + 84, '', { ...TEXT, fontSize: '24px', fontStyle: 'bold' })
    this.add(this.title)

    this.tabButtons = new Map()
    this.tabContents = new Map()
    TABS.forEach(({ key, icon }, i) => {
      const tx = CONTENT_LEFT + TAB_WIDTH / 2 + i * (TAB_WIDTH + TAB_GAP)
      const ty = top + 24 + TAB_HEIGHT / 2
      const button = nineSlice(scene, tx - TAB_WIDTH / 2, ty - TAB_HEIGHT / 2, 'window_button', TAB_WIDTH, TAB_HEIGHT)
        .setInteractive({ useHandCursor: true })
        .on(Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.selectTab(key))
      const image = scene.add.image(tx, ty, icon).setScale(TAB_ICON_SCALE)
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
        const cy = CONTENT_TOP + CELL / 2 + 10 + row * (CELL + CELL_GAP)
        const cell = nineSlice(scene, cx - CELL / 2, cy - CELL / 2, 'window_slot', CELL, CELL)
          .setInteractive({ useHandCursor: true })
          .on(Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.selectExpression(expression))
        const body = scene.add.image(cx, cy - 8, avatar, PREVIEW_FRAME).setScale(CELL_AVATAR_SCALE)
        const eyes = scene.add
          .image(cx, cy - 8, EYES_KEY, `${expression}_${PREVIEW_FRAME}`)
          .setScale(CELL_AVATAR_SCALE)
        const label = scene.add
          .text(cx, cy + CELL / 2 - 4, EXPRESSION_LABELS[expression], { ...TEXT, fontSize: '14px' })
          .setOrigin(0.5, 1)
        expressionTab.add([cell, body, eyes, label])
        return [expression, cell] as const
      }),
    )
    this.tabContents.set('expression', expressionTab)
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

  open(colors: readonly string[], expression: Expression) {
    this.base = hexToHsv(avatarBaseColor(colors))
    this.expression = expression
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
    if (Object.keys(patch).length > 0) this.emit(WARDROBE_SAVE, patch)
  }

  cancel() {
    this.setVisible(false)
  }

  private get hexColors() {
    return deriveAvatarColors(hsvToHex(this.base))
  }

  private selectTab(key: TabKey) {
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
    this.caption.setText(EXPRESSION_LABELS[this.expression])

    const pixels = new ImageData(
      new Uint8ClampedArray(this.basePixels.data),
      this.basePixels.width,
      this.basePixels.height,
    )
    recolorPixels(pixels.data, hexes)
    const ctx = this.preview.getContext()
    ctx.putImageData(pixels, 0, 0)
    const eyes = this.scene.textures.getFrame(EYES_KEY, `${this.expression}_${PREVIEW_FRAME}`)
    ctx.drawImage(
      eyes.source.image as CanvasImageSource,
      eyes.cutX,
      eyes.cutY,
      eyes.cutWidth,
      eyes.cutHeight,
      0,
      0,
      eyes.cutWidth,
      eyes.cutHeight,
    )
    this.preview.refresh()
  }

  override destroy(fromScene?: boolean) {
    const textures = this.scene?.textures
    super.destroy(fromScene)
    if (textures?.exists(PREVIEW_KEY)) textures.remove(PREVIEW_KEY)
  }
}
