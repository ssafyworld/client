import { GameObjects, Geom, Input, Math as PhaserMath, type Scene } from 'phaser'

import { ART_SCALE, bindClick, DARK_TEXT, FONT_FAMILY, HUD_ATLAS, MUTED_TEXT, nineSlice } from '@/game/hud/style'
import { addChickIcon } from '@/game/objects/chickLayers'
import type { Equipment } from '@/utils/equipment'

const BAR_WIDTH = 12
const BAR_GAP = 6
const BAR_HIT_PAD = 6
const MIN_THUMB = 24
const LINE_HEIGHT = 16
const TEXT_INSET = 8
const TEXT = { fontFamily: FONT_FAMILY, fontSize: '12px', color: DARK_TEXT }

export interface CostumeEntry {
  key: string
  equipment: Equipment
  label: string
  note?: string
}

export interface CostumeGridLayout {
  columns: number
  rows: number
  cellWidth: number
  cellHeight: number
  gap: number
}

function isShown(node: GameObjects.Container): boolean {
  return node.visible && (!node.parentContainer || isShown(node.parentContainer))
}

export class CostumeGrid extends GameObjects.Container {
  locked = false
  private readonly viewWidth: number
  private readonly viewHeight: number
  private readonly cellLayer: GameObjects.Container
  private readonly clip: GameObjects.Graphics
  private readonly track: GameObjects.NineSlice
  private readonly thumb: GameObjects.NineSlice
  private readonly barHit: GameObjects.Zone
  private readonly cells = new Map<string, GameObjects.NineSlice>()
  private entries: CostumeEntry[] = []
  private selected: string | null = null
  private offset = 0
  private grab: number | null = null
  private signature = ''

  constructor(
    scene: Scene,
    x: number,
    y: number,
    private readonly layout: CostumeGridLayout,
    private readonly onSelect: (key: string) => void,
  ) {
    super(scene, x, y)
    scene.add.existing(this)
    this.viewWidth = layout.columns * (layout.cellWidth + layout.gap) - layout.gap
    this.viewHeight = layout.rows * (layout.cellHeight + layout.gap) - layout.gap
    this.cellLayer = scene.add.container(0, 0)
    this.clip = scene.make.graphics({}, false)
    this.cellLayer.setMask(this.clip.createGeometryMask())
    const barX = this.viewWidth + BAR_GAP
    this.track = this.bar(barX, 'scroll_track')
    this.thumb = this.bar(barX, 'scroll_thumb')
    this.barHit = scene.add
      .zone(barX - BAR_HIT_PAD, 0, BAR_WIDTH + BAR_HIT_PAD * 2, this.viewHeight)
      .setOrigin(0)
      .setInteractive({ useHandCursor: true })
    this.barHit.on(Input.Events.GAMEOBJECT_POINTER_DOWN, (pointer: Input.Pointer) => this.startDrag(pointer))
    this.add([this.cellLayer, this.track, this.thumb, this.barHit])
    scene.input.on(Input.Events.POINTER_WHEEL, this.onWheel, this)
    scene.input.on(Input.Events.POINTER_MOVE, this.drag, this)
    scene.input.on(Input.Events.POINTER_UP, this.stopDrag, this)
    scene.input.on(Input.Events.POINTER_UP_OUTSIDE, this.stopDrag, this)
    this.scrollTo(0)
  }

  show(entries: CostumeEntry[], selected: string | null) {
    const signature = JSON.stringify(entries)
    this.selected = selected
    this.drawClip()
    if (signature === this.signature) {
      this.paint()
      return
    }
    this.signature = signature
    this.entries = entries
    this.render()
  }

  select(key: string) {
    this.selected = key
    this.paint()
  }

  resetScroll() {
    this.offset = 0
    this.grab = null
    this.signature = ''
  }

  override destroy(fromScene?: boolean) {
    this.scene?.input.off(Input.Events.POINTER_WHEEL, this.onWheel, this)
    this.scene?.input.off(Input.Events.POINTER_MOVE, this.drag, this)
    this.scene?.input.off(Input.Events.POINTER_UP, this.stopDrag, this)
    this.scene?.input.off(Input.Events.POINTER_UP_OUTSIDE, this.stopDrag, this)
    this.clip.destroy()
    super.destroy(fromScene)
  }

  private get contentHeight() {
    const { columns, cellHeight, gap } = this.layout
    return Math.ceil(this.entries.length / columns) * (cellHeight + gap) - gap
  }

