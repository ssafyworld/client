import { Animations, type Cameras, GameObjects, Math as PhaserMath, Physics, type Scene, Scenes, type Time, type Types } from 'phaser'

import { FONT_FAMILY } from '@/game/hud/style'
import { acquireAvatarTexture, releaseAvatarTexture } from '@/game/objects/bodyPalette'
import { ChatBubbles } from '@/game/objects/ChatBubbles'
import { CHICK_LAYERS, layerVariant } from '@/game/objects/chickLayers'
import { AVATAR_BASE_COLORS, isAvatarColors } from '@/utils/avatarColors'
import { formatDuration } from '@/utils/duration'
import { type Equipment, NO_EQUIPMENT } from '@/utils/equipment'

export const AVATARS = ['chick'] as const
export type AvatarKey = (typeof AVATARS)[number]
export const STUDY_KEY = 'chick_study'
export const EXPRESSIONS = ['default', 'frown', 'x', 'cry', 'smile', 'angry', 'blank'] as const
export type Expression = (typeof EXPRESSIONS)[number]

export function toExpression(value: string): Expression {
  return (EXPRESSIONS as readonly string[]).includes(value) ? (value as Expression) : 'default'
}
const SCALE = 2
const BODY_WIDTH = 20
const BODY_HEIGHT = 6
const BODY_OFFSET_X = 21.5
const BODY_OFFSET_Y = 51.5
const SPEED = 260
const ONE_SHOT_ANIMS: readonly string[] = ['attack', 'attack_walk', 'faint_fall']
const REMOTE_STUDY_TEXT = '공부 중'
const HEAD_TOP = 8
const HAT_TOP = 1
const LABEL_GAP = 4
const IMPACT_FRAME = 3
const FLASH_COLOR = 0xffffff
const LABEL_STYLE: Types.GameObjects.Text.TextStyle = {
  fontFamily: FONT_FAMILY,
  fontSize: '18px',
  color: '#ffffff',
  stroke: '#333333',
  strokeThickness: 4,
}
const HEARTS_STYLE: Types.GameObjects.Text.TextStyle = {
  ...LABEL_STYLE,
  fontSize: '12px',
  color: '#ff6b6b',
  strokeThickness: 3,
}

export const STUDY_START_REQUEST = 'study-start-request'
export const STUDY_STOP_REQUEST = 'study-stop-request'
export const STUDY_STARTED = 'study-started'
export const STUDY_START_FAILED = 'study-start-failed'
export const STUDY_STOPPED = 'study-stopped'
export const PLAYER_NAME = 'player-name'
export const PLAYER_COLORS = 'player-colors'
export const PLAYER_EXPRESSION = 'player-expression'
export const PLAYER_EQUIPMENT = 'player-equipment'

export type MoveInput = { dx: number; dy: number }
export type Facing = 'left' | 'right'

type AsepriteJson = {
  frames: { filename: string; duration: number }[]
  meta: { frameTags: { name: string; from: number; to: number }[] }
}

function applyDepth(target: { depth: number; setDepth(value: number): unknown }, depth: number) {
  if (target.depth !== depth) target.setDepth(depth)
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
    sprite.anims.create({ key: tag.name, frames, repeat: ONE_SHOT_ANIMS.includes(tag.name) ? 0 : -1 })
  }
}

export class Player extends GameObjects.Sprite {
  declare body: Physics.Arcade.Body
  facing: Facing = 'right'
  moving = false
  studyStartedAt: number | null = null
  private remoteStudying = false
  private attacking = false
  private fainted = false
  private flashTimer?: Time.TimerEvent
  private hitStopTimer?: Time.TimerEvent
  private heartsLabel?: GameObjects.Text
  private remoteStudyStartedAt: number | null = null
  readonly studyLabel: GameObjects.Text
  readonly nameLabel: GameObjects.Text
  readonly layers: GameObjects.Sprite[]
  readonly chatBubbles: ChatBubbles
  private currentExpression: Expression = 'default'
  private currentEquipment: Equipment = NO_EQUIPMENT

  readonly avatar: AvatarKey
  private textureKey: string
  private studyTextureKey: string
  private currentColors: readonly string[] = AVATAR_BASE_COLORS

