import { Input, Scene, Tilemaps, type Types } from 'phaser'

import { EventBus } from '@/game/EventBus'
import {
  AVATARS,
  type Expression,
  EYES_KEY,
  Player,
  PLAYER_COLORS,
  PLAYER_NAME,
  STUDY_EYES_KEY,
  STUDY_KEY,
  STUDY_START_FAILED,
  STUDY_START_REQUEST,
  STUDY_STARTED,
  STUDY_STOP_REQUEST,
  STUDY_STOPPED,
} from '@/game/objects/Player'
import { COSTUME_SAVE, COSTUME_SAVE_SETTLED, CostumePanel } from '@/game/ui/CostumePanel'
import { EXPRESSION_SELECT, ExpressionPanel } from '@/game/ui/ExpressionPanel'

type WasdKeys = Record<'W' | 'A' | 'S' | 'D', Input.Keyboard.Key>
type MoveKeys = Types.Input.Keyboard.CursorKeys & WasdKeys

const CAMERA_ZOOM = 1

function findWalkablePoint(
  map: Tilemaps.Tilemap,
  floor: Tilemaps.TilemapLayer,
  walls: Tilemaps.TilemapLayer,
) {
  const centerX = map.width / 2
  const centerY = map.height / 2
  let best: { x: number; y: number; dist: number } | undefined
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (!floor.getTileAt(x, y) || walls.getTileAt(x, y)?.collides) continue
      const dist = (x + 0.5 - centerX) ** 2 + (y + 0.5 - centerY) ** 2
      if (!best || dist < best.dist) best = { x, y, dist }
    }
  }
  if (!best) throw new Error('no walkable tile for spawn')
  return {
    x: (best.x + 0.5) * map.tileWidth,
    y: (best.y + 0.5) * map.tileHeight,
  }
}

export class MainScene extends Scene {
  private player?: Player
  private keys?: MoveKeys
  private costume?: CostumePanel
  private expressions?: ExpressionPanel
  private savingCostume = false
  private studyRequest: 'start' | 'stop' | null = null

  constructor() {
    super('MainScene')
  }

  preload() {
    this.load.setPath(`${import.meta.env.BASE_URL}assets`)
    this.load.tilemapTiledJSON('test-map', 'maps/test.tmj')
    this.load.image('test-tiles', 'tiles/test-tiles.png')
    this.load.image('window', 'ui/window.png')
    for (const avatar of AVATARS) {
      this.load.aseprite(avatar, `characters/${avatar}.png`, `characters/${avatar}.json`)
    }
    for (const key of [EYES_KEY, STUDY_KEY, STUDY_EYES_KEY]) {
      this.load.aseprite(key, `characters/${key}.png`, `characters/${key}.json`)
    }
  }

