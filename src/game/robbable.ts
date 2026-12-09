import { type Tilemaps } from 'phaser'

import { type FighterSnapshot } from '@/realtime/survival'

const RANGE_X = 80
const RANGE_Y = 40
const FEET_X = -1
const FEET_Y = 45
const SAMPLE_PX = 8

type Point = { x: number; y: number }

function canSee(walls: Tilemaps.TilemapLayer, from: Point, to: Point) {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / SAMPLE_PX))
  for (let step = 1; step <= steps; step++) {
    const x = from.x + (dx * step) / steps + FEET_X
    const y = from.y + (dy * step) / steps + FEET_Y
    if (walls.getTileAtWorldXY(x, y)?.collides) return false
  }
  return true
}

export function hasRobbable(
  walls: Tilemaps.TilemapLayer,
  self: Point,
  selfId: string | null,
  fighters: Iterable<FighterSnapshot>,
) {
  for (const other of fighters) {
    if (other.sessionId === selfId || other.stunnedUntil === 0) continue
    if (Math.abs(other.x - self.x) > RANGE_X || Math.abs(other.y - self.y) > RANGE_Y) continue
    if (canSee(walls, self, other)) return true
  }
  return false
}
