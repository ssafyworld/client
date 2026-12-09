import { GameObjects, type Scene } from 'phaser'

import { EventBus } from '@/game/EventBus'
import { HUD_LOGOUT } from '@/game/hud/hudState'
import { TEXT, WoodButton } from '@/game/hud/style'
import { connectWorld, type WorldStatus } from '@/realtime/world'

const TOAST_MS = 3000
const DOT_MS = 300
const CONNECTION_DEPTH = 50
type CoverStatus = WorldStatus | 'moving'

const CONNECTION_TEXT: Partial<Record<CoverStatus, string>> = {
  moving: '서바이벌 장으로 이동하는 중...',
  connecting: '월드에 접속하는 중...',
  reconnecting: '연결이 불안정합니다. 다시 연결하는 중...',
}

export class Overlay {
  private readonly toast: GameObjects.Text
  private readonly shade: GameObjects.Rectangle
  private readonly waiting: GameObjects.Text
  private readonly cover: GameObjects.Rectangle
  private readonly connection: GameObjects.Text
  private readonly retry: WoodButton
  private readonly logout: WoodButton
  private toastTimer?: Phaser.Time.TimerEvent

  constructor(private readonly scene: Scene) {
    const { width, height } = scene.scale
    this.shade = scene.add
      .rectangle(0, 0, width, height, 0x000000, 0.4)
      .setOrigin(0)
      .setDepth(40)
      .setInteractive()
      .setVisible(false)
    this.waiting = scene.add.text(width / 2, height / 2, '', TEXT).setOrigin(0.5).setDepth(41).setVisible(false)
    this.toast = scene.add
      .text(width / 2, height - 104, '', {
        ...TEXT,
        color: '#ff8a80',
        backgroundColor: '#2b2233',
        padding: { x: 14, y: 8 },
      })
      .setOrigin(0.5)
      .setDepth(CONNECTION_DEPTH + 2)
      .setVisible(false)
    this.cover = scene.add
      .rectangle(0, 0, width, height, 0x000000)
      .setOrigin(0)
      .setDepth(CONNECTION_DEPTH)
      .setInteractive()
      .setVisible(false)
    this.connection = scene.add
      .text(width / 2, height / 2, '', TEXT)
      .setOrigin(0.5)
      .setDepth(CONNECTION_DEPTH + 1)
      .setVisible(false)
    this.retry = new WoodButton(scene, width / 2, height / 2 + 56, '다시 연결', () => void connectWorld())
    this.retry.setDepth(CONNECTION_DEPTH + 1).setVisible(false)
    this.logout = new WoodButton(scene, width / 2, height / 2 + 108, '로그아웃', () => EventBus.emit(HUD_LOGOUT))
    this.logout.setDepth(CONNECTION_DEPTH + 1).setVisible(false)
  }

  get connectionBlocking() {
    return this.cover.visible
  }

  setConnection(status: CoverStatus, message: string) {
    const failed = status === 'rejected' || status === 'offline'
    const text = failed ? message : (CONNECTION_TEXT[status] ?? '')
    this.cover.setVisible(text !== '')
    this.connection.setText(text).setVisible(text !== '')
    this.retry.setVisible(failed)
    this.logout.setVisible(failed)
  }

  showToast(message: string, ms = TOAST_MS) {
    this.toastTimer?.remove()
    this.toast.setText(message).setVisible(true)
    this.toastTimer = this.scene.time.delayedCall(ms, () => this.toast.setVisible(false))
  }

  setSaving(saving: boolean) {
    this.shade.setVisible(saving)
    this.waiting.setVisible(saving)
  }

  tick(time: number) {
    if (!this.waiting.visible) return
    this.waiting.setText(`요청 중${'.'.repeat((Math.floor(time / DOT_MS) % 3) + 1)}`)
  }
}
