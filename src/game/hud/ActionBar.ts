import { type GameObjects, Math as PhaserMath, type Scene } from 'phaser'

import { ART_SCALE, HUD_ATLAS, TEXT } from '@/game/hud/style'
import type { Tooltip } from '@/game/hud/Tooltip'
import { ACTIONS, getKeymap, keyName } from '@/game/input/keymap'

const SIZE = 48
const GAP = 8
const GROUP_GAP = 24
const COVER_SIZE = 40
const DISABLED_ALPHA = 0.4
const DEPTH = 5
const KEY_STYLE = { ...TEXT, fontSize: '12px', stroke: '#333333', strokeThickness: 4 }

const BUTTONS = [
  { action: 'attack', icon: 'icon_attack' },
  { action: 'steal', icon: 'icon_steal' },
] as const

export type SurvivalAction = (typeof BUTTONS)[number]['action']

type Button = {
  action: SurvivalAction
  parts: GameObjects.Image[]
  cover: GameObjects.Rectangle
  key: GameObjects.Text
}

export class ActionBar {
  private readonly buttons: Button[]

  constructor(scene: Scene, tooltip: Tooltip, right: number, onPress: (action: SurvivalAction) => void) {
    const left = right - GROUP_GAP - BUTTONS.length * SIZE - (BUTTONS.length - 1) * GAP
    const y = scene.scale.height - SIZE / 2 - 16
    this.buttons = BUTTONS.map(({ action, icon }, index) => {
      const x = left + index * (SIZE + GAP) + SIZE / 2
      const back = scene.add
        .image(x, y, HUD_ATLAS, 'button_normal')
        .setScale(ART_SCALE)
        .setDepth(DEPTH)
        .setInteractive({ useHandCursor: true })
      const image = scene.add.image(x, y, HUD_ATLAS, icon).setScale(ART_SCALE).setDepth(DEPTH)
      const cover = scene.add
        .rectangle(x, y + COVER_SIZE / 2, COVER_SIZE, COVER_SIZE, 0x000000, 0.6)
        .setOrigin(0.5, 1)
        .setDepth(DEPTH)
        .setVisible(false)
      const key = scene.add.text(x, y - SIZE / 2 - 2, '', KEY_STYLE).setOrigin(0.5, 1).setDepth(DEPTH)
      back.on('pointerover', () => {
        back.setFrame('button_hover')
        const label = ACTIONS.find(({ id }) => id === action)!.label
        tooltip.show(x, y - SIZE * 1.75, `${label} (${keyName(getKeymap()[action])})`)
      })
      back.on('pointerout', () => {
        back.setFrame('button_normal')
        tooltip.hide()
      })
      back.on('pointerdown', () => onPress(action))
      return { action, parts: [back, image], cover, key }
    })
  }

  update(enabled: Record<SurvivalAction, boolean>, cooldownRatio: number) {
    const keymap = getKeymap()
    for (const { action, parts, cover, key } of this.buttons) {
      for (const part of parts) part.setAlpha(enabled[action] ? 1 : DISABLED_ALPHA)
      key.setText(keyName(keymap[action])).setAlpha(enabled[action] ? 1 : DISABLED_ALPHA)
      const ratio = action === 'attack' ? PhaserMath.Clamp(cooldownRatio, 0, 1) : 0
      cover.setVisible(ratio > 0)
      cover.scaleY = ratio
    }
  }
}
