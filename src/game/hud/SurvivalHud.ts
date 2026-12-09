import { type GameObjects, Math as PhaserMath, type Scene } from 'phaser'

import { ActionBar, type SurvivalAction } from '@/game/hud/ActionBar'
import { leavePenalty } from '@/game/hud/panels/LeavePanel'
import { TEXT } from '@/game/hud/style'
import type { Tooltip } from '@/game/hud/Tooltip'
import { TopTimer } from '@/game/hud/TopTimer'
import type { SurvivalScene } from '@/game/scenes/SurvivalScene'
import {
  getLastAttackAt,
  getSelfFighter,
  getSurvivalHeadcount,
  getSurvivalInfo,
  SURVIVAL_COOLDOWN_MS,
  SURVIVAL_STEAL_MS,
  survivalNow,
} from '@/realtime/survival'
import { formatDuration } from '@/utils/duration'

const DEPTH = 5
const BAR_WIDTH = 240
const BAR_HEIGHT = 16
const OUTLINE = { stroke: '#333333', strokeThickness: 4 }

export class SurvivalHud {
  private readonly timer: TopTimer
  private readonly actions: ActionBar
  private readonly arena: SurvivalScene
  private readonly stun: GameObjects.Text
  private readonly steal: GameObjects.Container
  private readonly fill: GameObjects.Rectangle

  constructor(scene: Scene, tooltip: Tooltip, actionsRight: number, onLeave: () => void) {
    const { width, height } = scene.scale
    this.arena = scene.scene.get('SurvivalScene') as SurvivalScene
    this.actions = new ActionBar(scene, tooltip, actionsRight, (action: SurvivalAction) => this.arena.press(action))
    const text = { ...TEXT, ...OUTLINE }
    this.timer = new TopTimer(scene, tooltip, {
      label: '나가기',
      hint: () => `서바이벌 장을 나갑니다.\n${leavePenalty()}`,
      onPress: onLeave,
    })
    this.stun = scene.add
      .text(width / 2, height / 2 - 140, '', {
        ...text,
        fontSize: '32px',
        color: '#ffd166',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH)
    const label = scene.add.text(0, -24, '시간 뺏는 중...', text).setOrigin(0.5)
    const back = scene.add.rectangle(0, 0, BAR_WIDTH, BAR_HEIGHT, 0x2b2233).setStrokeStyle(2, 0xffffff)
    this.fill = scene.add.rectangle(-BAR_WIDTH / 2, 0, BAR_WIDTH, BAR_HEIGHT, 0xffd166).setOrigin(0, 0.5)
    this.steal = scene.add
      .container(width / 2, height - 168, [label, back, this.fill])
      .setDepth(DEPTH)
      .setVisible(false)
  }

  tick() {
    const self = getSelfFighter()
    const info = getSurvivalInfo()
    const now = survivalNow()
    const headcount = getSurvivalHeadcount()
    if (info?.phase === 'waiting') {
      this.timer.show('전투 시작까지', `${Math.ceil(Math.max(0, info.fightStartsAt - now) / 1000)}초`, headcount)
    } else if (info?.phase === 'fighting') {
      this.timer.show('서바이벌 종료까지', formatDuration(info.matchEndsAt - now), headcount)
    } else {
      this.timer.hide()
    }

    const stunned = self ? self.stunnedUntil - now : 0
    this.actions.update(
      {
        attack: info?.phase === 'fighting' && stunned <= 0,
        steal: this.arena.canSteal,
      },
      (getLastAttackAt() + SURVIVAL_COOLDOWN_MS - now) / SURVIVAL_COOLDOWN_MS,
    )
    this.stun.setText(stunned > 0 ? `기절 ${Math.ceil(stunned / 1000)}초` : '')

    const stealing = Boolean(self?.stealTarget)
    this.steal.setVisible(stealing)
    if (self && stealing) {
      this.fill.scaleX = PhaserMath.Clamp(1 - (self.stealEndsAt - now) / SURVIVAL_STEAL_MS, 0, 1)
    }
  }
}
