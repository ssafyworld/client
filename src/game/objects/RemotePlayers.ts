import type { Scene } from 'phaser'

import { Player, toExpression } from '@/game/objects/Player'
import type { PlayerSnapshot } from '@/realtime/world'
import { sameEquipment } from '@/utils/equipment'

const SMOOTHING_MS = 50
const MAX_EXTRAPOLATION_MS = 200
const SNAP_DISTANCE = 200

interface Remote {
  player: Player
  baseX: number
  baseY: number
  vx: number
  vy: number
  receivedAt: number
  applied?: PlayerSnapshot
}

export class RemotePlayers {
  private readonly remotes = new Map<string, Remote>()

  constructor(
    private readonly scene: Scene,
    private readonly onCreate: (player: Player) => void,
  ) {}

  upsert(snapshot: PlayerSnapshot) {
    const existing = this.remotes.get(snapshot.sessionId)
    if (existing) {
      this.apply(existing, snapshot)
      return
    }
    const player = new Player(this.scene, snapshot.x, snapshot.y, 'chick')
    player.body.enable = false
    this.onCreate(player)
    const remote: Remote = {
      player,
      baseX: snapshot.x,
      baseY: snapshot.y,
      vx: snapshot.vx,
      vy: snapshot.vy,
      receivedAt: performance.now(),
    }
    this.remotes.set(snapshot.sessionId, remote)
    this.apply(remote, snapshot)
  }

  get(sessionId: string) {
    return this.remotes.get(sessionId)?.player
  }

  remove(sessionId: string) {
    const remote = this.remotes.get(sessionId)
    if (!remote) return
    remote.player.destroy()
    this.remotes.delete(sessionId)
  }

  clear() {
    for (const sessionId of Array.from(this.remotes.keys())) this.remove(sessionId)
  }

  update(delta: number) {
    const factor = 1 - Math.exp(-delta / SMOOTHING_MS)
    const now = performance.now()
    for (const remote of this.remotes.values()) {
      const { player } = remote
      const elapsedSeconds = Math.min(now - remote.receivedAt, MAX_EXTRAPOLATION_MS) / 1000
      const targetX = remote.baseX + remote.vx * elapsedSeconds
      const targetY = remote.baseY + remote.vy * elapsedSeconds
      const dx = targetX - player.x
      const dy = targetY - player.y
      if (Math.hypot(dx, dy) > SNAP_DISTANCE) player.setPosition(targetX, targetY)
      else player.setPosition(player.x + dx * factor, player.y + dy * factor)
    }
  }

  private apply(remote: Remote, snapshot: PlayerSnapshot) {
    const { player } = remote
    const previous = remote.applied
    remote.baseX = snapshot.x
    remote.baseY = snapshot.y
    remote.vx = snapshot.vx
    remote.vy = snapshot.vy
    remote.receivedAt = performance.now()
    remote.applied = snapshot
    if (!previous || previous.nickname !== snapshot.nickname) player.setDisplayName(snapshot.nickname)
    if (!previous || previous.colors.join() !== snapshot.colors.join()) player.setColors(snapshot.colors)
    if (
      !previous ||
      previous.studying !== snapshot.studying ||
      previous.studyStartedAt !== snapshot.studyStartedAt
    ) {
      player.setRemoteStudying(snapshot.studying, snapshot.studyStartedAt)
    }
    if (!previous || previous.expression !== snapshot.expression) {
      player.setExpression(toExpression(snapshot.expression))
    }
    if (!previous || !sameEquipment(previous.equipment, snapshot.equipment)) {
      player.setEquipment(snapshot.equipment)
    }
    if (!previous || previous.facing !== snapshot.facing || previous.moving !== snapshot.moving) {
      player.setRemoteMotion(snapshot.facing, snapshot.moving)
    }
  }
}
