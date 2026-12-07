import { GameObjects, Geom, Math as PhaserMath, type Scene } from 'phaser'

import { EventBus } from '@/game/EventBus'
import { HiddenTextInput } from '@/game/hud/HiddenTextInput'
import {
  ART_SCALE,
  bindClick,
  DARK_TEXT,
  HUD_ATLAS,
  MUTED_TEXT,
  nineSlice,
  PLATE_TEXT,
  TEXT,
  WoodButton,
} from '@/game/hud/style'
import { getKeymap, keyName } from '@/game/input/keymap'
import {
  CHAT_FOCUS,
  type ChatRejectReason,
  connectWorld,
  getChatLog,
  getWorldStatus,
  sendChat,
} from '@/realtime/world'

const MAX_LENGTH = 200
const NOTICE_MS = 3000
const LEFT = 16
const WIDTH = 480
const INPUT_HEIGHT = 44
const PAD = 12
const GAP = 8
const LINE_HEIGHT = 28
const ACTIVE_LINES = 7
const IDLE_LINES = 4
const IDLE_ALPHA = 0.65
const SCROLL_WIDTH = 12
const WHEEL_STEP = 40
const MIN_THUMB = 32
const CARET_BLINK_MS = 500
const NAME_COLOR = '#ffd76a'
const PLATE_NAME_COLOR = '#a5521c'
const ERROR_COLOR = '#b3261e'
const PAPER_COLOR = '#f6eacc'
const INK = 0x3b2413
const STROKE_WIDTH = 4
const STROKE_COLOR = '#1a1229'

const REJECT_TEXT: Record<ChatRejectReason, string> = {
  'rate-limited': '메시지를 너무 빨리 보내고 있습니다.',
  'too-long': `메시지는 ${MAX_LENGTH}자까지 보낼 수 있습니다.`,
  empty: '내용을 입력해 주세요.',
  invalid: '보낼 수 없는 메시지입니다.',
  unavailable: '메시지를 보내지 못했습니다.',
}

interface Line {
  id: string
  part: number
  name: string
  body: string
}

interface Row {
  name: GameObjects.Text
  body: GameObjects.Text
}

export class ChatBox {
  private readonly input: HiddenTextInput
  private readonly panel: GameObjects.NineSlice
  private readonly rows: Row[]
  private readonly measure: GameObjects.Text
  private readonly typed: GameObjects.Text
  private readonly widthProbe = document.createElement('canvas').getContext('2d')!
  private readonly hint: GameObjects.Text
  private readonly caret: GameObjects.Rectangle
  private readonly underline: GameObjects.Rectangle
  private readonly track: GameObjects.NineSlice
  private readonly thumb: GameObjects.NineSlice
  private readonly banner: GameObjects.Text
  private readonly retry: WoodButton
  private readonly notice: GameObjects.Text
  private noticeTimer?: Phaser.Time.TimerEvent
  private lines: Line[] = []
  private offset = 0
  private wheel = 0
  private opened = false
  private readonly inputTop: number
  private readonly logTop: number
  private readonly logHeight = ACTIVE_LINES * LINE_HEIGHT + PAD * 2
  private readonly bounds: Geom.Rectangle

