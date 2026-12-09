import { type Input, type Scene, type Tilemaps } from 'phaser'

import { getKeymap } from '@/game/input/keymap'
import { BUBBLE_KEY } from '@/game/objects/ChatBubbles'
import { CHICK_LAYERS } from '@/game/objects/chickLayers'
import { AVATARS, type MoveInput, Player, STUDY_KEY } from '@/game/objects/Player'
import { RemotePlayers } from '@/game/objects/RemotePlayers'
import type { MoveMessage } from '@/realtime/world'

export type MoveKeys = Record<'up' | 'down' | 'left' | 'right', Input.Keyboard.Key>

const CAMERA_ZOOM = 1
const MOVE_SEND_INTERVAL_MS = 1000 / 15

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

export function preloadStage(scene: Scene) {
  scene.load.setPath(`${import.meta.env.BASE_URL}assets`)
  scene.load.tilemapTiledJSON('test-map', 'maps/test.tmj')
  scene.load.image('test-tiles', 'tiles/test-tiles.png')
  scene.load.atlas(BUBBLE_KEY, 'ui/bubble.png', 'ui/bubble.json')
  const layerKeys = CHICK_LAYERS.flatMap((layer) => [layer.key, layer.studyKey]).filter((key) => key !== null)
  for (const key of [...AVATARS, STUDY_KEY, ...layerKeys]) {
    scene.load.aseprite(key, `characters/${key}.png`, `characters/${key}.json`)
  }
}

export function createStage(scene: Scene) {
  const map = scene.make.tilemap({ key: 'test-map' })
  const tiles = map.addTilesetImage('test-tiles', 'test-tiles')
  if (!tiles) throw new Error('test-tiles tileset not found')

  const floor = map.createLayer('floor', tiles)
  if (!floor) throw new Error('floor layer not found')
  const walls = map.createLayer('walls', tiles)
  if (!walls) throw new Error('walls layer not found')
  walls.setCollisionByProperty({ collides: true })

  scene.physics.world.setBounds(0, 0, map.widthInPixels, map.heightInPixels)

  const spawnObject = map.findObject('objects', (obj) => obj.name === 'spawn')
  const spawn =
    spawnObject?.x !== undefined && spawnObject.y !== undefined
      ? { x: spawnObject.x, y: spawnObject.y }
      : findWalkablePoint(map, floor, walls)
  const player = new Player(scene, spawn.x, spawn.y, 'chick')
  scene.physics.add.collider(player, walls)

  const camera = scene.cameras.main
  camera.setBackgroundColor('#323a50')
  camera.setBounds(0, 0, map.widthInPixels, map.heightInPixels)
  camera.setZoom(CAMERA_ZOOM)
  camera.startFollow(player, true)

  const labelCamera = scene.cameras.add(0, 0, scene.scale.width, scene.scale.height)
  labelCamera.setBounds(0, 0, map.widthInPixels, map.heightInPixels)
  labelCamera.setZoom(CAMERA_ZOOM)
  labelCamera.startFollow(player, true)

  camera.ignore([player.studyLabel, player.nameLabel, player.chatBubbles])
  labelCamera.ignore([floor, walls, player, ...player.layers])

  const remotes = new RemotePlayers(scene, (remote) => {
    camera.ignore([remote.studyLabel, remote.nameLabel, remote.chatBubbles])
    labelCamera.ignore([remote, ...remote.layers])
  })

  return { player, camera, labelCamera, remotes, walls }
}

export function bindMoveKeys(keyboard: Input.Keyboard.KeyboardPlugin, previous?: MoveKeys): MoveKeys {
  for (const key of Object.values(previous ?? {})) keyboard.removeKey(key, true, true)
  const keymap = getKeymap()
  return {
    up: keyboard.addKey(keymap.moveUp),
    down: keyboard.addKey(keymap.moveDown),
    left: keyboard.addKey(keymap.moveLeft),
    right: keyboard.addKey(keymap.moveRight),
  }
}

export function readMoveInput(keys: MoveKeys): MoveInput {
  return {
    dx: Number(keys.right.isDown) - Number(keys.left.isDown),
    dy: Number(keys.down.isDown) - Number(keys.up.isDown),
  }
}

export class MotionSender {
  private lastSentAt = 0
  private wasMoving = false

  constructor(private readonly send: (message: MoveMessage) => void) {}

  tick(time: number, player: Player, immediate = false) {
    if (player.moving) {
      if (!immediate && time - this.lastSentAt < MOVE_SEND_INTERVAL_MS) return
      this.lastSentAt = time
      this.wasMoving = true
    } else if (this.wasMoving) {
      this.wasMoving = false
    } else {
      return
    }
    this.send({ x: player.x, y: player.y, facing: player.facing, moving: player.moving })
  }
}
