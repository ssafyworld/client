import { GameObjects, type Scene } from 'phaser'

import { hudState } from '@/game/hud/hudState'
import { ART_SCALE, bindClick, HUD_ATLAS } from '@/game/hud/style'
import type { Tooltip } from '@/game/hud/Tooltip'
import { ACTIONS, type ActionId, getKeymap, keyName } from '@/game/input/keymap'

const SIZE = 48
const GAP = 8
const MARGIN = 16

const BUTTONS = [
  { action: 'wardrobe', icon: 'icon_wardrobe' },
  { action: 'settings', icon: 'icon_settings' },
  { action: 'profile', icon: 'icon_profile' },
  { action: 'shop', icon: 'icon_shop' },
  { action: 'chat', icon: 'icon_chat' },
  { action: 'study', icon: 'icon_study_off' },
] as const satisfies readonly { action: ActionId; icon: string }[]

export class IconBar extends GameObjects.Container {
  private readonly studyIcon?: GameObjects.Image

  constructor(
    scene: Scene,
    tooltip: Tooltip,
    onPress: (action: ActionId) => void,
    allowed?: readonly ActionId[],
  ) {
    const buttons = allowed ? BUTTONS.filter(({ action }) => allowed.includes(action)) : BUTTONS
    const width = buttons.length * SIZE + (buttons.length - 1) * GAP
    super(scene, scene.scale.width - width - MARGIN, scene.scale.height - SIZE - MARGIN)
    scene.add.existing(this)

    const icons = buttons.map(({ action, icon }, index) => {
      const x = index * (SIZE + GAP) + SIZE / 2
      const button = scene.add
        .image(x, SIZE / 2, HUD_ATLAS, 'button_normal')
        .setScale(ART_SCALE)
        .setInteractive({ useHandCursor: true })
      const image = scene.add.image(x, SIZE / 2, HUD_ATLAS, icon).setScale(ART_SCALE)
      button.on('pointerover', () => {
        button.setFrame('button_hover')
        const label = ACTIONS.find(({ id }) => id === action)!.label
        tooltip.show(this.x + x, this.y - SIZE, `${label} (${keyName(getKeymap()[action])})`)
      })
      button.on('pointerout', () => {
        button.setFrame('button_normal')
        tooltip.hide()
      })
      bindClick(button, () => onPress(action))
      this.add([button, image])
      return image
    })
    this.studyIcon = icons[buttons.findIndex(({ action }) => action === 'study')]
    this.refresh()
  }

  refresh() {
    this.studyIcon?.setFrame(hudState.studying ? 'icon_study_on' : 'icon_study_off')
  }
}
