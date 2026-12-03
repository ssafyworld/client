import { GameObjects, Physics, type Scene } from 'phaser'

export const AVATARS = ['alg', 'statty'] as const
export type AvatarKey = (typeof AVATARS)[number]
const SCALE = 0.5
const BODY_WIDTH = 88
const BODY_HEIGHT = 40
const BODY_OFFSET_X = 40
const BODY_OFFSET_Y = 192
const SPEED = 260

export type MoveInput = { dx: number; dy: number }
export type Facing = 'left' | 'right'

type AsepriteJson = {
  frames: { filename: string; duration: number }[]
  meta: { frameTags: { name: string; from: number; to: number }[] }
}

function createAsepriteAnims(sprite: GameObjects.Sprite, key: string) {
  const data = sprite.scene.cache.json.get(key) as AsepriteJson
  for (const tag of data.meta.frameTags) {
    if (sprite.anims.exists(tag.name)) sprite.anims.remove(tag.name)
    const frames = data.frames.slice(tag.from, tag.to + 1).map((f) => ({
      key,
      frame: f.filename,
      duration: f.duration,
    }))
    sprite.anims.create({ key: tag.name, frames, repeat: -1 })
  }
}

export class Player extends GameObjects.Sprite {
  declare body: Physics.Arcade.Body
  facing: Facing = 'right'
  moving = false

  avatar: AvatarKey

  constructor(scene: Scene, x: number, y: number, avatar: AvatarKey) {
    super(scene, x, y, avatar, 'idle_0')
    this.avatar = avatar
    scene.add.existing(this)
    scene.physics.add.existing(this)
    this.setScale(SCALE)
    this.body.setSize(BODY_WIDTH, BODY_HEIGHT, false)
    this.body.setOffset(BODY_OFFSET_X, BODY_OFFSET_Y)
    this.body.setCollideWorldBounds(true)
    createAsepriteAnims(this, avatar)
    this.play('idle')
  }

  setAvatar(avatar: AvatarKey) {
    this.avatar = avatar
    this.setTexture(avatar, 'idle_0')
    createAsepriteAnims(this, avatar)
    this.play(this.moving ? 'walk' : 'idle')
  }

  move({ dx, dy }: MoveInput) {
    this.moving = dx !== 0 || dy !== 0
    if (this.moving) {
      const scale = SPEED / Math.hypot(dx, dy)
      this.body.setVelocity(dx * scale, dy * scale)
      if (dx) this.facing = dx > 0 ? 'right' : 'left'
    } else {
      this.body.setVelocity(0, 0)
    }
    this.play(this.moving ? 'walk' : 'idle', true)
    this.setFlipX(this.facing === 'left')
  }
}
