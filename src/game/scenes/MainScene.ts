import { Scene } from 'phaser'

import { DayNight } from '@/game/dayNight'
import { EventBus } from '@/game/EventBus'
import { HUD_STUDY_TOGGLE, hudInput } from '@/game/hud/hudState'
import { KEYMAP_CHANGED } from '@/game/input/keymap'
import {
  Player,
  PLAYER_COLORS,
  PLAYER_EQUIPMENT,
  PLAYER_EXPRESSION,
  PLAYER_NAME,
  STUDY_START_FAILED,
  STUDY_START_REQUEST,
  STUDY_STARTED,
  STUDY_STOP_REQUEST,
  STUDY_STOPPED,
  toExpression,
} from '@/game/objects/Player'
import type { RemotePlayers } from '@/game/objects/RemotePlayers'
import {
  bindMoveKeys,
  createStage,
  MotionSender,
  type MoveKeys,
  preloadStage,
  readMoveInput,
} from '@/game/scenes/stage'
import { getSurvivalStatus } from '@/realtime/survival'
import {
  CHAT_FOCUS,
  type GameTime,
  getGameTime,
  getPlayers,
  getSelfSessionId,
  type ChatMessage,
  type PlayerSnapshot,
  sendMove,
  serverNow,
  WORLD_CHAT,
  WORLD_CORRECTION,
  WORLD_GAME_TIME,
  WORLD_PLAYER_ADD,
  WORLD_PLAYER_CHANGE,
  WORLD_PLAYER_REMOVE,
} from '@/realtime/world'
import type { Equipment } from '@/utils/equipment'

export class MainScene extends Scene {
  private player?: Player
  private keys?: MoveKeys
  private studyRequest: 'start' | 'stop' | null = null
  private remotes?: RemotePlayers
  private dayNight?: DayNight
  private motion = new MotionSender(sendMove)

  constructor() {
    super('MainScene')
  }

  preload() {
    preloadStage(this)
  }

