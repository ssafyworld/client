import { GameObjects, Input, type Scene } from 'phaser'

export const SLIDER_CHANGE = 'slider-change'

const HANDLE_WIDTH = 6
const HANDLE_OVERHANG = 4
const HIT_PADDING = 8
const OUTLINE = 0x1a1229
const HANDLE = 0xffffff

export type TrackPaint = (t: number) => number

export class Slider extends GameObjects.Container {
  private readonly track: GameObjects.Graphics
  private readonly handle: GameObjects.Rectangle
  private readonly trackWidth: number
  private readonly trackHeight: number
  private dragging = false
  private current = 0

  constructor(
    scene: Scene,
    x: number,
    y: number,
    width: number,
    height: number,
    private paint: TrackPaint,
  ) {
    super(scene, x, y)
    this.trackWidth = width
    this.trackHeight = height
    this.track = scene.add.graphics()
    this.handle = scene.add
      .rectangle(0, height / 2, HANDLE_WIDTH, height + HANDLE_OVERHANG * 2, HANDLE)
      .setStrokeStyle(2, OUTLINE)
    const hit = scene.add
      .zone(width / 2, height / 2, width + HIT_PADDING * 2, height + HIT_PADDING * 2)
      .setInteractive({ useHandCursor: true })
    this.add([this.track, this.handle, hit])

    hit.on(Input.Events.GAMEOBJECT_POINTER_DOWN, (pointer: Input.Pointer) => {
      this.dragging = true
      this.setFromPointer(pointer)
    })
    scene.input.on(Input.Events.POINTER_MOVE, this.onPointerMove, this)
    scene.input.on(Input.Events.POINTER_UP, this.onPointerUp, this)
    scene.input.on(Input.Events.POINTER_UP_OUTSIDE, this.onPointerUp, this)

    this.redraw()
  }

  get value() {
    return this.current
  }

  setValue(value: number) {
    this.current = Math.min(1, Math.max(0, value))
    this.handle.x = Math.round(this.current * this.trackWidth)
    return this
  }

  setPaint(paint: TrackPaint) {
    this.paint = paint
    this.redraw()
    return this
  }

  redraw() {
    const g = this.track.clear()
    for (let i = 0; i < this.trackWidth; i++) {
      g.fillStyle(this.paint(i / (this.trackWidth - 1)))
      g.fillRect(i, 0, 1, this.trackHeight)
    }
    g.lineStyle(2, OUTLINE).strokeRect(-1, -1, this.trackWidth + 2, this.trackHeight + 2)
    return this
  }

  private onPointerMove(pointer: Input.Pointer) {
    if (this.dragging && pointer.isDown) this.setFromPointer(pointer)
  }

  private onPointerUp() {
    this.dragging = false
  }

  private setFromPointer(pointer: Input.Pointer) {
    const local = this.getWorldTransformMatrix().applyInverse(pointer.x, pointer.y)
    const prev = this.current
    this.setValue(local.x / this.trackWidth)
    if (this.current !== prev) this.emit(SLIDER_CHANGE, this.current)
  }

  override destroy(fromScene?: boolean) {
    this.scene?.input.off(Input.Events.POINTER_MOVE, this.onPointerMove, this)
    this.scene?.input.off(Input.Events.POINTER_UP, this.onPointerUp, this)
    this.scene?.input.off(Input.Events.POINTER_UP_OUTSIDE, this.onPointerUp, this)
    super.destroy(fromScene)
  }
}
