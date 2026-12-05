import { GameObjects, Input, type Scene, type Types } from 'phaser'

import { EXPRESSIONS, EYES_KEY, type Expression } from '@/game/objects/Player'

export const EXPRESSION_SELECT = 'expression-select'

const WIDTH = 660
const HEIGHT = 440
const SLICE = 8
const COLUMNS = 4
const CELL = 140
const CELL_GAP = 16
const PREVIEW_SCALE = 0.5
const PREVIEW_FRAME = 'idle_0'
const OUTLINE = 0x1a1229
const SELECTED = 0x3396f4
const CELL_FILL = 0x1f2430
const LABELS: Record<Expression, string> = {
  default: '기본',
  frown: '찡그림',
  x: '기절',
  cry: '울음',
  smile: '웃음',
  angry: '화남',
  blank: '멍',
}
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

export class ExpressionPanel extends GameObjects.Container {
  private readonly cells: Map<Expression, GameObjects.Rectangle>

  constructor(scene: Scene, x: number, y: number, avatar: string) {
    super(scene, x, y)
    scene.add.existing(this)
    this.setVisible(false)

    const top = -HEIGHT / 2
    const background = scene.add.nineslice(0, 0, 'window', undefined, WIDTH, HEIGHT, SLICE, SLICE, SLICE, SLICE)
    const title = scene.add.text(0, top + 20, '표정', { ...TEXT, fontSize: '22px' }).setOrigin(0.5, 0)
    this.add([background, title])

    this.cells = new Map(
      EXPRESSIONS.map((expression, i) => {
        const row = Math.floor(i / COLUMNS)
        const col = i % COLUMNS
        const rowCount = Math.min(COLUMNS, EXPRESSIONS.length - row * COLUMNS)
        const cx = (col - (rowCount - 1) / 2) * (CELL + CELL_GAP)
        const cy = -80 + row * (CELL + CELL_GAP)
        const cell = scene.add
          .rectangle(cx, cy, CELL, CELL, CELL_FILL)
          .setStrokeStyle(2, OUTLINE)
          .setInteractive({ useHandCursor: true })
          .on(Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.emit(EXPRESSION_SELECT, expression))
        const body = scene.add.image(cx, cy - 14, avatar, PREVIEW_FRAME).setScale(PREVIEW_SCALE)
        const eyes = scene.add
          .image(cx, cy - 14, EYES_KEY, `${expression}_${PREVIEW_FRAME}`)
          .setScale(PREVIEW_SCALE)
        const label = scene.add.text(cx, cy + CELL / 2 - 6, LABELS[expression], TEXT).setOrigin(0.5, 1)
        this.add([cell, body, eyes, label])
        return [expression, cell] as const
      }),
    )

    const closeButton = scene.add
      .text(WIDTH / 2 - 80, HEIGHT / 2 - 28, '닫기', BUTTON)
      .setOrigin(0.5, 1)
      .setInteractive({ useHandCursor: true })
      .on(Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.close())
    this.add(closeButton)
  }

  get isOpen() {
    return this.visible
  }

  open(current: Expression) {
    for (const [expression, cell] of this.cells) {
      cell.setStrokeStyle(expression === current ? 4 : 2, expression === current ? SELECTED : OUTLINE)
    }
    this.setVisible(true)
  }

  close() {
    this.setVisible(false)
  }
}
