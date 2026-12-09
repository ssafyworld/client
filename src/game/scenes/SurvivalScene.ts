import { Input, Scene, type Tilemaps } from 'phaser'

import { DayNight } from '@/game/dayNight'
import { glideCameras, playHit } from '@/game/effects/hit'
import { EventBus } from '@/game/EventBus'
import type { SurvivalAction } from '@/game/hud/ActionBar'
import { hudInput } from '@/game/hud/hudState'
import { getKeymap, KEYMAP_CHANGED } from '@/game/input/keymap'
import { type Player, toExpression } from '@/game/objects/Player'
import type { RemotePlayers } from '@/game/objects/RemotePlayers'
import { hasRobbable } from '@/game/robbable'
import {
  bindMoveKeys,
  createStage,
  MotionSender,
  type MoveKeys,
  preloadStage,
  readMoveInput,
} from '@/game/scenes/stage'
import {
  type FighterSnapshot,
  getFighters,
  getSelfFighter,
  getSurvivalGameTime,
  getSurvivalInfo,
  getSurvivalSessionId,
  getSurvivalStatus,
  type HitMessage,
  sendAttack,
  sendSteal,
  sendSurvivalMove,
  SURVIVAL_CORRECTION,
  SURVIVAL_HEARTS,
  SURVIVAL_HIT,
  SURVIVAL_PLAYER_ADD,
  SURVIVAL_PLAYER_CHANGE,
  SURVIVAL_PLAYER_REMOVE,
  survivalNow,
} from '@/realtime/survival'

type ActionKeys = Record<'attack' | 'steal', Input.Keyboard.Key>

export class SurvivalScene extends Scene {
  private player?: Player
  private keys?: MoveKeys
  private actions?: ActionKeys
  private remotes?: RemotePlayers
  private dayNight?: DayNight
  private walls?: Tilemaps.TilemapLayer
  private motion = new MotionSender(sendSurvivalMove)
  private readonly attackSeqs = new Map<string, number>()
  private readonly pressed = { attack: false, steal: false }

  constructor() {
    super('SurvivalScene')
  }

  preload() {
    preloadStage(this)
  }

  create() {
    this.keys = undefined
    this.actions = undefined
    this.motion = new MotionSender(sendSurvivalMove)
    this.attackSeqs.clear()
    this.pressed.attack = false
    this.pressed.steal = false
    const { player, camera, labelCamera, remotes, walls } = createStage(this)
    this.walls = walls
    this.player = player
    this.remotes = remotes
    camera.ignore(player.addHeartsLabel())
    this.bindKeys()
    this.dayNight = new DayNight(this, camera, getSurvivalGameTime())

    const onAdd = (fighter: FighterSnapshot) => {
      if (fighter.sessionId !== getSurvivalSessionId()) {
        this.showRemote(fighter)
        return
      }
      player.body.reset(fighter.x, fighter.y)
      player.setDisplayName(fighter.nickname)
      player.setColors(fighter.colors)
      player.setExpression(toExpression(fighter.expression))
      player.setEquipment(fighter.equipment)
      player.setHearts(fighter.hearts, SURVIVAL_HEARTS)
      this.react(player, fighter)
    }
    const onChange = (fighter: FighterSnapshot) => {
      if (fighter.sessionId !== getSurvivalSessionId()) {
        this.showRemote(fighter)
        return
      }
      player.setHearts(fighter.hearts, SURVIVAL_HEARTS)
      this.react(player, fighter)
    }
    const onRemove = (sessionId: string) => {
      this.attackSeqs.delete(sessionId)
      remotes.remove(sessionId)
    }
    const onCorrection = ({ x, y }: { x: number; y: number }) => player.body.reset(x, y)
    const onKeymapChanged = () => this.bindKeys()
    const onHit = ({ attacker, target, x, y }: HitMessage) => {
      const selfId = getSurvivalSessionId()
      const find = (id: string) => (id === selfId ? player : remotes.get(id))
      const victim = find(target)
      if (!victim) return
      const at = { x: victim.x, y: victim.y }
      if (target === selfId) {
        player.body.reset(x, y)
        glideCameras(this, [camera, labelCamera], x - at.x, y - at.y)
      }
      const involved = target === selfId || attacker === selfId
      playHit(this, camera, labelCamera, { target: victim, attacker: find(attacker), at, involved })
    }
    const offEvents = () => {
      this.events.off('shutdown', offEvents)
      this.events.off('destroy', offEvents)
      EventBus.off(SURVIVAL_PLAYER_ADD, onAdd)
      EventBus.off(SURVIVAL_PLAYER_CHANGE, onChange)
      EventBus.off(SURVIVAL_PLAYER_REMOVE, onRemove)
      EventBus.off(SURVIVAL_CORRECTION, onCorrection)
      EventBus.off(SURVIVAL_HIT, onHit)
      EventBus.off(KEYMAP_CHANGED, onKeymapChanged)
      remotes.clear()
    }
    EventBus.on(SURVIVAL_PLAYER_ADD, onAdd)
    EventBus.on(SURVIVAL_PLAYER_CHANGE, onChange)
    EventBus.on(SURVIVAL_PLAYER_REMOVE, onRemove)
    EventBus.on(SURVIVAL_CORRECTION, onCorrection)
    EventBus.on(SURVIVAL_HIT, onHit)
    EventBus.on(KEYMAP_CHANGED, onKeymapChanged)
    this.events.once('shutdown', offEvents)
    this.events.once('destroy', offEvents)
    for (const fighter of getFighters()) onAdd(fighter)

    this.scene.launch('HudScene')
  }

