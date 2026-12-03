import { Display, type Scene, type Textures } from 'phaser'

type BodySwatch = { light: number; base: number; shade: number; leg: number }
type SwatchTone = keyof BodySwatch

const AVATAR_BODY_PALETTE: Record<string, BodySwatch> = {
  alg: { light: 0xffd4cc, base: 0xffb0a9, shade: 0xf08480, leg: 0xd66668 },
}

const TONE_SHIFT: Record<SwatchTone, { dh: number; sx: number; dl: number }> = {
  light: { dh: 4.53, sx: 1, dl: 0.0686 },
  base: { dh: 0, sx: 1, dl: 0 },
  shade: { dh: -2.74, sx: 0.789, dl: -0.1098 },
  leg: { dh: -5.96, sx: 0.577, dl: -0.2118 },
}

const TONES = Object.keys(TONE_SHIFT) as SwatchTone[]

const refCounts = new WeakMap<Textures.TextureManager, Map<string, number>>()

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

export function normalizeHex(input: string): string | undefined {
  const hex = input.trim().replace(/^#/, '').toLowerCase()
  return /^[0-9a-f]{6}$/.test(hex) ? hex : undefined
}

export function hasBodyPalette(avatar: string) {
  return avatar in AVATAR_BODY_PALETTE
}

function rgbToHsl(rgb: number) {
  const r = ((rgb >> 16) & 0xff) / 255
  const g = ((rgb >> 8) & 0xff) / 255
  const b = (rgb & 0xff) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) return { h: 0, s: 0, l }
  const s = d / (1 - Math.abs(2 * l - 1))
  let h: number
  if (max === r) h = ((g - b) / d) % 6
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return { h: (((h / 6) % 1) + 1) % 1, s, l }
}

function deriveBodySwatch(hex: string): BodySwatch {
  const base = rgbToHsl(parseInt(hex, 16))
  const out = {} as BodySwatch
  for (const tone of TONES) {
    const { dh, sx, dl } = TONE_SHIFT[tone]
    const h = (((base.h + dh / 360) % 1) + 1) % 1
    out[tone] = Display.Color.HSLToColor(h, clamp01(base.s * sx), clamp01(base.l + dl)).color
  }
  return out
}

function counts(textures: Textures.TextureManager) {
  let map = refCounts.get(textures)
  if (!map) {
    map = new Map()
    refCounts.set(textures, map)
  }
  return map
}

function buildTexture(scene: Scene, avatar: string, key: string, hex: string) {
  const textures = scene.textures
  const source = textures.get(avatar)
  const image = source.getSourceImage() as HTMLImageElement | HTMLCanvasElement
  const canvas = textures.createCanvas(key, image.width, image.height)
  if (!canvas) throw new Error(`failed to create texture ${key}`)

  const ctx = canvas.getContext()
  ctx.drawImage(image, 0, 0)
  const img = ctx.getImageData(0, 0, image.width, image.height)
  const px = img.data

  const from = AVATAR_BODY_PALETTE[avatar]!
  const to = deriveBodySwatch(hex)
  const swap = new Map<number, number>(TONES.map((t) => [from[t], to[t]]))

  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] === 0) continue
    const next = swap.get((px[i]! << 16) | (px[i + 1]! << 8) | px[i + 2]!)
    if (next === undefined) continue
    px[i] = (next >> 16) & 0xff
    px[i + 1] = (next >> 8) & 0xff
    px[i + 2] = next & 0xff
  }
  ctx.putImageData(img, 0, 0)
  canvas.refresh()

  for (const name of source.getFrameNames()) {
    const f = source.get(name)
    const copy = canvas.add(name, 0, f.cutX, f.cutY, f.cutWidth, f.cutHeight)
    if (copy && f.trimmed) copy.setTrim(f.realWidth, f.realHeight, f.x, f.y, f.width, f.height)
  }
}

export function acquireAvatarTexture(scene: Scene, avatar: string, color?: string): string {
  const hex = color && normalizeHex(color)
  if (!hex || !hasBodyPalette(avatar)) return avatar

  const key = `${avatar}#${hex}`
  const map = counts(scene.textures)
  if (!scene.textures.exists(key)) {
    buildTexture(scene, avatar, key, hex)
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