  create() {
    const map = this.make.tilemap({ key: 'test-map' })
    const tiles = map.addTilesetImage('test-tiles', 'test-tiles')
    if (!tiles) throw new Error('test-tiles tileset not found')

    const floor = map.createLayer('floor', tiles)
    if (!floor) throw new Error('floor layer not found')
    const walls = map.createLayer('walls', tiles)
    if (!walls) throw new Error('walls layer not found')
    walls.setCollisionByProperty({ collides: true })

    this.physics.world.setBounds(0, 0, map.widthInPixels, map.heightInPixels)

    const spawnObject = map.findObject('objects', (obj) => obj.name === 'spawn')
    const spawn =
      spawnObject?.x !== undefined && spawnObject.y !== undefined
        ? { x: spawnObject.x, y: spawnObject.y }
        : findWalkablePoint(map, floor, walls)
    this.player = new Player(this, spawn.x, spawn.y, 'chick')
    this.physics.add.collider(this.player, walls)
    this.player.on(STUDY_STOP_REQUEST, () => this.requestStudy('stop'))

    const camera = this.cameras.main
    camera.setBackgroundColor('#323a50')
    camera.setBounds(0, 0, map.widthInPixels, map.heightInPixels)
    camera.setZoom(CAMERA_ZOOM)
    camera.startFollow(this.player, true)

    const keyboard = this.input.keyboard
    if (keyboard) {
      this.keys = {
        ...keyboard.createCursorKeys(),
        ...(keyboard.addKeys('W,A,S,D') as WasdKeys),
      }
      keyboard.on('keydown-F', (event: KeyboardEvent) => {
        const player = this.player
        if (!player || event.repeat || this.savingCostume || this.panelOpen) return
        if (player.studying) this.requestStudy('stop')
        else if (!player.moving) this.requestStudy('start')
      })
      keyboard.on('keydown-C', (event: KeyboardEvent) => {
        const player = this.player
        const costume = this.costume
        if (!player || !costume || event.repeat || this.savingCostume || this.expressions?.isOpen) return
        if (costume.isOpen) costume.close()
        else costume.open(player.colors)
      })
      keyboard.on('keydown-E', (event: KeyboardEvent) => {
        const player = this.player
        const expressions = this.expressions
        if (!player || !expressions || event.repeat || this.savingCostume || this.costume?.isOpen) return
        if (expressions.isOpen) expressions.close()
        else expressions.open(player.expression)
      })
      keyboard.on('keydown-ESC', () => {
        this.costume?.close()
        this.expressions?.close()
      })
    }

    const title = this.add
      .text(this.scale.width / 2, 24, 'SSAFY WORLD', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '32px',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)

    const costume = new CostumePanel(this, this.scale.width / 2, this.scale.height / 2, 'chick')
    costume.on(COSTUME_SAVE, (colors: string[]) => {
      this.savingCostume = true
      EventBus.emit(COSTUME_SAVE, colors)
    })
    this.costume = costume

    const expressions = new ExpressionPanel(this, this.scale.width / 2, this.scale.height / 2, 'chick')
    expressions.on(EXPRESSION_SELECT, (expression: Expression) => {
      this.player?.setExpression(expression)
      expressions.close()
    })
    this.expressions = expressions

    camera.ignore([title, costume, expressions])
    this.cameras
      .add(0, 0, this.scale.width, this.scale.height)
      .ignore([floor, walls, this.player, this.player.eyes, this.player.studyLabel, this.player.nameLabel])

    const onPlayerColors = (colors?: readonly string[]) => this.player?.setColors(colors)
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
    const onCostumeSaveSettled = () => {
      this.savingCostume = false
    }
    const offEvents = () => {
      EventBus.off(COSTUME_SAVE_SETTLED, onCostumeSaveSettled)
      EventBus.off(PLAYER_COLORS, onPlayerColors)
      EventBus.off(STUDY_STARTED, onStudyStarted)
      EventBus.off(STUDY_START_FAILED, onStudyStartFailed)
      EventBus.off(STUDY_STOPPED, onStudyStopped)
      EventBus.off(PLAYER_NAME, onPlayerName)
    }
    EventBus.on(PLAYER_COLORS, onPlayerColors)
    EventBus.on(STUDY_STARTED, onStudyStarted)
    EventBus.on(STUDY_START_FAILED, onStudyStartFailed)
    EventBus.on(STUDY_STOPPED, onStudyStopped)
    EventBus.on(PLAYER_NAME, onPlayerName)
    EventBus.on(COSTUME_SAVE_SETTLED, onCostumeSaveSettled)
    this.events.once('shutdown', offEvents)
    this.events.once('destroy', offEvents)

    EventBus.emit('scene-ready', this)
  }

  private get panelOpen() {
    return Boolean(this.costume?.isOpen || this.expressions?.isOpen)
  }

  private requestStudy(kind: 'start' | 'stop') {
    if (this.studyRequest) return
    this.studyRequest = kind
    EventBus.emit(kind === 'start' ? STUDY_START_REQUEST : STUDY_STOP_REQUEST)
  }

  update() {
    if (!this.player || !this.keys) return
    if (this.savingCostume || this.panelOpen || this.studyRequest === 'start') {
      this.player.move({ dx: 0, dy: 0 })
      return
    }
    const k = this.keys
    const dx = Number(k.right.isDown || k.D.isDown) - Number(k.left.isDown || k.A.isDown)
    const dy = Number(k.down.isDown || k.S.isDown) - Number(k.up.isDown || k.W.isDown)
    this.player.move({ dx, dy })
  }
}
