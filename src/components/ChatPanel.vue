<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

import { EventBus } from '@/game/EventBus'
import {
  CHAT_FOCUS,
  type ChatMessage,
  type ChatRejectReason,
  connectWorld,
  getWorldStatus,
  sendChat,
  WORLD_CHAT,
  WORLD_CHAT_REJECTED,
  WORLD_STATUS,
  type WorldStatus,
} from '@/realtime/world'

const MAX_LENGTH = 200
const MAX_LINES = 100
const NOTICE_MS = 3000

const REJECT_TEXT: Record<ChatRejectReason, string> = {
  'rate-limited': '메시지를 너무 빨리 보내고 있습니다.',
  'too-long': `메시지는 ${MAX_LENGTH}자까지 보낼 수 있습니다.`,
  empty: '내용을 입력해 주세요.',
  invalid: '보낼 수 없는 메시지입니다.',
}

const lines = ref<ChatMessage[]>([])
const text = ref('')
const notice = ref('')
const status = ref<WorldStatus>(getWorldStatus().status)
const statusMessage = ref(getWorldStatus().message)
const input = ref<HTMLInputElement>()
const root = ref<HTMLDivElement>()
const list = ref<HTMLDivElement>()
let noticeTimer: ReturnType<typeof setTimeout> | undefined

function onChat(message: ChatMessage) {
  lines.value.push(message)
  if (lines.value.length > MAX_LINES) lines.value.splice(0, lines.value.length - MAX_LINES)
  void nextTick(() => {
    if (list.value) list.value.scrollTop = list.value.scrollHeight
  })
}

function showNotice(message: string) {
  clearTimeout(noticeTimer)
  notice.value = message
  noticeTimer = setTimeout(() => (notice.value = ''), NOTICE_MS)
}

function onRejected(reason: ChatRejectReason) {
  showNotice(REJECT_TEXT[reason] ?? REJECT_TEXT.invalid)
}

function onStatus(next: WorldStatus, message: string) {
  status.value = next
  statusMessage.value = message
}

function submit() {
  const value = text.value.trim()
  if (!value) return
  if (value.length > MAX_LENGTH) {
    showNotice(REJECT_TEXT['too-long'])
    return
  }
  sendChat(value)
  text.value = ''
}

function onFocus() {
  EventBus.emit(CHAT_FOCUS)
}

function onWindowKeydown(event: KeyboardEvent) {
  if (event.key !== 'Enter' || event.repeat || event.defaultPrevented) return
  if (document.activeElement === input.value) return
  if (document.activeElement instanceof HTMLButtonElement || document.activeElement instanceof HTMLAnchorElement) return
  if (document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement) return
  input.value?.focus()
}

function onInputKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') input.value?.blur()
}

function onEnter(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229) return
  event.preventDefault()
  submit()
}

function onWindowPointerdown(event: PointerEvent) {
  if (document.activeElement !== input.value) return
  if (event.target instanceof Node && root.value?.contains(event.target)) return
  input.value?.blur()
}

onMounted(() => {
  EventBus.on(WORLD_CHAT, onChat)
  EventBus.on(WORLD_CHAT_REJECTED, onRejected)
  EventBus.on(WORLD_STATUS, onStatus)
  window.addEventListener('keydown', onWindowKeydown)
  window.addEventListener('pointerdown', onWindowPointerdown, true)
})
onBeforeUnmount(() => {
  EventBus.off(WORLD_CHAT, onChat)
  EventBus.off(WORLD_CHAT_REJECTED, onRejected)
  EventBus.off(WORLD_STATUS, onStatus)
  window.removeEventListener('keydown', onWindowKeydown)
  window.removeEventListener('pointerdown', onWindowPointerdown, true)
  clearTimeout(noticeTimer)
})
</script>

<template>
  <div ref="root" class="chat">
    <p v-if="status === 'reconnecting'" class="banner">연결이 불안정합니다. 다시 연결하는 중...</p>
    <p v-else-if="status === 'connecting'" class="banner">월드에 접속하는 중...</p>
    <p v-else-if="status === 'rejected' || status === 'offline'" class="banner warn">
      <span>{{ statusMessage }}</span>
      <button type="button" @click="connectWorld">다시 연결</button>
    </p>
    <div ref="list" class="lines">
      <p v-for="(line, index) in lines" :key="index" class="line">
        <strong>{{ line.nickname }}</strong> {{ line.text }}
      </p>
    </div>
    <p v-if="notice" class="notice">{{ notice }}</p>
    <input
      ref="input"
      v-model="text"
      class="field"
      type="text"
      :maxlength="MAX_LENGTH"
      :disabled="status !== 'online'"
      placeholder="Enter로 채팅"
      @focus="onFocus"
      @keydown.stop="onInputKeydown"
      @keyup.stop
      @keydown.enter.stop="onEnter"
    />
  </div>
</template>

<style scoped>
.chat {
  position: absolute;
  left: 16px;
  bottom: 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 320px;
}

.lines {
  max-height: 160px;
  overflow-y: auto;
  padding: 6px 8px;
  border-radius: 8px;
  background: rgb(0 0 0 / 45%);
  color: #fff;
  font-size: 14px;
  word-break: break-all;
}

.lines:empty {
  display: none;
}

.line {
  margin: 2px 0;
}

.field {
  padding: 8px 10px;
  border: 0;
  border-radius: 8px;
  font-size: 14px;
}

.banner {
  margin: 0;
  padding: 6px 10px;
  border-radius: 6px;
  background: rgb(255 255 255 / 90%);
  font-size: 13px;
}

.warn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: #c62828;
}

.warn button {
  padding: 4px 8px;
  border: 0;
  border-radius: 6px;
  background: #3396f4;
  color: #fff;
  cursor: pointer;
}

.notice {
  margin: 0;
  padding: 4px 8px;
  border-radius: 6px;
  background: #2b2233;
  color: #ff8a80;
  font-size: 13px;
}
</style>
