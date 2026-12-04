import type { Scene, Textures } from 'phaser'

import { isAvatarColors, recolorPixels } from '@/utils/avatarColors'

const refCounts = new WeakMap<Textures.TextureManager, Map<string, number>>()

function counts(textures: Textures.TextureManager) {
  let map = refCounts.get(textures)
  if (!map) {
    map = new Map()
    refCounts.set(textures, map)
  }
  return map
}

function buildTexture(scene: Scene, avatar: string, key: string, colors: readonly string[]) {
  const textures = scene.textures
  const source = textures.get(avatar)
  const image = source.getSourceImage() as HTMLImageElement | HTMLCanvasElement
  const canvas = textures.createCanvas(key, image.width, image.height)
  if (!canvas) throw new Error(`failed to create texture ${key}`)

  const ctx = canvas.getContext()
  ctx.drawImage(image, 0, 0)
  const img = ctx.getImageData(0, 0, image.width, image.height)
  recolorPixels(img.data, colors)
  ctx.putImageData(img, 0, 0)
  canvas.refresh()

  for (const name of source.getFrameNames()) {
    const f = source.get(name)
    const copy = canvas.add(name, 0, f.cutX, f.cutY, f.cutWidth, f.cutHeight)
    if (copy && f.trimmed) copy.setTrim(f.realWidth, f.realHeight, f.x, f.y, f.width, f.height)
  }
}

export function acquireAvatarTexture(scene: Scene, avatar: string, colors?: readonly string[]): string {
  if (!isAvatarColors(colors)) return avatar

  const normalized = colors.map((c) => c.toLowerCase())
  const key = `${avatar}#${normalized.join('')}`
  const map = counts(scene.textures)
  if (!scene.textures.exists(key)) {
    buildTexture(scene, avatar, key, normalized)
    map.set(key, 0)
  }
  map.set(key, (map.get(key) ?? 0) + 1)
  return key
}

export function releaseAvatarTexture(scene: Scene, key: string) {
  const map = counts(scene.textures)
  const n = map.get(key)
  if (n === undefined) return
  if (n > 1) {
    map.set(key, n - 1)
    return
  }
  map.delete(key)
  scene.textures.remove(key)
}