  constructor(scene: Scene, x: number, y: number, avatar: AvatarKey) {
    const textureKey = acquireAvatarTexture(scene, avatar)
    super(scene, x, y, textureKey, 'idle_0')
    this.avatar = avatar
    this.textureKey = textureKey
    this.studyTextureKey = acquireAvatarTexture(scene, STUDY_KEY)
    scene.add.existing(this)
    scene.physics.add.existing(this)
    this.setScale(SCALE)
    this.body.setSize(BODY_WIDTH, BODY_HEIGHT, false)
    this.body.setOffset(BODY_OFFSET_X, BODY_OFFSET_Y)
    this.body.setCollideWorldBounds(true)
    createAsepriteAnims(this, avatar, textureKey)
    createAsepriteAnims(this, STUDY_KEY, this.studyTextureKey)
    this.play('idle')
    this.layers = CHICK_LAYERS.map(({ key }) => scene.add.sprite(x, y, key).setScale(SCALE))
    this.syncLayers()
    this.studyLabel = scene.add.text(x, y, '', LABEL_STYLE).setOrigin(0.5, 1).setVisible(false)
    this.nameLabel = scene.add.text(x, y, '', LABEL_STYLE).setOrigin(0.5, 1).setVisible(false)
    this.chatBubbles = new ChatBubbles(scene)
    scene.events.on(Scenes.Events.POST_UPDATE, this.onPostUpdate, this)
    this.on(Animations.Events.ANIMATION_COMPLETE, this.onAnimationComplete, this)
  }

  attack() {
    if (this.fainted) return
    this.attacking = true
    this.play(this.moving ? 'attack_walk' : 'attack')
  }

  flash(durationMs: number, dimmed: Cameras.Scene2D.Camera, bright: Cameras.Scene2D.Camera) {
    const sprites = [this, ...this.layers]
    for (const sprite of sprites) {
      sprite.setTintFill(FLASH_COLOR)
      sprite.cameraFilter = dimmed.id
    }
    this.flashTimer?.remove()
    this.flashTimer = this.scene.time.delayedCall(durationMs, () => {
      for (const sprite of sprites) {
        sprite.clearTint()
        sprite.cameraFilter = bright.id
      }
    })
  }

  hitStop(durationMs: number) {
    this.anims.pause(this.attacking ? this.anims.currentAnim?.frames[IMPACT_FRAME] : undefined)
    this.hitStopTimer?.remove()
    this.hitStopTimer = this.scene.time.delayedCall(durationMs, () => {
      this.hitStopTimer = undefined
      this.anims.resume()
    })
  }

  setFainted(fainted: boolean) {
    if (this.fainted === fainted) return
    this.fainted = fainted
    this.attacking = false
    if (fainted) this.play('faint_fall')
    else this.playCurrentAnimation()
  }

  private onAnimationComplete(animation: Animations.Animation) {
    if (animation.key === 'faint_fall') this.play('faint_loop')
    else if (this.attacking) this.playCurrentAnimation()
  }

  private feetY() {
    return this.y + (BODY_OFFSET_Y + BODY_HEIGHT - this.height / 2) * this.scaleY
  }

  private onPostUpdate() {
    applyDepth(this, this.feetY())
    this.syncLayers()
    this.updateLabels()
  }

  private syncLayers() {
    const studySheet = this.texture.key === this.studyTextureKey
    CHICK_LAYERS.forEach((layer, i) => {
      const sprite = this.layers[i]!
      const key = studySheet ? layer.studyKey : layer.key
      const variant = layerVariant(layer, this.currentEquipment, this.currentExpression)
      const frame = `${variant}_${this.frame.name}`
      const shown = key !== null && variant !== null && this.scene.textures.get(key).has(frame)
      if (shown) {
        if (sprite.texture.key === key) sprite.setFrame(frame)
        else sprite.setTexture(key, frame)
      }
      sprite
        .setPosition(this.x, this.y)
        .setFlipX(this.flipX)
        .setVisible(shown && this.visible)
      applyDepth(sprite, this.depth)
    })
  }

  get expression() {
    return this.currentExpression
  }

  setExpression(expression: Expression) {
    this.currentExpression = expression
    this.syncLayers()
  }

  get equipment() {
    return this.currentEquipment
  }

  setEquipment(equipment: Equipment = NO_EQUIPMENT) {
    this.currentEquipment = equipment
    this.syncLayers()
  }

  setDisplayName(name: string) {
    this.nameLabel.setText(name).setVisible(name !== '')
    this.updateLabels()
  }

  addHeartsLabel() {
    this.heartsLabel = this.scene.add.text(this.x, this.y, '', HEARTS_STYLE).setOrigin(0.5, 1)
    return this.heartsLabel
  }

  setHearts(hearts: number, max: number) {
    const filled = PhaserMath.Clamp(hearts, 0, max)
    this.heartsLabel?.setText('♥'.repeat(filled) + '♡'.repeat(max - filled))
    this.updateLabels()
  }

  say(text: string, now = Date.now()) {
    this.chatBubbles.push(text, now)
    this.updateLabels(now)
  }

  get studying() {
    return this.studyStartedAt !== null || this.remoteStudying
  }

  setRemoteStudying(studying: boolean, startedAt: number | null = null) {
    this.remoteStudyStartedAt = studying ? startedAt : null
    if (this.remoteStudying !== studying) {
      this.remoteStudying = studying
      this.studyLabel.setVisible(this.studying)
      this.playCurrentAnimation()
    }
    this.updateLabels()
  }

