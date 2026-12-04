import { Input, Scene, Tilemaps, type Types } from 'phaser'

import { EventBus } from '@/game/EventBus'
import { normalizeHex } from '@/game/objects/bodyPalette'
import { AVATARS, type AvatarKey, Player, PLAYER_NAME, STUDY_ENDED, STUDY_STOP } from '@/game/objects/Player'

type WasdKeys = Record<'W' | 'A' | 'S' | 'D', Input.Keyboard.Key>
type MoveKeys = Types.Input.Keyboard.CursorKeys & WasdKeys

const CAMERA_ZOOM = 1

function initialAvatar(): AvatarKey {
  const param = new URLSearchParams(window.location.search).get('avatar')
  return AVATARS.find((a) => a === param) ?? 'blaze'
}

function initialBodyColor() {
  const param = new URLSearchParams(window.location.search).get('color')
  return param ? normalizeHex(param) : undefined
}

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

  constructor() {
    super('MainScene')
  }

  preload() {
    this.load.setPath(`${import.meta.env.BASE_URL}assets`)
    this.load.tilemapTiledJSON('test-map', 'maps/test.tmj')
    this.load.image('test-tiles', 'tiles/test-tiles.png')
    for (const avatar of AVATARS) {
      this.load.aseprite(avatar, `characters/${avatar}.png`, `characters/${avatar}.json`)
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
    this.player = new Player(this, spawn.x, spawn.y, initialAvatar(), initialBodyColor())
    this.physics.add.collider(this.player, walls)
    this.player.on(STUDY_ENDED, (elapsedMs: number) => EventBus.emit(STUDY_ENDED, elapsedMs))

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
      keyboard.on('keydown-C', () => {
        const player = this.player
        if (!player) return
        const next = AVATARS[(AVATARS.indexOf(player.avatar) + 1) % AVATARS.length]
        if (next) player.setAvatar(next)
      })
      keyboard.on('keydown-F', (event: KeyboardEvent) => {
        const player = this.player
        if (!player || event.repeat) return
        if (player.studying) player.stopStudy()
        else player.startStudy()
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

    camera.ignore(title)
    this.cameras
      .add(0, 0, this.scale.width, this.scale.height)
      .ignore([floor, walls, this.player, this.player.studyLabel, this.player.nameLabel])

    const onAvatarColor = (color: string) => {
      const hex = normalizeHex(color)
      if (hex) this.player?.setBodyColor(hex)
    }
    const onStudyStop = () => this.player?.stopStudy()
    const onPlayerName = (name: string) => this.player?.setDisplayName(name)
    const offEvents = () => {
      EventBus.off('avatar-color', onAvatarColor)
      EventBus.off(STUDY_STOP, onStudyStop)
      EventBus.off(PLAYER_NAME, onPlayerName)
    }
    EventBus.on('avatar-color', onAvatarColor)
    EventBus.on(STUDY_STOP, onStudyStop)
    EventBus.on(PLAYER_NAME, onPlayerName)
    this.events.once('shutdown', offEvents)
    this.events.once('destroy', offEvents)

    EventBus.emit('scene-ready', this)
  }

  update() {
    if (!this.player || !this.keys) return
    const k = this.keys
    const dx = Number(k.right.isDown || k.D.isDown) - Number(k.left.isDown || k.A.isDown)
    const dy = Number(k.down.isDown || k.S.isDown) - Number(k.up.isDown || k.W.isDown)
    this.player.move({ dx, dy })
  }
}
