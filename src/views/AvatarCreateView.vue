<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import { ApiError, formErrors, type FieldErrors } from '@/api/http'
import HsvSlider from '@/components/HsvSlider.vue'
import { useAuthStore } from '@/stores/auth'
import {
  AVATAR_BASE_COLORS,
  avatarBaseColor,
  deriveAvatarColors,
  hexToHsv,
  hsvToHex,
  type Hsv,
  recolorPixels,
} from '@/utils/avatarColors'

const ASSET_DIR = `${import.meta.env.BASE_URL}assets/characters`
const PREVIEW_FRAME = 'idle_0'
const EYES_FRAME = `default_${PREVIEW_FRAME}`
const CONTEXT_OPTIONS: CanvasRenderingContext2DSettings = { willReadFrequently: true }
const FIELDS = ['nickname', 'avatar_colors']
const CHANNELS = [
  { key: 'h', label: '색상' },
  { key: 's', label: '채도' },
  { key: 'v', label: '명도' },
] as const

type Rect = { x: number; y: number; w: number; h: number }
type AsepriteFrame = { filename: string; frame: Rect }
type SheetFrame = { image: HTMLImageElement; frame: Rect }

const auth = useAuthStore()
const router = useRouter()

const savedNickname = computed(() => auth.user?.nickname ?? null)
const nickname = ref(savedNickname.value ?? '')
const color = ref<Hsv>(hexToHsv(avatarBaseColor(AVATAR_BASE_COLORS)))
const colors = computed(() => deriveAvatarColors(hsvToHex(color.value)))
const errors = ref<FieldErrors>({})
const submitting = ref(false)

const canvas = ref<HTMLCanvasElement | null>(null)
let basePixels: ImageData | null = null
let eyes: SheetFrame | null = null

function drawPreview() {
  const ctx = canvas.value?.getContext('2d', CONTEXT_OPTIONS)
  if (!ctx || !basePixels) return
  const img = new ImageData(new Uint8ClampedArray(basePixels.data), basePixels.width, basePixels.height)
  recolorPixels(img.data, colors.value)
  ctx.putImageData(img, 0, 0)
  if (eyes) {
    const { image, frame } = eyes
    ctx.drawImage(image, frame.x, frame.y, frame.w, frame.h, 0, 0, frame.w, frame.h)
  }
}

async function loadSheetFrame(name: string, filename: string): Promise<SheetFrame> {
  const [frames, image] = await Promise.all([
    fetch(`${ASSET_DIR}/${name}.json`).then((response) => {
      if (!response.ok) throw new Error(`preview frames ${response.status}`)
      return response.json() as Promise<{ frames: AsepriteFrame[] }>
    }),
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = reject
      img.src = `${ASSET_DIR}/${name}.png`
    }),
  ])
  const frame = frames.frames.find((f) => f.filename === filename)?.frame
  if (!frame) throw new Error(`preview frame ${filename} not found`)
  return { image, frame }
}

async function loadPreview() {
  const [body, eyesFrame] = await Promise.all([
    loadSheetFrame('chick', PREVIEW_FRAME),
    loadSheetFrame('chick_eyes', EYES_FRAME),
  ])
  const el = canvas.value
  const ctx = el?.getContext('2d', CONTEXT_OPTIONS)
  if (!el || !ctx) return
  const { image, frame } = body
  el.width = frame.w
  el.height = frame.h
  ctx.drawImage(image, frame.x, frame.y, frame.w, frame.h, 0, 0, frame.w, frame.h)
  basePixels = ctx.getImageData(0, 0, frame.w, frame.h)
  eyes = eyesFrame
  drawPreview()
}

onMounted(() => {
  loadPreview().catch(() => {})
})
watch(colors, drawPreview)

async function submit() {
  submitting.value = true
  errors.value = {}
  try {
    if (savedNickname.value === null) await auth.setNickname(nickname.value)
    await auth.updateAppearance({ avatar_colors: colors.value })
    await router.push({ name: 'home' })
  } catch (error) {
    errors.value = formErrors(error, FIELDS)
    if (error instanceof ApiError && error.status === 409) await auth.refresh().catch(() => {})
  } finally {
    submitting.value = false
  }
}

async function logout() {
  if (submitting.value) return
  try {
    await auth.logout()
    await router.push({ name: 'login' })
  } catch (error) {
    errors.value = formErrors(error, [])
  }
}
</script>

<template>
  <form class="card avatar-card" @submit.prevent="submit">
    <h1>아바타 만들기</h1>
    <div class="preview">
      <canvas ref="canvas" width="256" height="256" />
    </div>
    <div class="swatches">
      <span v-for="(swatch, i) in colors" :key="i" class="swatch" :style="{ background: swatch }" />
    </div>
    <HsvSlider
      v-for="channel in CHANNELS"
      :key="channel.key"
      v-model="color[channel.key]"
      class="slider"
      :label="channel.label"
      :channel="channel.key"
      :color="color"
    />
    <p v-for="message in errors.avatar_colors" :key="message" class="error">{{ message }}</p>
    <label class="field">
      닉네임
      <input v-model="nickname" maxlength="20" required :disabled="savedNickname !== null" />
      <p v-for="message in errors.nickname" :key="message" class="error">{{ message }}</p>
    </label>
    <p v-for="message in errors.form" :key="message" class="error">{{ message }}</p>
    <button class="button" :disabled="submitting">시작하기</button>
    <p class="footer"><a href="#" @click.prevent="logout">로그아웃</a></p>
  </form>
</template>

<style scoped>
.avatar-card {
  max-width: 420px;
}

.preview {
  display: grid;
  place-items: center;
  margin-bottom: 12px;
  border: 2px solid #1a1229;
  border-radius: 8px;
  background: #1f2430;
}

.preview canvas {
  width: 256px;
  height: 256px;
  image-rendering: pixelated;
}

.swatches {
  display: flex;
  justify-content: center;
  gap: 12px;
  margin-bottom: 16px;
}

.swatch {
  width: 32px;
  height: 32px;
  border: 2px solid #1a1229;
  border-radius: 4px;
}

.slider {
  margin-bottom: 14px;
}
</style>
