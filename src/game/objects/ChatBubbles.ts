import { GameObjects, type Scene, type Types } from 'phaser'

export const BUBBLE_KEY = 'bubble'
const BODY_FRAME = 'body_0'
const TAIL_FRAME = 'tail_0'
const SCALE = 2
const SLICE = 5
const MIN_BODY_SIZE = 16
const MAX_BUBBLES = 3
const BASE_MS = 3000
const PER_CHAR_MS = 100
const MAX_MS = 10000
const WRAP_WIDTH = 220
const PADDING_X = 12
const PADDING_Y = 8
const STACK_GAP = 4
const TAIL_HEIGHT = 5
const TAIL_OVERLAP = 1
const TAIL_DROP = (TAIL_HEIGHT - TAIL_OVERLAP) * SCALE
const TEXT_STYLE: Types.GameObjects.Text.TextStyle = {
  fontFamily: 'system-ui, sans-serif',
  fontSize: '16px',
  color: '#1a1229',
  align: 'center',
  wordWrap: { width: WRAP_WIDTH, useAdvancedWrap: true },
}

interface Bubble {
  body: GameObjects.NineSlice
  tail: GameObjects.Image
  text: GameObjects.Text
  expiresAt: number
  height: number
}

export function bubbleDuration(text: string) {
  return Math.min(MAX_MS, BASE_MS + PER_CHAR_MS * Array.from(text).length)
}

export class ChatBubbles extends GameObjects.Container {
  private readonly bubbles: Bubble[] = []
  private dirty = false

  constructor(scene: Scene) {
    super(scene, 0, 0)
    scene.add.existing(this)
  }

  get isEmpty() {
    return this.bubbles.length === 0
  }

  push(text: string, now = Date.now()) {
    while (this.bubbles.length >= MAX_BUBBLES) this.dispose(this.bubbles.shift())
    const label = this.scene.add.text(0, 0, text, TEXT_STYLE).setOrigin(0.5)
    const bodyWidth = Math.max(MIN_BODY_SIZE, Math.ceil((label.width + PADDING_X * 2) / SCALE))
    const bodyHeight = Math.max(MIN_BODY_SIZE, Math.ceil((label.height + PADDING_Y * 2) / SCALE))
    const body = this.scene.add
      .nineslice(0, 0, BUBBLE_KEY, BODY_FRAME, bodyWidth, bodyHeight, SLICE, SLICE, SLICE, SLICE)
      .setScale(SCALE)
    const tail = this.scene.add.image(0, 0, BUBBLE_KEY, TAIL_FRAME).setScale(SCALE).setOrigin(0.5, 0)
    this.add([body, tail, label])
    this.bubbles.push({
      body,
      tail,
      text: label,
      expiresAt: now + bubbleDuration(text),
      height: bodyHeight * SCALE + TAIL_DROP,
    })
    this.dirty = true
    this.layout()
  }

  tick(now = Date.now()) {
    const alive = this.bubbles.filter((bubble) => bubble.expiresAt > now)
    if (alive.length !== this.bubbles.length) {
      for (const bubble of this.bubbles) if (!alive.includes(bubble)) this.dispose(bubble)
      this.bubbles.splice(0, this.bubbles.length, ...alive)
    }
    if (this.dirty) this.layout()
  }

  private dispose(bubble?: Bubble) {
    if (!bubble) return
    bubble.body.destroy()
    bubble.tail.destroy()
    bubble.text.destroy()
    this.dirty = true
  }

  private layout() {
    this.dirty = false
    let cursor = 0
    for (const { body, tail, text, height } of [...this.bubbles].reverse()) {
      const bodyBottom = cursor - TAIL_DROP
      const bodyCenter = bodyBottom - body.displayHeight / 2
      tail.setPosition(0, bodyBottom - TAIL_OVERLAP * SCALE)
      body.setPosition(0, bodyCenter)
      text.setPosition(0, Math.round(bodyCenter))
      cursor -= height + STACK_GAP
    }
  }
}
