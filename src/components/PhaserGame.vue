<script setup lang="ts">
import type { Game, Scene } from 'phaser'
import { onMounted, onUnmounted, ref } from 'vue'

import { EventBus } from '@/game/EventBus'
import { FONT_PROBE } from '@/game/hud/style'
import { startGame } from '@/game/main'

const emit = defineEmits<{ sceneReady: [scene: Scene] }>()

const container = ref<HTMLDivElement>()
let game: Game | undefined

function onSceneReady(scene: Scene) {
  emit('sceneReady', scene)
}

onMounted(async () => {
  await document.fonts.load(FONT_PROBE, '가A').catch(() => undefined)
  if (!container.value) return
  EventBus.on('scene-ready', onSceneReady)
  game = startGame(container.value)
})

onUnmounted(() => {
  EventBus.off('scene-ready', onSceneReady)
  game?.destroy(true)
  game = undefined
})
</script>

<template>
  <div ref="container" class="phaser-game"></div>
</template>

<style scoped>
.phaser-game {
  width: 100%;
  height: 100%;
}
</style>
