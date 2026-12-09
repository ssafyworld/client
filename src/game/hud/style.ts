import { GameObjects, type Scene, type Types } from 'phaser'

export const HUD_ATLAS = 'hud'
export const ART_SCALE = 2
export const FONT_FAMILY = 'Galmuri11, system-ui, sans-serif'
export const FONT_PROBE = '24px Galmuri11'
export const DARK_TEXT = '#3b2413'

export const TEXT: Types.GameObjects.Text.TextStyle = {
  fontFamily: FONT_FAMILY,
  fontSize: '24px',
  color: '#ffffff',
}

export const PLATE_TEXT: Types.GameObjects.Text.TextStyle = { ...TEXT, color: DARK_TEXT }
export const MUTED_TEXT = '#8a6a45'
export const WINDOW_CORNER = 12

const BUTTON_HEIGHT = 40
const BUTTON_PADDING = 14
const CLOSE_SIZE = 40

export function bindClick(target: GameObjects.GameObject, onClick: () => void) {
  let pressed = false
  target.on('pointerdown', () => (pressed = true))
  target.on('pointerout', () => (pressed = false))
  target.on('pointerup', () => {
    if (!pressed) return
    pressed = false
    onClick()
  })
}

export class WoodButton extends GameObjects.Container {
  private readonly back: GameObjects.NineSlice
  private readonly label: GameObjects.Text
  private readonly hit: GameObjects.Zone
  private selected = false
  private hovered = false

  constructor(
    scene: Scene,
    x: number,
    y: number,
    label: string,
    onClick: () => void,
    private readonly minWidth = 0,
  ) {
    super(scene, x, y)
    scene.add.existing(this)
    this.back = nineSlice(scene, 0, 0, 'window_button', BUTTON_HEIGHT, BUTTON_HEIGHT).setOrigin(0.5)
    this.label = scene.add.text(0, 0, '', PLATE_TEXT).setOrigin(0.5)
    this.hit = scene.add.zone(0, 0, BUTTON_HEIGHT, BUTTON_HEIGHT).setInteractive({ useHandCursor: true })
    this.hit.on('pointerover', () => {
      this.hovered = true
      this.paint()
    })
    this.hit.on('pointerout', () => {
      this.hovered = false
      this.paint()
    })
    bindClick(this.hit, onClick)
    this.add([this.back, this.label, this.hit])
    this.setText(label)
  }

  onHover(enter: () => void, leave: () => void) {
    this.hit.on('pointerover', enter)
    this.hit.on('pointerout', leave)
    return this
  }

  setSelected(selected: boolean) {
    this.selected = selected
    this.paint()
    return this
  }

  setText(text: string) {
    this.label.setText(text)
    const width = Math.max(this.minWidth, Math.ceil(this.label.width) + BUTTON_PADDING * 2)
    this.back.setSize(width / ART_SCALE, BUTTON_HEIGHT / ART_SCALE)
    this.hit.setSize(width, BUTTON_HEIGHT)
    return this.setSize(width, BUTTON_HEIGHT)
  }

  private paint() {
    const idle = this.hovered ? 'window_button_hover' : 'window_button'
    this.back.setFrame(this.selected ? 'window_slot_selected' : idle)
  }
}

export function closeButton(scene: Scene, x: number, y: number, onClick: () => void) {
  const button = new WoodButton(scene, x, y, '', onClick, CLOSE_SIZE)
  button.add(scene.add.image(0, 0, HUD_ATLAS, 'icon_close').setScale(ART_SCALE))
  return button
}

export function nineSlice(
  scene: Scene,
  x: number,
  y: number,
  frame: string,
  width: number,
  height: number,
  corner = 8,
) {
  return scene.add
    .nineslice(x, y, HUD_ATLAS, frame, width / ART_SCALE, height / ART_SCALE, corner, corner, corner, corner)
    .setOrigin(0)
    .setScale(ART_SCALE)
}
