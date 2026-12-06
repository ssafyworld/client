import { GameObjects, Input, type Scene, type Textures, type Types } from 'phaser'

import { EYES_KEY } from '@/game/objects/Player'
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

export const COSTUME_SAVE = 'costume-save'
export const COSTUME_SAVE_SETTLED = 'costume-save-settled'

const WIDTH = 560
const HEIGHT = 380
const SLICE = 8
const PREVIEW_KEY = 'costume-preview'
const PREVIEW_FRAME = 'idle_0'
const PREVIEW_SCALE = 4
const SWATCH_SIZE = 40
const SWATCH_GAP = 16
const SLIDER_WIDTH = 220
const SLIDER_GAP = 50
const SLIDER_HEIGHT = 16
const OUTLINE = 0x1a1229
const TEXT: Types.GameObjects.Text.TextStyle = {
  fontFamily: 'system-ui, sans-serif',
  fontSize: '16px',
  color: '#ffffff',
}
const BUTTON: Types.GameObjects.Text.TextStyle = {
  ...TEXT,
  backgroundColor: '#3396f4',
  padding: { x: 14, y: 6 },
}

const toRgb = (hex: string) => parseInt(hex.slice(1), 16)

const CHANNELS = [
  { key: 'h', label: '색상' },
  { key: 's', label: '채도' },
  { key: 'v', label: '명도' },
] as const

export class CostumePanel extends GameObjects.Container {
  private readonly preview: Textures.CanvasTexture
  private readonly basePixels: ImageData
  private readonly eyesFrame: Textures.Frame
  private readonly swatches: GameObjects.Rectangle[]
  private readonly sliders: Record<keyof Hsv, Slider>
  private readonly hexLabel: GameObjects.Text
  private base: Hsv = hexToHsv(avatarBaseColor(AVATAR_BASE_COLORS))
  private openedColors: string[] = []

  constructor(scene: Scene, x: number, y: number, avatar: string) {
    super(scene, x, y)
    scene.add.existing(this)
    this.setVisible(false)

    const frame = scene.textures.getFrame(avatar, PREVIEW_FRAME)
    if (scene.textures.exists(PREVIEW_KEY)) scene.textures.remove(PREVIEW_KEY)
    const preview = scene.textures.createCanvas(PREVIEW_KEY, frame.cutWidth, frame.cutHeight)
    if (!preview) throw new Error('failed to create costume preview texture')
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
    this.eyesFrame = scene.textures.getFrame(EYES_KEY, `default_${PREVIEW_FRAME}`)

    const left = -WIDTH / 2
    const top = -HEIGHT / 2
    const previewX = left + 140
    const columnX = -10

    const background = scene.add.nineslice(0, 0, 'window', undefined, WIDTH, HEIGHT, SLICE, SLICE, SLICE, SLICE)
    const title = scene.add.text(0, top + 20, '아바타 코스튬', { ...TEXT, fontSize: '22px' }).setOrigin(0.5, 0)
    const previewBack = scene.add
      .rectangle(previewX, -10, 220, 220, 0x1f2430)
      .setStrokeStyle(2, OUTLINE)
    const previewImage = scene.add.image(previewX, -10, PREVIEW_KEY).setScale(PREVIEW_SCALE)

    const sliderEntries = CHANNELS.map(({ key, label }, i) => {
      const y = -95 + i * SLIDER_GAP
      const text = scene.add.text(columnX, y - 22, label, TEXT)
      const slider = new Slider(scene, columnX, y, SLIDER_WIDTH, SLIDER_HEIGHT, (t) =>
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
    this.hexLabel = scene.add.text(columnX, 45, '', TEXT)
    this.swatches = AVATAR_BASE_COLORS.map((_, i) =>
      scene.add
        .rectangle(columnX + i * (SWATCH_SIZE + SWATCH_GAP) + SWATCH_SIZE / 2, 92, SWATCH_SIZE, SWATCH_SIZE)
        .setStrokeStyle(2, OUTLINE),
    )
    this.add([
      background,
      title,
      previewBack,
      previewImage,
      ...sliderEntries.flatMap(({ text, slider }) => [text, slider]),
      this.hexLabel,
      ...this.swatches,
    ])

    const buttonY = HEIGHT / 2 - 28
    const makeButton = (label: string, x: number, onClick: () => void) =>
      scene.add
        .text(x, buttonY, label, BUTTON)
        .setOrigin(0.5, 1)
        .setInteractive({ useHandCursor: true })
        .on(Input.Events.GAMEOBJECT_POINTER_DOWN, onClick)
    const resetButton = makeButton('기본값', left + 80, () => this.reset())
    const closeButton = makeButton('닫기', WIDTH / 2 - 80, () => this.close())
    this.add([resetButton, closeButton])

    this.refresh()
  }

  get isOpen() {
    return this.visible
  }

  open(colors: readonly string[]) {
    this.base = hexToHsv(avatarBaseColor(colors))
    this.openedColors = this.hexColors
    this.refresh()
    this.setVisible(true)
  }

  close() {
    if (!this.visible) return
    this.setVisible(false)
    const colors = this.hexColors
    if (colors.some((color, i) => color !== this.openedColors[i])) this.emit(COSTUME_SAVE, colors)
  }

  private get hexColors() {
    return deriveAvatarColors(hsvToHex(this.base))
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

    const pixels = new ImageData(
      new Uint8ClampedArray(this.basePixels.data),
      this.basePixels.width,
      this.basePixels.height,
    )
    recolorPixels(pixels.data, hexes)
    const ctx = this.preview.getContext()
    ctx.putImageData(pixels, 0, 0)
    const eyes = this.eyesFrame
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
