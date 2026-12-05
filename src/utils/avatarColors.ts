export const AVATAR_BASE_COLORS = ['#fff9d8', '#fcde60', '#ccaa52', '#aa8946'] as const

const HEX = /^#[0-9a-f]{6}$/

export function isAvatarColors(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length === AVATAR_BASE_COLORS.length &&
    value.every((c) => typeof c === 'string' && HEX.test(c.toLowerCase()))
  )
}

const toRgb = (hex: string) => parseInt(hex.slice(1), 16)

export function recolorPixels(px: Uint8ClampedArray, colors: readonly string[]) {
  const swap = new Map(AVATAR_BASE_COLORS.map((from, i) => [toRgb(from), toRgb(colors[i]!)]))
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] === 0) continue
    const next = swap.get((px[i]! << 16) | (px[i + 1]! << 8) | px[i + 2]!)
    if (next === undefined) continue
    px[i] = (next >> 16) & 0xff
    px[i + 1] = (next >> 8) & 0xff
    px[i + 2] = next & 0xff
  }
}

export type Hsv = { h: number; s: number; v: number }

const BASE_INDEX = 1
const SEARCH_STEPS = 24

const wrap = (x: number) => ((x % 1) + 1) % 1

export function hexToHsv(hex: string): Hsv {
  const rgb = toRgb(hex)
  const r = ((rgb >> 16) & 0xff) / 255
  const g = ((rgb >> 8) & 0xff) / 255
  const b = (rgb & 0xff) / 255
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  let h = 0
  if (d > 0) {
    if (max === r) h = (g - b) / d
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
  }
  return { h: wrap(h / 6), s: max === 0 ? 0 : d / max, v: max }
}

export function hsvToHex({ h, s, v }: Hsv) {
  const channel = (n: number) => {
    const k = (n + h * 6) % 6
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255)
  }
  return `#${[channel(5), channel(3), channel(1)].map((c) => c.toString(16).padStart(2, '0')).join('')}`
}

function luminance(hex: string) {
  const rgb = toRgb(hex)
  const linear = (c: number) => {
    const x = c / 255
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
  }
  return (
    0.2126 * linear((rgb >> 16) & 0xff) + 0.7152 * linear((rgb >> 8) & 0xff) + 0.0722 * linear(rgb & 0xff)
  )
}

const BASE_HSV = AVATAR_BASE_COLORS.map(hexToHsv)
const BASE_LUMINANCE = AVATAR_BASE_COLORS.map(luminance)

export function avatarBaseColor(colors: readonly string[]) {
  return colors[BASE_INDEX]!.toLowerCase()
}

function search(passes: (x: number) => boolean) {
  let lo = 0
  let hi = 1
  for (let step = 0; step < SEARCH_STEPS; step++) {
    const mid = (lo + hi) / 2
    if (passes(mid)) hi = mid
    else lo = mid
  }
  return hi
}

export function deriveAvatarColors(base: string) {
  const anchor = hexToHsv(base)
  const ref = BASE_HSV[BASE_INDEX]!
  const anchorLuminance = luminance(base)
  return BASE_HSV.map((hsv, i) => {
    if (i === BASE_INDEX) return base.toLowerCase()
    const h = wrap(anchor.h + hsv.h - ref.h)
    const s = Math.min(1, (anchor.s * hsv.s) / ref.s)
    const target = (anchorLuminance * BASE_LUMINANCE[i]!) / BASE_LUMINANCE[BASE_INDEX]!
    if (luminance(hsvToHex({ h, s, v: 1 })) >= target) {
      return hsvToHex({ h, s, v: search((v) => luminance(hsvToHex({ h, s, v })) >= target) })
    }
    const desaturated = 1 - search((t) => luminance(hsvToHex({ h, s: s * (1 - t), v: 1 })) >= target)
    return hsvToHex({ h, s: s * desaturated, v: 1 })
  })
}
