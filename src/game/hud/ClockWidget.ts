import { GameObjects, Input, type Scene } from 'phaser'

import { formatDate, formatGameClock, gameMinutesAt } from '@/game/gameClock'
import { hudState } from '@/game/hud/hudState'
import { ART_SCALE, DARK_TEXT, HUD_ATLAS, TEXT } from '@/game/hud/style'
import type { Tooltip } from '@/game/hud/Tooltip'
import { type GamePhase, getGameTime, serverNow } from '@/realtime/world'
import { formatDuration } from '@/utils/duration'

const WIDTH = 288
const HEIGHT = 160
const MARGIN = 16
const PHASE_LABELS: Record<GamePhase, string> = {
  sunrise: '해돋이',
  day: '낮',
  sunset: '해질녘',
  night: '밤',
}

function formatBalance(ms: number) {
  const minutes = Math.floor(Math.max(0, ms) / 60_000)
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`
}

export class ClockWidget extends GameObjects.Container {
  private readonly dial: GameObjects.Image
  private readonly date: GameObjects.Text
  private readonly time: GameObjects.Text
  private readonly balance: GameObjects.Text
  private hovering = false

  constructor(scene: Scene, private readonly tooltip: Tooltip) {
    super(scene, scene.scale.width - WIDTH - MARGIN, MARGIN)
    scene.add.existing(this)
    const style = { ...TEXT, color: DARK_TEXT }
    const plate = scene.add.image(0, 0, HUD_ATLAS, 'clock').setOrigin(0).setScale(ART_SCALE)
    this.dial = scene.add.image(8, 8, HUD_ATLAS, 'dial_day').setOrigin(0).setScale(ART_SCALE).setInteractive()
    this.dial.on('pointerover', () => (this.hovering = true))
    const leave = () => {
      if (!this.hovering) return
      this.hovering = false
      this.tooltip.hide()
    }
    this.dial.on('pointerout', leave)
    scene.input.on(Input.Events.GAME_OUT, leave)
    this.date = scene.add.text(204, 34, '', style).setOrigin(0.5)
    this.time = scene.add.text(204, 90, '', style).setOrigin(0.5)
    this.balance = scene.add.text(158, 138, '', style).setOrigin(0.5)
    this.add([plate, this.dial, this.date, this.time, this.balance])
  }

  tick() {
    const gameTime = getGameTime()
    const now = serverNow()
    const frame = `dial_${gameTime?.phase ?? 'day'}`
    if (this.dial.frame.name !== frame) this.dial.setFrame(frame)
    this.date.setText(formatDate(new Date(now)))
    this.time.setText(gameTime ? formatGameClock(gameMinutesAt(now)) : '--:--')
    this.balance.setText(formatBalance(hudState.balanceMs))
    if (!this.hovering) return
    if (!gameTime) {
      this.tooltip.hide()
      return
    }
    this.tooltip.show(
      this.x + 64,
      this.y + HEIGHT + 4,
      `${PHASE_LABELS[gameTime.phase]} ${formatDuration(gameTime.endsAt - now)}`,
    )
  }
}