  setRemoteMotion(facing: Facing, moving: boolean) {
    this.facing = facing
    this.moving = moving
    this.playMotion()
    this.setFlipX(facing === 'left')
  }

  startStudy(now = Date.now()) {
    if (this.studying) return
    this.studyStartedAt = now
    this.studyLabel.setVisible(true)
    this.playCurrentAnimation()
    this.updateLabels(now)
  }

  stopStudy() {
    if (!this.studying) return
    this.studyStartedAt = null
    this.studyLabel.setVisible(false)
    this.playCurrentAnimation()
  }

  private playMotion() {
    if (this.hitStopTimer || this.studying || this.attacking || this.fainted) return
    this.play(this.moving ? 'walk' : 'idle', true)
  }

  private playCurrentAnimation() {
    this.attacking = false
    if (this.fainted) this.play('faint_loop', true)
    else if (this.studying) this.play('study')
    else this.play(this.moving ? 'walk' : 'idle')
  }

  private updateLabels(now = Date.now()) {
    if (!this.nameLabel.visible && !this.studying && this.chatBubbles.isEmpty) return
    const x = Math.round(this.x)
    const headTop = this.currentEquipment.hat === null ? HEAD_TOP : HAT_TOP
    let bottom = Math.round(this.y - this.displayHeight / 2 + headTop * this.scaleY - LABEL_GAP)
    if (this.nameLabel.visible) {
      this.nameLabel.setPosition(x, bottom)
      applyDepth(this.nameLabel, this.depth)
      bottom -= this.nameLabel.height + LABEL_GAP
    }
    if (this.heartsLabel) {
      this.heartsLabel.setPosition(x, bottom)
      applyDepth(this.heartsLabel, this.depth)
      bottom -= this.heartsLabel.height + LABEL_GAP
    }
    if (this.studying) {
      const startedAt = this.studyStartedAt ?? this.remoteStudyStartedAt
      const text = startedAt === null ? REMOTE_STUDY_TEXT : formatDuration(now - startedAt)
      this.studyLabel.setText(text).setPosition(x, bottom)
      applyDepth(this.studyLabel, this.depth)
      bottom -= this.studyLabel.height + LABEL_GAP
    }
    this.chatBubbles.tick(now)
    if (this.chatBubbles.isEmpty) return
    this.chatBubbles.setPosition(x, bottom)
    applyDepth(this.chatBubbles, this.depth)
  }

  get colors() {
    return this.currentColors
  }

  setColors(colors?: readonly string[]) {
    this.currentColors = isAvatarColors(colors) ? colors.map((c) => c.toLowerCase()) : AVATAR_BASE_COLORS
    const prevKey = this.textureKey
    const nextKey = acquireAvatarTexture(this.scene, this.avatar, colors)
    if (nextKey === prevKey) {
      releaseAvatarTexture(this.scene, nextKey)
      return
    }
    const prevStudyKey = this.studyTextureKey
    const nextStudyKey = acquireAvatarTexture(this.scene, STUDY_KEY, colors)
    this.textureKey = nextKey
    this.studyTextureKey = nextStudyKey
    createAsepriteAnims(this, this.avatar, nextKey)
    createAsepriteAnims(this, STUDY_KEY, this.studyTextureKey)
    this.playCurrentAnimation()
    releaseAvatarTexture(this.scene, prevKey)
    releaseAvatarTexture(this.scene, prevStudyKey)
  }

  override destroy(fromScene?: boolean) {
    const scene = this.scene
    scene?.events.off(Scenes.Events.POST_UPDATE, this.onPostUpdate, this)
    this.flashTimer?.remove()
    this.hitStopTimer?.remove()
    for (const layer of this.layers) layer.destroy()
    this.studyLabel.destroy()
    this.nameLabel.destroy()
    this.heartsLabel?.destroy()
    this.chatBubbles.destroy()
    super.destroy(fromScene)
    if (scene) {
      releaseAvatarTexture(scene, this.textureKey)
      releaseAvatarTexture(scene, this.studyTextureKey)
    }
  }

  move({ dx, dy }: MoveInput) {
    if (this.studying && (dx || dy)) {
      this.emit(STUDY_STOP_REQUEST)
      dx = 0
      dy = 0
    }
    this.moving = dx !== 0 || dy !== 0
    if (this.moving) {
      const scale = SPEED / Math.hypot(dx, dy)
      this.body.setVelocity(dx * scale, dy * scale)
      if (dx) this.facing = dx > 0 ? 'right' : 'left'
    } else {
      this.body.setVelocity(0, 0)
    }
    this.playMotion()
    this.setFlipX(this.facing === 'left')
  }
}
