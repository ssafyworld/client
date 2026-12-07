import { GameObjects, type Scene } from 'phaser'

import { closeButton, nineSlice, PLATE_TEXT, WINDOW_CORNER } from '@/game/hud/style'

const BORDER = 16
const HEADER = 68
const TITLE_WIDTH = 220
const TITLE_HEIGHT = 44

export class HudPanel extends GameObjects.Container {
  protected readonly top: number
  protected readonly left: number

  constructor(scene: Scene, title: string, width: number, height: number, header = HEADER) {
    super(scene, scene.scale.width / 2, scene.scale.height / 2)
    scene.add.existing(this)
    this.top = -height / 2
    this.left = -width / 2
    const frame = nineSlice(scene, this.left, this.top, 'window_frame', width, height, WINDOW_CORNER).setInteractive()
    const titlePlate = nineSlice(
      scene,
      -TITLE_WIDTH / 2,
      this.top + 36 - TITLE_HEIGHT / 2,
      'window_plate',
      TITLE_WIDTH,
      TITLE_HEIGHT,
    )
    const body = nineSlice(
      scene,
      this.left + BORDER,
      this.top + header,
      'window_plate',
      width - BORDER * 2,
      height - header - BORDER,
    )
    const heading = scene.add.text(0, this.top + 36, title, PLATE_TEXT).setOrigin(0.5)
    const close = closeButton(scene, -this.left - 36, this.top + 36, () => this.cancel())
    this.add([frame, titlePlate, body, heading, close])
    this.setDepth(10).setVisible(false)
  }

  get isOpen() {
    return this.visible
  }

  open() {
    this.refresh()
    this.setVisible(true)
  }

  cancel() {
    this.setVisible(false)
  }

  refresh() {}
}
