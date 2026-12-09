import { AUTO, Game, Scale, type Types } from 'phaser'

import { HudScene } from '@/game/scenes/HudScene'
import { MainScene } from '@/game/scenes/MainScene'
import { SurvivalScene } from '@/game/scenes/SurvivalScene'

const config: Types.Core.GameConfig = {
  type: AUTO,
  width: 1280,
  height: 720,
  backgroundColor: '#1f2430',
  pixelArt: true,
  physics: {
    default: 'arcade',
    arcade: { debug: false },
  },
  scale: {
    mode: Scale.FIT,
    autoCenter: Scale.CENTER_BOTH,
  },
  scene: [MainScene, SurvivalScene, HudScene],
}

export function startGame(parent: string | HTMLElement) {
  return new Game({ ...config, parent })
}
