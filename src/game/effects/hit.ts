import type { Cameras, Scene } from 'phaser'

import { FONT_FAMILY } from '@/game/hud/style'
import type { Player } from '@/game/objects/Player'

const FLASH_MS = 90
const HIT_STOP_MS = 90
const SHAKE_MS = 130
const SHAKE_INTENSITY = 0.006
const GLIDE_MS = 150
const CHEST_OFFSET_Y = 16
const SPARK_COUNT = 10
const SPARK_COLORS = [0xffffff, 0xffe066]
const EFFECT_DEPTH = 100_000

type Point = { x: number; y: number }

type Hit = {
  target: Player
  attacker?: Player
  at: Point
  involved: boolean
}

export function playHit(
  scene: Scene,
  camera: Cameras.Scene2D.Camera,
  labelCamera: Cameras.Scene2D.Camera,
  { target, attacker, at, involved }: Hit,
) {
  target.flash(FLASH_MS, camera, labelCamera)
  if (camera.worldView.contains(at.x, at.y)) burst(scene, camera, at.x, at.y + CHEST_OFFSET_Y)
  if (!involved) return
  target.hitStop(HIT_STOP_MS)
  attacker?.hitStop(HIT_STOP_MS)
  camera.shake(SHAKE_MS, SHAKE_INTENSITY)
}

export function glideCameras(scene: Scene, cameras: Cameras.Scene2D.Camera[], dx: number, dy: number) {
  for (const camera of cameras) {
    const offset = camera.followOffset
    scene.tweens.killTweensOf(offset)
    camera.setFollowOffset(offset.x + dx, offset.y + dy)
    scene.tweens.add({ targets: offset, x: 0, y: 0, duration: GLIDE_MS, ease: 'Quad.Out' })
  }
}

function burst(scene: Scene, hiddenFrom: Cameras.Scene2D.Camera, x: number, y: number) {
  const wave = scene.add.circle(x, y, 12).setStrokeStyle(4, 0xffffff)
  scene.tweens.add({
    targets: wave,
    scale: 5,
    alpha: 0,
    duration: 260,
    ease: 'Cubic.Out',
    onComplete: () => wave.destroy(),
  })

  const sparks = Array.from({ length: SPARK_COUNT }, (_, index) => {
    const spark = scene.add.rectangle(x, y, 6, 6, SPARK_COLORS[index % SPARK_COLORS.length])
    const angle = ((index + Math.random()) / SPARK_COUNT) * Math.PI * 2
    const distance = 34 + Math.random() * 30
    scene.tweens.add({
      targets: spark,
      x: x + Math.cos(angle) * distance,
      y: y + Math.sin(angle) * distance,
      alpha: 0,
      scale: 0.4,
      duration: 320,
      ease: 'Quad.Out',
      onComplete: () => spark.destroy(),
    })
    return spark
  })

  const damage = scene.add
    .text(x, y - 36, '-1', {
      fontFamily: FONT_FAMILY,
      fontSize: '28px',
      color: '#ff5a5a',
      stroke: '#333333',
      strokeThickness: 5,
    })
    .setOrigin(0.5)
  scene.tweens.add({
    targets: damage,
    y: y - 76,
    alpha: 0,
    duration: 650,
    ease: 'Cubic.Out',
    onComplete: () => damage.destroy(),
  })

  const objects = [wave, ...sparks, damage]
  for (const object of objects) object.setDepth(EFFECT_DEPTH)
  hiddenFrom.ignore(objects)
}
