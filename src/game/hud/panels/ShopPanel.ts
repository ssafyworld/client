import type { Scene } from 'phaser'

import { HudPanel } from '@/game/hud/panels/HudPanel'
import { PLATE_TEXT } from '@/game/hud/style'

export class ShopPanel extends HudPanel {
  constructor(scene: Scene) {
    super(scene, '상점', 520, 300)
    this.add(scene.add.text(0, 24, '준비 중입니다.', PLATE_TEXT).setOrigin(0.5))
  }
}
