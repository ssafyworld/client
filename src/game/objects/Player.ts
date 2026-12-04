import { GameObjects, Physics, type Scene, Scenes, type Types } from 'phaser'

import { acquireAvatarTexture, releaseAvatarTexture } from '@/game/objects/bodyPalette'
import { BLAZE_BASE_COLORS, isAvatarColors } from '@/utils/avatarColors'
import { formatDuration } from '@/utils/duration'

export const AVATARS = ['blaze'] as const
export type AvatarKey = (typeof AVATARS)[number]
const SCALE = 1
const BODY_WIDTH = 44
const BODY_HEIGHT = 20
const BODY_OFFSET_X = 42
const BODY_OFFSET_Y = 100
const SPEED = 260
const HEAD_TOP = 16
const LABEL_GAP = 4
const LABEL_STYLE: Types.GameObjects.Text.TextStyle = {
  fontFamily: 'system-ui, sans-serif',
  fontSize: '16px',
  color: '#ffffff',
  backgroundColor: 'rgba(0, 0, 0, 0.6)',
  padding: { x: 6, y: 2 },
}

export const STUDY_ENDED = 'study-ended'
export const STUDY_STOP = 'study-stop'
export const PLAYER_NAME = 'player-name'
export const PLAYER_COLORS = 'player-colors'

export type MoveInput = { dx: number; dy: number }
export type Facing = 'left' | 'right'

type AsepriteJson = {
  frames: { filename: string; duration: number }[]
  meta: { frameTags: { name: string; from: number; to: number }[] }
}

function createAsepriteAnims(sprite: GameObjects.Sprite, jsonKey: string, textureKey: string) {
  const data = sprite.scene.cache.json.get(jsonKey) as AsepriteJson
  for (const tag of data.meta.frameTags) {
    if (sprite.anims.exists(tag.name)) sprite.anims.remove(tag.name)
    const frames = data.frames.slice(tag.from, tag.to + 1).map((f) => ({
      key: textureKey,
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
  studyStartedAt: number | null = null
  readonly studyLabel: GameObjects.Text
  readonly nameLabel: GameObjects.Text

  readonly avatar: AvatarKey
  private textureKey: string
  private currentColors: readonly string[] = BLAZE_BASE_COLORS

  constructor(scene: Scene, x: number, y: number, avatar: AvatarKey) {
    const textureKey = acquireAvatarTexture(scene, avatar)
    super(scene, x, y, textureKey, 'idle_0')
    this.avatar = avatar
    this.textureKey = textureKey
    scene.add.existing(this)
    scene.physics.add.existing(this)
    this.setScale(SCALE)
    this.body.setSize(BODY_WIDTH, BODY_HEIGHT, false)
    this.body.setOffset(BODY_OFFSET_X, BODY_OFFSET_Y)
    this.body.setCollideWorldBounds(true)
    createAsepriteAnims(this, avatar, textureKey)
    this.play('idle')
    this.studyLabel = scene.add.text(x, y, '', LABEL_STYLE).setOrigin(0.5, 1).setVisible(false)
    this.nameLabel = scene.add.text(x, y, '', LABEL_STYLE).setOrigin(0.5, 1).setVisible(false)
    scene.events.on(Scenes.Events.POST_UPDATE, this.onPostUpdate, this)
  }

  private onPostUpdate() {
    this.updateLabels()
  }

  setDisplayName(name: string) {
    this.nameLabel.setText(name).setVisible(name !== '')
    this.updateLabels()
  }

  get studying() {
    return this.studyStartedAt !== null
  }

  startStudy(now = Date.now()) {
    if (this.studying || this.moving) return false
    this.studyStartedAt = now
    this.studyLabel.setVisible(true)
    this.updateLabels(now)
    return true
  }

  stopStudy(now = Date.now()) {
    if (this.studyStartedAt === null) return 0
    const elapsed = Math.max(0, now - this.studyStartedAt)
    this.studyStartedAt = null
    this.studyLabel.setVisible(false)
    this.emit(STUDY_ENDED, elapsed)
    return elapsed
  }

  private updateLabels(now = Date.now()) {
    if (!this.nameLabel.visible && this.studyStartedAt === null) return
    const x = Math.round(this.x)
    let bottom = Math.round(this.y - this.displayHeight / 2 + HEAD_TOP * this.scaleY - LABEL_GAP)
    if (this.nameLabel.visible) {
      this.nameLabel.setPosition(x, bottom).setDepth(this.depth + 1)
      bottom -= this.nameLabel.height + LABEL_GAP
    }
    if (this.studyStartedAt !== null) {
      this.studyLabel
        .setText(formatDuration(now - this.studyStartedAt))
        .setPosition(x, bottom)
        .setDepth(this.depth + 1)
    }
  }

  get colors() {
    return this.currentColors
  }

  setColors(colors?: readonly string[]) {
    this.currentColors = isAvatarColors(colors) ? colors.map((c) => c.toLowerCase()) : BLAZE_BASE_COLORS
    const prevKey = this.textureKey
    const nextKey = acquireAvatarTexture(this.scene, this.avatar, colors)
    if (nextKey === prevKey) {
      releaseAvatarTexture(this.scene, nextKey)
      return
    }
    this.textureKey = nextKey
    this.setTexture(nextKey, 'idle_0')
    createAsepriteAnims(this, this.avatar, nextKey)
    this.play(this.moving ? 'walk' : 'idle')
    releaseAvatarTexture(this.scene, prevKey)
  }

  override destroy(fromScene?: boolean) {
    const scene = this.scene
    scene?.events.off(Scenes.Events.POST_UPDATE, this.onPostUpdate, this)
    this.studyLabel.destroy()
    this.nameLabel.destroy()
    super.destroy(fromScene)
    if (scene) releaseAvatarTexture(scene, this.textureKey)
  }

  move({ dx, dy }: MoveInput) {
    this.moving = dx !== 0 || dy !== 0
    if (this.moving) {
      this.stopStudy()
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