  constructor(
    private readonly scene: Scene,
    requestOpen: () => void,
  ) {
    this.inputTop = scene.scale.height - 16 - INPUT_HEIGHT
    this.logTop = this.inputTop - GAP - this.logHeight
    this.bounds = new Geom.Rectangle(LEFT, this.logTop - 96, WIDTH, scene.scale.height - this.logTop + 96)

    this.panel = nineSlice(scene, LEFT, this.logTop, 'chat_panel', WIDTH, this.logHeight)
    const inputBack = nineSlice(scene, LEFT, this.inputTop, 'chat_input', WIDTH, INPUT_HEIGHT)
    bindClick(inputBack.setInteractive(), requestOpen)

    const shadow = { ...TEXT, stroke: STROKE_COLOR, strokeThickness: STROKE_WIDTH }
    this.rows = Array.from({ length: ACTIVE_LINES }, (_, index) => {
      const y = this.logTop + PAD + index * LINE_HEIGHT
      return {
        name: scene.add.text(LEFT + PAD, y, '', { ...shadow, color: NAME_COLOR }),
        body: scene.add.text(LEFT + PAD, y, '', shadow),
      }
    })
    this.measure = scene.add
      .text(0, 0, '', { ...shadow, wordWrap: { width: WIDTH - PAD * 3 - SCROLL_WIDTH, useAdvancedWrap: true } })
      .setVisible(false)

    const middle = this.inputTop + INPUT_HEIGHT / 2
    this.typed = scene.add.text(LEFT + PAD, middle, '', PLATE_TEXT).setOrigin(0, 0.5)
    this.widthProbe.font = `${TEXT.fontSize} ${TEXT.fontFamily}`
    this.hint = scene.add.text(LEFT + PAD, middle, '', { ...PLATE_TEXT, color: MUTED_TEXT }).setOrigin(0, 0.5)
    this.caret = scene.add.rectangle(0, middle, 2, 24, INK).setOrigin(0, 0.5)
    this.underline = scene.add.rectangle(0, middle + 14, 0, 2, INK).setOrigin(0, 0.5)

    const trackX = LEFT + WIDTH - PAD - SCROLL_WIDTH
    const trackHeight = this.logHeight - PAD * 2
    this.track = this.bar(trackX, 'scroll_track', trackHeight)
    this.thumb = this.bar(trackX, 'scroll_thumb', trackHeight)
    this.thumb.setInteractive({ useHandCursor: true })
    scene.input.setDraggable(this.thumb)
    this.thumb.on('drag', (_pointer: unknown, _x: number, y: number) => this.dragTo(y))

    const bannerStyle = { ...PLATE_TEXT, backgroundColor: PAPER_COLOR, padding: { x: 10, y: 6 } }
    this.banner = scene.add.text(LEFT, this.logTop - GAP, '', bannerStyle).setOrigin(0, 1)
    this.retry = new WoodButton(scene, 0, this.logTop - GAP - 20, '다시 연결', () => void connectWorld())
    this.notice = scene.add
      .text(LEFT, this.logTop - GAP - 44, '', { ...bannerStyle, color: ERROR_COLOR })
      .setOrigin(0, 1)
      .setVisible(false)

    this.input = new HiddenTextInput(scene.game.canvas.parentElement ?? document.body, MAX_LENGTH, {
      change: () => this.renderInput(),
      submit: () => this.submit(),
      cancel: () => this.close(),
      scroll: (pages) => this.scrollBy(pages * (ACTIVE_LINES - 1)),
    })

    scene.input.on('wheel', this.onWheel, this)
    scene.time.addEvent({ delay: CARET_BLINK_MS, loop: true, callback: () => this.blink() })
    this.refreshStatus()
    this.refreshLog()
  }

  get active() {
    return this.opened
  }

  contains(x: number, y: number) {
    return this.bounds.contains(x, y)
  }

  open() {
    if (!this.opened) {
      this.opened = true
      this.offset = 0
      EventBus.emit(CHAT_FOCUS)
      this.styleRows()
      this.renderLog()
    }
    this.input.focus()
    this.renderInput()
  }

  close() {
    if (!this.opened) return
    this.opened = false
    this.offset = 0
    this.input.blur()
    this.styleRows()
    this.renderLog()
    this.renderInput()
  }

  refreshLog() {
    const anchor = this.offset > 0 ? this.lines[this.lines.length - 1 - this.offset] : undefined
    this.lines = getChatLog().flatMap(({ id, nickname, text }) => {
      const prefix = `${nickname}: `
      return this.measure.getWrappedText(prefix + text).map((wrapped, part) => {
        const name = part === 0 && wrapped.startsWith(`${nickname}:`) ? wrapped.slice(0, prefix.length) : ''
        return { id, part, name, body: wrapped.slice(name.length) }
      })
    })
    if (anchor) {
      const index = this.lines.findIndex((line) => line.id === anchor.id && line.part === anchor.part)
      this.offset = index >= 0 ? this.lines.length - 1 - index : this.maxOffset
    }
    this.renderLog()
  }

  refreshStatus() {
    const { status, message } = getWorldStatus()
    const failed = status === 'rejected' || status === 'offline'
    let text = ''
    if (status === 'reconnecting') text = '연결이 불안정합니다. 다시 연결하는 중...'
    else if (status === 'connecting') text = '월드에 접속하는 중...'
    else if (failed) text = message
    this.banner.setText(text).setVisible(text !== '')
    this.retry.setPosition(LEFT + this.banner.width + GAP + this.retry.width / 2, this.retry.y).setVisible(failed)
    this.renderInput()
  }

  refreshKeys() {
    this.renderInput()
  }

  reject(reason: ChatRejectReason) {
    this.showNotice(REJECT_TEXT[reason] ?? REJECT_TEXT.invalid)
  }

  destroy() {
    this.scene.input.off('wheel', this.onWheel, this)
    this.input.destroy()
  }

  private get maxOffset() {
    return Math.max(0, this.lines.length - ACTIVE_LINES)
  }

  private bar(x: number, frame: string, height: number) {
    return this.scene.add
      .nineslice(x, this.logTop + PAD, HUD_ATLAS, frame, SCROLL_WIDTH / ART_SCALE, height / ART_SCALE, 0, 0, 4, 4)
      .setOrigin(0)
      .setScale(ART_SCALE)
  }