  create() {
    this.studyRequest = null
    this.keys = undefined
    this.motion = new MotionSender(sendMove)
    const { player, camera, remotes } = createStage(this)
    this.player = player
    this.remotes = remotes
    player.on(STUDY_STOP_REQUEST, () => this.requestStudy('stop'))
    this.bindKeys()
    this.dayNight = new DayNight(this, camera, getGameTime())
    const onWorldAdd = (snapshot: PlayerSnapshot) => {
      if (snapshot.sessionId === getSelfSessionId()) {
        this.player?.body.reset(snapshot.x, snapshot.y)
      } else remotes.upsert(snapshot)
    }
    const onWorldChange = (snapshot: PlayerSnapshot) => {
      if (snapshot.sessionId !== getSelfSessionId()) remotes.upsert(snapshot)
    }
    const onWorldRemove = (sessionId: string) => remotes.remove(sessionId)
    const onWorldCorrection = ({ x, y }: { x: number; y: number }) => {
      this.player?.body.reset(x, y)
    }
    EventBus.on(WORLD_PLAYER_ADD, onWorldAdd)
    EventBus.on(WORLD_PLAYER_CHANGE, onWorldChange)
    EventBus.on(WORLD_PLAYER_REMOVE, onWorldRemove)
    EventBus.on(WORLD_CORRECTION, onWorldCorrection)
    const onChatFocus = () => this.input.keyboard?.resetKeys()
    EventBus.on(CHAT_FOCUS, onChatFocus)
    const onWorldChat = ({ sessionId, text }: ChatMessage) => {
      const speaker = sessionId === getSelfSessionId() ? this.player : remotes.get(sessionId)
      speaker?.say(text)
    }
    EventBus.on(WORLD_CHAT, onWorldChat)
    const onWorldGameTime = (next: GameTime | null) => this.dayNight?.setGameTime(next)
    EventBus.on(WORLD_GAME_TIME, onWorldGameTime)
    for (const snapshot of getPlayers()) onWorldAdd(snapshot)

    const onPlayerColors = (colors?: readonly string[]) => this.player?.setColors(colors)
    const onPlayerExpression = (expression?: string) => this.player?.setExpression(toExpression(expression ?? ''))
    const onPlayerEquipment = (equipment?: Equipment) => this.player?.setEquipment(equipment)
    const onStudyStarted = () => {
      this.studyRequest = null
      this.player?.startStudy()
    }
    const onStudyStartFailed = () => {
      this.studyRequest = null
    }
    const onStudyStopped = () => {
      this.studyRequest = null
      this.player?.stopStudy()
    }
    const onPlayerName = (name: string) => this.player?.setDisplayName(name)
    const onStudyToggle = () => {
      const player = this.player
      if (!player) return
      if (player.studying) this.requestStudy('stop')
      else if (!player.moving) this.requestStudy('start')
    }
    const onKeymapChanged = () => this.bindKeys()
    const offEvents = () => {
      this.events.off('shutdown', offEvents)
      this.events.off('destroy', offEvents)
      EventBus.off(WORLD_PLAYER_ADD, onWorldAdd)
      EventBus.off(WORLD_PLAYER_CHANGE, onWorldChange)
      EventBus.off(WORLD_PLAYER_REMOVE, onWorldRemove)
      EventBus.off(WORLD_CORRECTION, onWorldCorrection)
      EventBus.off(CHAT_FOCUS, onChatFocus)
      EventBus.off(WORLD_CHAT, onWorldChat)
      EventBus.off(WORLD_GAME_TIME, onWorldGameTime)
      remotes.clear()
      EventBus.off(HUD_STUDY_TOGGLE, onStudyToggle)
      EventBus.off(KEYMAP_CHANGED, onKeymapChanged)
      EventBus.off(PLAYER_COLORS, onPlayerColors)
      EventBus.off(PLAYER_EXPRESSION, onPlayerExpression)
      EventBus.off(PLAYER_EQUIPMENT, onPlayerEquipment)
      EventBus.off(STUDY_STARTED, onStudyStarted)
      EventBus.off(STUDY_START_FAILED, onStudyStartFailed)
      EventBus.off(STUDY_STOPPED, onStudyStopped)
      EventBus.off(PLAYER_NAME, onPlayerName)
    }
    EventBus.on(PLAYER_COLORS, onPlayerColors)
    EventBus.on(PLAYER_EXPRESSION, onPlayerExpression)
    EventBus.on(PLAYER_EQUIPMENT, onPlayerEquipment)
    EventBus.on(STUDY_STARTED, onStudyStarted)
    EventBus.on(STUDY_START_FAILED, onStudyStartFailed)
    EventBus.on(STUDY_STOPPED, onStudyStopped)
    EventBus.on(PLAYER_NAME, onPlayerName)
    EventBus.on(HUD_STUDY_TOGGLE, onStudyToggle)
    EventBus.on(KEYMAP_CHANGED, onKeymapChanged)
    this.events.once('shutdown', offEvents)
    this.events.once('destroy', offEvents)

    this.scene.launch('HudScene')
    EventBus.emit('scene-ready', this)
  }

  get appearance() {
    return (
      this.player && {
        colors: this.player.colors,
        expression: this.player.expression,
        equipment: this.player.equipment,
      }
    )
  }

  private bindKeys() {
    const keyboard = this.input.keyboard
    if (keyboard) this.keys = bindMoveKeys(keyboard, this.keys)
  }

  private requestStudy(kind: 'start' | 'stop') {
    if (this.studyRequest) return
    this.studyRequest = kind
    EventBus.emit(kind === 'start' ? STUDY_START_REQUEST : STUDY_STOP_REQUEST)
  }

  update(time: number, delta: number) {
    if (getSurvivalStatus() === 'active') {
      this.scene.start('SurvivalScene')
      return
    }
    this.remotes?.update(delta)
    this.dayNight?.update(serverNow())
    if (!this.player || !this.keys) return
    const blocked = hudInput.blocked || this.studyRequest === 'start'
    this.player.move(blocked ? { dx: 0, dy: 0 } : readMoveInput(this.keys))
    this.motion.tick(time, this.player)
  }
}
