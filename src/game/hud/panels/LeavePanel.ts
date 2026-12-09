import type { GameObjects, Scene } from 'phaser'

import { HudPanel } from '@/game/hud/panels/HudPanel'
import { PLATE_TEXT, WoodButton } from '@/game/hud/style'
import { getSurvivalInfo, quitSurvival } from '@/realtime/survival'

const WIDTH = 560
const HEIGHT = 280
const BUTTON_Y = 76
const BUTTON_X = 80
const BUTTON_WIDTH = 120

export function leavePenalty() {
  return getSurvivalInfo()?.phase === 'fighting'
    ? '5시간이 차감됩니다. 모자라면 빚이 됩니다.\n이번 판에는 다시 들어올 수 없습니다.'
    : '전투 전이라 차감은 없습니다.\n이번 판에는 다시 들어올 수 없습니다.'
}

export class LeavePanel extends HudPanel {
  private readonly message: GameObjects.Text

  constructor(scene: Scene) {
    super(scene, '서바이벌 나가기', WIDTH, HEIGHT)
    this.message = scene.add.text(0, -16, '', { ...PLATE_TEXT, align: 'center', lineSpacing: 10 }).setOrigin(0.5)
    const onLeave = () => {
      this.cancel()
      void quitSurvival()
    }
    const leave = new WoodButton(scene, -BUTTON_X, BUTTON_Y, '나가기', onLeave, BUTTON_WIDTH)
    const stay = new WoodButton(scene, BUTTON_X, BUTTON_Y, '취소', () => this.cancel(), BUTTON_WIDTH)
    this.add([this.message, leave, stay])
  }

  refresh() {
    this.message.setText(leavePenalty())
  }
}