  private showNotice(message: string) {
    this.noticeTimer?.remove()
    this.notice.setText(message).setVisible(true)
    this.noticeTimer = this.scene.time.delayedCall(NOTICE_MS, () => this.notice.setVisible(false))
  }

  private submit() {
    const value = this.input.value.trim()
    if (!value) return
    if (getWorldStatus().status !== 'online') {
      this.showNotice('월드에 연결되어 있지 않습니다.')
      return
    }
    sendChat(value)
    this.input.clear()
    this.offset = 0
    this.renderInput()
    this.renderLog()
  }

  private onWheel(pointer: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number) {
    if (!this.opened || !this.contains(pointer.x, pointer.y)) return
    this.wheel += dy
    const steps = Math.trunc(this.wheel / WHEEL_STEP)
    if (steps === 0) return
    this.wheel -= steps * WHEEL_STEP
    this.scrollBy(-steps)
  }

  private scrollBy(lines: number) {
    this.offset = PhaserMath.Clamp(this.offset + lines, 0, this.maxOffset)
    this.renderLog()
  }

  private dragTo(y: number) {
    const room = this.track.height * ART_SCALE - this.thumb.height * ART_SCALE
    if (room <= 0) return
    const ratio = PhaserMath.Clamp((y - this.logTop - PAD) / room, 0, 1)
    this.offset = Math.round((1 - ratio) * this.maxOffset)
    this.renderLog()
  }

  private styleRows() {
    const stroke = this.opened ? 0 : STROKE_WIDTH
    for (const { name, body } of this.rows) {
      name.setColor(this.opened ? PLATE_NAME_COLOR : NAME_COLOR).setStroke(STROKE_COLOR, stroke)
      body.setColor(this.opened ? DARK_TEXT : '#ffffff').setStroke(STROKE_COLOR, stroke)
    }
  }

  private renderLog() {
    this.offset = PhaserMath.Clamp(this.offset, 0, this.maxOffset)
    const count = this.opened ? ACTIVE_LINES : IDLE_LINES
    const end = this.lines.length - this.offset
    const visible = this.lines.slice(Math.max(0, end - count), end)
    const first = ACTIVE_LINES - visible.length
    this.rows.forEach((row, index) => {
      const line = visible[index - first]
      const alpha = this.opened ? 1 : IDLE_ALPHA
      row.name.setText(line?.name ?? '').setAlpha(alpha)
      row.body.setText(line?.body ?? '').setAlpha(alpha)
      row.body.setX(line?.name ? row.name.x + row.name.width - (this.opened ? 0 : STROKE_WIDTH) : row.name.x)
    })
    this.panel.setVisible(this.opened)

    const scrollable = this.opened && this.maxOffset > 0
    this.track.setVisible(scrollable)
    this.thumb.setVisible(scrollable)
    if (!scrollable) return
    const trackHeight = this.track.height * ART_SCALE
    const thumbHeight = Math.max(MIN_THUMB, Math.round((trackHeight * ACTIVE_LINES) / this.lines.length))
    this.thumb.setSize(SCROLL_WIDTH / ART_SCALE, thumbHeight / ART_SCALE)
    this.thumb.setY(this.logTop + PAD + (trackHeight - thumbHeight) * (1 - this.offset / this.maxOffset))
  }

  private renderInput() {
    const value = this.input.value
    const placeholder = this.opened ? '' : `${keyName(getKeymap().chat)} 키로 채팅`
    this.hint.setText(placeholder).setVisible(!this.opened)
    this.typed.setVisible(this.opened)
    this.caret.setVisible(this.opened)
    this.underline.setVisible(false)
    if (!this.opened) return

    const maxWidth = WIDTH - PAD * 2 - 4
    const caret = this.input.caret
    let start = 0
    const splitsPair = (index: number) => {
      const code = value.charCodeAt(index)
      return code >= 0xdc00 && code <= 0xdfff
    }
    while (start < caret && (splitsPair(start) || this.widthOf(value.slice(start, caret)) > maxWidth)) start++
    let end = value.length
    while (end > caret && (splitsPair(end) || this.widthOf(value.slice(start, end)) > maxWidth)) end--
    this.typed.setText(value.slice(start, end))
    this.caret.setX(this.typed.x + this.widthOf(value.slice(start, caret)))

    const composition = this.input.composition
    if (!composition) return
    const from = Math.max(start, composition.start)
    const to = Math.min(end, composition.start + composition.length)
    if (to <= from) return
    this.underline
      .setPosition(this.typed.x + this.widthOf(value.slice(start, from)), this.underline.y)
      .setSize(this.widthOf(value.slice(from, to)), 2)
      .setVisible(true)
  }

  private widthOf(text: string) {
    return this.widthProbe.measureText(text).width
  }

  private blink() {
    if (this.opened) this.caret.setVisible(!this.caret.visible)
  }
}
