import type { Scene } from 'phaser'

import type { Equipment } from '@/utils/equipment'

export const BODY_KEY = 'chick'
export const PREVIEW_FRAME = 'idle_0'

export const CHICK_LAYERS = [
  { slot: 'top', key: 'chick_tops', studyKey: 'chick_study_tops' },
  { slot: 'eyes', key: 'chick_eyes', studyKey: 'chick_study_eyes' },
  { slot: 'glasses', key: 'chick_glasses', studyKey: 'chick_study_glasses' },
  { slot: 'hat', key: 'chick_hats', studyKey: 'chick_study_hats' },
] as const

export type ChickLayer = (typeof CHICK_LAYERS)[number]

export function layerVariant(layer: ChickLayer, equipment: Equipment, expression: string) {
  return layer.slot === 'eyes' ? expression : equipment[layer.slot]
}

function previewLayers(scene: Scene, equipment: Equipment, expression: string) {
  return CHICK_LAYERS.flatMap((layer) => {
    const variant = layerVariant(layer, equipment, expression)
    const frame = `${variant}_${PREVIEW_FRAME}`
    return variant !== null && scene.textures.get(layer.key).has(frame) ? [{ key: layer.key, frame }] : []
  })
}

export function addChickIcon(scene: Scene, x: number, y: number, equipment: Equipment, expression = 'default') {
  const body = scene.add.image(x, y, BODY_KEY, PREVIEW_FRAME)
  const layers = previewLayers(scene, equipment, expression).map(({ key, frame }) => scene.add.image(x, y, key, frame))
  return [body, ...layers]
}

export function drawChickLayers(
  scene: Scene,
  ctx: CanvasRenderingContext2D,
  equipment: Equipment,
  expression: string,
) {
  for (const { key, frame } of previewLayers(scene, equipment, expression)) {
    const { source, cutX, cutY, cutWidth, cutHeight } = scene.textures.getFrame(key, frame)
    ctx.drawImage(source.image as CanvasImageSource, cutX, cutY, cutWidth, cutHeight, 0, 0, cutWidth, cutHeight)
  }
}
