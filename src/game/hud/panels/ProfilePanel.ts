import type { GameObjects, Scene } from 'phaser'

import { hudState } from '@/game/hud/hudState'
import { HudPanel } from '@/game/hud/panels/HudPanel'
import { PLATE_TEXT } from '@/game/hud/style'
import { formatDuration } from '@/utils/duration'

export class ProfilePanel extends HudPanel {
  private readonly stats: GameObjects.Text

  constructor(scene: Scene) {
    super(scene, '프로필', 520, 300)
    this.stats = scene.add.text(this.left + 48, this.top + 96, '', { ...PLATE_TEXT, lineSpacing: 20 })
    this.add(this.stats)
  }

  override refresh() {
    this.stats.setText([
      `닉네임  ${hudState.nickname}`,
      `총 공부 시간  ${formatDuration(hudState.totalMs)}`,
      `남은 공부 시간  ${hudState.balanceMs < 0 ? '-' : ''}${formatDuration(Math.abs(hudState.balanceMs))}`,
    ])
  }
}
