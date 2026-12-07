import { WEBGL, type Cameras, type FX, type Scene } from 'phaser'

import type { GameTime } from '@/realtime/world'

export const NIGHT_BRIGHTNESS = 0.45
const APPLY_EPSILON = 0.001

function lerp(from: number, to: number, progress: number) {
  return from + (to - from) * progress
}

export function brightnessAt(gameTime: GameTime | null, now: number) {
  if (!gameTime) return 1
  if (gameTime.phase === 'day') return 1
  if (gameTime.phase === 'night') return NIGHT_BRIGHTNESS
  const span = gameTime.endsAt - gameTime.startedAt
  const progress = span > 0 ? Math.min(1, Math.max(0, (now - gameTime.startedAt) / span)) : 1
  return gameTime.phase === 'sunrise' ? lerp(NIGHT_BRIGHTNESS, 1, progress) : lerp(1, NIGHT_BRIGHTNESS, progress)
}

export class DayNight {
  private readonly fx?: FX.ColorMatrix
  private gameTime: GameTime | null
  private applied = 1

  constructor(scene: Scene, camera: Cameras.Scene2D.Camera, initial: GameTime | null) {
    this.gameTime = initial
    if (scene.sys.game.renderer.type === WEBGL) this.fx = camera.postFX.addColorMatrix()
  }

  setGameTime(gameTime: GameTime | null) {
    this.gameTime = gameTime
  }

  update(now: number) {
    if (!this.fx) return
    const next = brightnessAt(this.gameTime, now)
    const settled = next === 1 || next === NIGHT_BRIGHTNESS
    if (next === this.applied || (!settled && Math.abs(next - this.applied) < APPLY_EPSILON)) return
    this.applied = next
    this.fx.brightness(next)
  }
}
