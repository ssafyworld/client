import { GameObjects, type Scene } from 'phaser'

import { TEXT } from '@/game/hud/style'

const TOAST_MS = 3000
const DOT_MS = 300

export class Overlay {
  private readonly toast: GameObjects.Text
  private readonly shade: GameObjects.Rectangle
  private readonly waiting: GameObjects.Text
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
      .setDepth(42)
      .setVisible(false)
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