  private get maxOffset() {
    return Math.max(0, this.contentHeight - this.viewHeight)
  }

  private get thumbHeight() {
    return Math.max(MIN_THUMB, Math.round((this.viewHeight * this.viewHeight) / this.contentHeight))
  }

  private bar(x: number, frame: string) {
    return this.scene.add
      .nineslice(x, 0, HUD_ATLAS, frame, BAR_WIDTH / ART_SCALE, this.viewHeight / ART_SCALE, 0, 0, 4, 4)
      .setOrigin(0)
      .setScale(ART_SCALE)
  }

  private drawClip() {
    const { tx, ty } = this.getWorldTransformMatrix()
    this.clip.clear().fillStyle(0xffffff).fillRect(tx, ty, this.viewWidth, this.viewHeight)
  }

  private toLocal(pointer: Input.Pointer) {
    return this.getWorldTransformMatrix().applyInverse(pointer.x, pointer.y)
  }

  private scrollTo(offset: number) {
    this.offset = PhaserMath.Clamp(offset, 0, this.maxOffset)
    this.cellLayer.y = -Math.round(this.offset)
    const scrollable = this.maxOffset > 0
    this.track.setVisible(scrollable)
    this.thumb.setVisible(scrollable)
    this.barHit.setVisible(scrollable)
    if (!scrollable) return
    this.thumb.setSize(BAR_WIDTH / ART_SCALE, this.thumbHeight / ART_SCALE)
    this.thumb.y = (this.viewHeight - this.thumbHeight) * (this.offset / this.maxOffset)
  }

  private onWheel(pointer: Input.Pointer, _over: unknown, _dx: number, dy: number) {
    if (this.locked || !isShown(this)) return
    const { x, y } = this.toLocal(pointer)
    if (x < 0 || x > this.viewWidth + BAR_GAP + BAR_WIDTH || y < 0 || y > this.viewHeight) return
    this.scrollTo(this.offset + dy)
  }

  private startDrag(pointer: Input.Pointer) {
    const { y } = this.toLocal(pointer)
    const onThumb = y >= this.thumb.y && y <= this.thumb.y + this.thumbHeight
    this.grab = onThumb ? y - this.thumb.y : this.thumbHeight / 2
    this.drag(pointer)
  }

  private drag(pointer: Input.Pointer) {
    if (this.grab === null || !pointer.isDown) return
    const top = this.toLocal(pointer).y - this.grab
    this.scrollTo((top / (this.viewHeight - this.thumbHeight)) * this.maxOffset)
  }

  private stopDrag() {
    this.grab = null
  }

  private render() {
    const { columns, cellWidth, cellHeight, gap } = this.layout
    this.cellLayer.removeAll(true)
    this.cells.clear()
    this.entries.forEach((entry, i) => {
      const left = (i % columns) * (cellWidth + gap)
      const top = Math.floor(i / columns) * (cellHeight + gap)
      const cell = nineSlice(this.scene, left, top, 'window_slot', cellWidth, cellHeight)
      cell.setInteractive({
        hitArea: new Geom.Rectangle(0, 0, cell.width, cell.height),
        hitAreaCallback: (area: Geom.Rectangle, x: number, y: number) => {
          const viewY = top + y * ART_SCALE + this.cellLayer.y
          return area.contains(x, y) && viewY >= 0 && viewY < this.viewHeight
        },
        useHandCursor: true,
      })
      bindClick(cell, () => {
        this.select(entry.key)
        this.onSelect(entry.key)
      })
      const noteHeight = entry.note === undefined ? 0 : LINE_HEIGHT
      const center = left + cellWidth / 2
      const bottom = top + cellHeight - TEXT_INSET
      const icon = addChickIcon(this.scene, center, top + (cellHeight - noteHeight - LINE_HEIGHT) / 2, entry.equipment)
      const label = this.scene.add.text(center, bottom - noteHeight, entry.label, TEXT).setOrigin(0.5, 1)
      this.cellLayer.add([cell, ...icon, label])
      if (entry.note !== undefined) {
        const note = this.scene.add.text(center, bottom, entry.note, { ...TEXT, color: MUTED_TEXT }).setOrigin(0.5, 1)
        this.cellLayer.add(note)
      }
      this.cells.set(entry.key, cell)
    })
    this.scrollTo(this.offset)
    this.paint()
  }

  private paint() {
    for (const [key, cell] of this.cells) {
      cell.setFrame(key === this.selected ? 'window_slot_selected' : 'window_slot')
    }
  }
}
