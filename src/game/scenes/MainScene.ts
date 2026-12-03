import { Scene } from 'phaser'

import { EventBus } from '@/game/EventBus'

export class MainScene extends Scene {
  constructor() {
    super('MainScene')
  }

  create() {
    this.cameras.main.setBackgroundColor('#2d3a4f')
    this.add
      .text(this.scale.width / 2, this.scale.height / 2, 'SSAFY WORLD', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '48px',
        color: '#ffffff',
      })
      .setOrigin(0.5)

    EventBus.emit('scene-ready', this)
  }
}