  update(time: number, delta: number) {
    if (getSurvivalStatus() !== 'active') {
      this.scene.start('MainScene')
      return
    }
    this.remotes?.update(delta)
    this.dayNight?.setGameTime(getSurvivalGameTime())
    this.dayNight?.update(survivalNow())
    const { player, keys, actions } = this
    if (!player || !keys || !actions) return
    const { attack, steal } = this.pressed
    this.pressed.attack = false
    this.pressed.steal = false
    const frozen = hudInput.blocked || (getSelfFighter()?.stunnedUntil ?? 0) > 0
    player.move(frozen ? { dx: 0, dy: 0 } : readMoveInput(keys))
    this.motion.tick(time, player, attack)
    if (frozen || getSurvivalInfo()?.phase !== 'fighting') return
    if (attack) {
      sendAttack()
    } else if (steal) {
      sendSteal()
    }
  }

  press(action: SurvivalAction) {
    this.pressed[action] = true
  }

  get canSteal() {
    const self = getSelfFighter()
    if (!this.player || !this.walls || !self || self.stunnedUntil > 0 || self.stealTarget) return false
    if (getSurvivalInfo()?.phase !== 'fighting') return false
    return hasRobbable(this.walls, this.player, getSurvivalSessionId(), getFighters())
  }

  private showRemote(fighter: FighterSnapshot) {
    this.remotes?.upsert(fighter)
    const remote = this.remotes?.get(fighter.sessionId)
    if (remote) this.react(remote, fighter)
  }

  private react(player: Player, fighter: FighterSnapshot) {
    player.setFainted(fighter.stunnedUntil > 0)
    const previous = this.attackSeqs.get(fighter.sessionId)
    this.attackSeqs.set(fighter.sessionId, fighter.attackSeq)
    if (previous !== undefined && fighter.attackSeq > previous) player.attack()
  }

  private bindKeys() {
    const keyboard = this.input.keyboard
    if (!keyboard) return
    for (const key of Object.values(this.actions ?? {})) keyboard.removeKey(key, true, true)
    this.keys = bindMoveKeys(keyboard, this.keys)
    const keymap = getKeymap()
    this.actions = {
      attack: keyboard.addKey(keymap.attack),
      steal: keyboard.addKey(keymap.steal),
    }
    this.actions.attack.on('down', () => (this.pressed.attack = true))
    this.actions.steal.on('down', () => (this.pressed.steal = true))
  }
}
