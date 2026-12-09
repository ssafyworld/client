import type { GameObjects, Scene } from 'phaser'

import { ART_SCALE, HUD_ATLAS, nineSlice, PLATE_TEXT, TEXT, WINDOW_CORNER, WoodButton } from '@/game/hud/style'
import type { Tooltip } from '@/game/hud/Tooltip'

const DEPTH = 5
const MARGIN = 16
const HEIGHT = 76
const BORDER = 12
const BUTTON_WIDTH = 96
const HINT_X = 80
const HINT_GAP = 8
const BELOW_HEIGHT = 28
const PERSON_WIDTH = 22
const PERSON_GAP = 6
const WIDTH = 296
const TEXT_X = -52
const BUTTON_X = 84
const COUNT_Y = HEIGHT + BELOW_HEIGHT / 2

export interface TopTimerButton {
  label: string
  hint: () => string
  onPress: () => void
}

export class TopTimer {
  private readonly window: GameObjects.Container
  private readonly label: GameObjects.Text
  private readonly value: GameObjects.Text
  private readonly count: GameObjects.Text
  private readonly person: GameObjects.Image
  private readonly check: GameObjects.Text
  private hovering = false

  constructor(
    scene: Scene,
    private readonly tooltip: Tooltip,
    button: TopTimerButton,
  ) {
    const small = { ...PLATE_TEXT, fontSize: '12px' }
    const frame = nineSlice(scene, -WIDTH / 2, 0, 'window_frame', WIDTH, HEIGHT, WINDOW_CORNER)
    const plate = nineSlice(scene, -WIDTH / 2 + BORDER, BORDER, 'window_plate', WIDTH - BORDER * 2, HEIGHT - BORDER * 2)
    this.label = scene.add.text(TEXT_X, 25, '', small).setOrigin(0.5)
    this.value = scene.add.text(TEXT_X, 48, '', PLATE_TEXT).setOrigin(0.5)
    this.count = scene.add
      .text(BUTTON_X, COUNT_Y, '', { ...TEXT, stroke: '#333333', strokeThickness: 4 })
      .setOrigin(0, 0.5)
    this.person = scene.add.image(BUTTON_X, COUNT_Y + 1, HUD_ATLAS, 'icon_person').setScale(ART_SCALE)
    const hintY = MARGIN + HEIGHT + BELOW_HEIGHT + HINT_GAP
    const control = new WoodButton(scene, BUTTON_X, HEIGHT / 2, button.label, button.onPress, BUTTON_WIDTH).onHover(
      () => {
        this.hovering = true
        tooltip.show(scene.scale.width / 2 + HINT_X, hintY, button.hint())
      },
      () => this.hideHint(),
    )
    this.check = scene.add
      .text(BUTTON_X + BUTTON_WIDTH / 2 - 4, HEIGHT / 2 - 18, '✓', {
        ...PLATE_TEXT,
        fontSize: '32px',
        color: '#2e9e44',
        stroke: '#ffffff',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setVisible(false)
    this.window = scene.add
      .container(scene.scale.width / 2, MARGIN, [
        frame,
        plate,
        this.label,
        this.value,
        this.person,
        this.count,
        control,
        this.check,
      ])
      .setDepth(DEPTH)
      .setVisible(false)
  }

  show(label: string, value: string, count: number) {
    this.window.setVisible(true)
    this.label.setText(label)
    this.value.setText(value)
    this.count.setText(`${count}`)
    const left = Math.round(BUTTON_X - (PERSON_WIDTH + PERSON_GAP + this.count.width) / 2)
    this.person.setX(left + PERSON_WIDTH / 2 + 1)
    this.count.setX(left + PERSON_WIDTH + PERSON_GAP)
  }

  setChecked(checked: boolean) {
    this.check.setVisible(checked)
  }

  hide() {
    this.window.setVisible(false)
    this.hideHint()
  }

  private hideHint() {
    if (!this.hovering) return
    this.hovering = false
    this.tooltip.hide()
  }
}
