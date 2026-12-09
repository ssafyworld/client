import { GameObjects, Math as PhaserMath, type Scene } from 'phaser'

import { DARK_TEXT, nineSlice, TEXT } from '@/game/hud/style'

const PAD_X = 14
const HEIGHT = 40
const MARGIN = 8
const PAD_Y = 4
const LINE_SPACING = 6

export class Tooltip extends GameObjects.Container {
  private readonly background: GameObjects.NineSlice
  private readonly label: GameObjects.Text

  constructor(scene: Scene) {
    super(scene, 0, 0)
    scene.add.existing(this)
    this.background = nineSlice(scene, 0, 0, 'tooltip', HEIGHT, HEIGHT)
    this.label = scene.add.text(PAD_X, HEIGHT / 2, '', { ...TEXT, color: DARK_TEXT, lineSpacing: LINE_SPACING }).setOrigin(0, 0.5)
    this.add([this.background, this.label])
    this.setDepth(30).setVisible(false)
  }

  show(centerX: number, y: number, text: string) {
    this.label.setText(text)
    const width = Math.ceil(this.label.width / 2) * 2 + PAD_X * 2
    const height = Math.max(HEIGHT, Math.ceil(this.label.height / 2) * 2 + PAD_Y * 2)
    this.background.setSize(width / 2, height / 2)
    this.label.setY(height / 2)
    this.setPosition(
      Math.round(PhaserMath.Clamp(centerX - width / 2, MARGIN, this.scene.scale.width - width - MARGIN)),
      y,
    )
    this.setVisible(true)
  }

  hide() {
    this.setVisible(false)
  }
}
