<script setup lang="ts">
import { computed } from 'vue'

import { hsvToHex, type Hsv } from '@/utils/avatarColors'

const STEPS = 12

const props = defineProps<{ label: string; channel: keyof Hsv; color: Hsv }>()
const model = defineModel<number>({ required: true })

const track = computed(() => {
  const stops = Array.from({ length: STEPS + 1 }, (_, i) =>
    hsvToHex({ ...props.color, [props.channel]: i / STEPS }),
  )
  return `linear-gradient(to right, ${stops.join(', ')})`
})
</script>

<template>
  <label class="hsv-slider">
    {{ label }}
    <input v-model.number="model" type="range" min="0" max="1" step="0.001" :style="{ background: track }" />
  </label>
</template>

<style scoped>
.hsv-slider {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 14px;
}

input {
  appearance: none;
  width: 100%;
  height: 16px;
  margin: 0;
  border: 2px solid #1a1229;
  border-radius: 4px;
  cursor: pointer;
}

input::-webkit-slider-thumb {
  appearance: none;
  width: 8px;
  height: 24px;
  border: 2px solid #1a1229;
  border-radius: 2px;
  background: #fff;
}

input::-moz-range-thumb {
  width: 6px;
  height: 22px;
  border: 2px solid #1a1229;
  border-radius: 2px;
  background: #fff;
}
</style>
