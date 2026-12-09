import { Input, Scene } from 'phaser'

import type { AppearancePatch } from '@/api/auth'
import { EventBus } from '@/game/EventBus'
import { ChatBox } from '@/game/hud/ChatBox'
import { ClockWidget } from '@/game/hud/ClockWidget'
import { HUD_STATE, HUD_STUDY_TOGGLE, hudInput, hudState } from '@/game/hud/hudState'
import { IconBar } from '@/game/hud/IconBar'
import { Overlay } from '@/game/hud/Overlay'
import { LeavePanel } from '@/game/hud/panels/LeavePanel'
import { ProfilePanel } from '@/game/hud/panels/ProfilePanel'
import { SettingsPanel } from '@/game/hud/panels/SettingsPanel'
import { SHOP_LOAD, SHOP_PURCHASE, ShopPanel } from '@/game/hud/panels/ShopPanel'
import { HUD_ATLAS } from '@/game/hud/style'
import { SurvivalHud } from '@/game/hud/SurvivalHud'
import { Tooltip } from '@/game/hud/Tooltip'
import { TopTimer } from '@/game/hud/TopTimer'
import { actionFor, type ActionId, KEYMAP_CHANGED } from '@/game/input/keymap'
import type { MainScene } from '@/game/scenes/MainScene'
import { TAB_ICONS } from '@/game/ui/tabIcons'
import { WARDROBE_SAVE, WardrobePanel } from '@/game/ui/WardrobePanel'
import { getSurvivalStatus, SURVIVAL_NOTICE, SURVIVAL_STATUS } from '@/realtime/survival'
import {
  getSurvivalInvite,
  getSurvivalJoined,
  getSurvivalStartsAt,
  getWorldStatus,
  sendSurvivalAccept,
  sendSurvivalDecline,
  serverNow,
  type SurvivalRejectReason,
  WORLD_CHAT_LOG,
  WORLD_CHAT_REJECTED,
  WORLD_STATUS,
  WORLD_SURVIVAL_REJECTED,
} from '@/realtime/world'
import { formatDuration } from '@/utils/duration'

const TOAST_FRESH_MS = 3000
const SURVIVAL_ACTIONS: readonly ActionId[] = ['settings', 'profile']
const JOIN_HINT = '다음 서바이벌에 참가합니다.\n다시 누르면 불참합니다.\n시작하면 이동하고, 공부는 종료됩니다.'
const INVITE_REJECTIONS: Record<SurvivalRejectReason, string> = {
  full: '정원이 찼습니다.',
  unavailable: '처리하지 못했습니다. 다시 시도해 주세요.',
}

export class HudScene extends Scene {
  private chat?: ChatBox
  private leavePanel?: LeavePanel
  private countdown?: TopTimer
  private survivalHud?: SurvivalHud
  private survival = false
  private clock!: ClockWidget
  private iconBar!: IconBar
  private overlay!: Overlay
  private wardrobe!: WardrobePanel
  private profile!: ProfilePanel
  private settings!: SettingsPanel
  private shop!: ShopPanel
  private shownToastAt = 0
  private readonly handledKeys = new WeakSet<KeyboardEvent>()

  constructor() {
    super('HudScene')
  }

  preload() {
    this.load.setPath(`${import.meta.env.BASE_URL}assets`)
    this.load.atlas(HUD_ATLAS, 'ui/hud/hud.png', 'ui/hud/hud.json')
    for (const { key, path } of TAB_ICONS) this.load.image(key, path)
  }

  create() {
    this.survival = getSurvivalStatus() === 'active'
    const tooltip = new Tooltip(this)
    this.clock = new ClockWidget(this, tooltip)
    this.chat = this.survival ? undefined : new ChatBox(this, () => this.run('chat'))
    this.countdown = this.survival
      ? undefined
      : new TopTimer(this, tooltip, {
          label: '참여',
          hint: () => JOIN_HINT,
          onPress: () => (getSurvivalInvite()?.accepted ? sendSurvivalDecline() : sendSurvivalAccept()),
        })
    this.iconBar = new IconBar(
      this,
      tooltip,
      (action) => this.run(action),
      this.survival ? SURVIVAL_ACTIONS : undefined,
    )
    this.leavePanel = this.survival ? new LeavePanel(this) : undefined
    this.survivalHud = this.survival
      ? new SurvivalHud(this, tooltip, this.iconBar.x, () => this.openLeavePanel())
      : undefined
    this.wardrobe = new WardrobePanel(this, this.scale.width / 2, this.scale.height / 2, 'chick')
    this.wardrobe.setDepth(10)
    this.wardrobe.on(WARDROBE_SAVE, (patch: AppearancePatch) => EventBus.emit(WARDROBE_SAVE, patch))
    this.profile = new ProfilePanel(this)
    this.settings = new SettingsPanel(this)
    this.shop = new ShopPanel(this)
    this.shop.on(SHOP_PURCHASE, (itemId: string) => EventBus.emit(SHOP_PURCHASE, itemId))
    this.overlay = new Overlay(this)
    this.shownToastAt = 0

    this.input.keyboard?.on('keydown', this.onKeydown, this)
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.chat?.active && !this.chat.contains(pointer.x, pointer.y)) this.chat.close()
    })

    const subscriptions: Array<[string, (...args: never[]) => void]> = [
      [HUD_STATE, () => this.refreshState()],
      [WORLD_CHAT_LOG, () => this.chat?.refreshLog()],
      [WORLD_CHAT_REJECTED, (reason: Parameters<ChatBox['reject']>[0]) => this.chat?.reject(reason)],
      [WORLD_STATUS, () => this.refreshConnection()],
      [SURVIVAL_STATUS, () => this.refreshConnection()],
      [SURVIVAL_NOTICE, (message: string) => this.overlay.showToast(message)],
      [WORLD_SURVIVAL_REJECTED, (reason: SurvivalRejectReason) => this.overlay.showToast(INVITE_REJECTIONS[reason])],
      [KEYMAP_CHANGED, () => this.chat?.refreshKeys()],
    ]
    for (const [event, handler] of subscriptions) EventBus.on(event, handler)
    let released = false
    const release = () => {
      if (released) return
      released = true
      for (const [event, handler] of subscriptions) EventBus.off(event, handler)
      this.chat?.destroy()
      hudInput.blocked = false
    }
    this.events.once('shutdown', release)
    this.events.once('destroy', release)
    this.refreshState()
    this.refreshConnection()
  }

  update(time: number) {
    this.clock.tick()
    this.overlay.tick(time)
    if (this.leavePanel?.isOpen) this.leavePanel.refresh()
    this.survivalHud?.tick()
    this.tickCountdown()
    hudInput.blocked = this.blocking
  }

  private tickCountdown() {
    const startsAt = getSurvivalStartsAt()
    if (startsAt === null) {
      this.countdown?.hide()
      return
    }
    this.countdown?.show('서바이벌 시작까지', formatDuration(startsAt - serverNow()), getSurvivalJoined())
    this.countdown?.setChecked(getSurvivalInvite()?.accepted === true)
  }

  private openLeavePanel() {
    if (hudState.saving) return
    for (const other of this.panels) other.cancel()
    this.leavePanel?.open()
  }

  private get panels() {
    const panels = [this.wardrobe, this.profile, this.settings, this.shop]
    return this.leavePanel ? [...panels, this.leavePanel] : panels
  }

  private get openPanel() {
    return this.panels.find((panel) => panel.isOpen)
  }

  private get blocking() {
    return (
      hudState.saving || this.overlay.connectionBlocking || this.chat?.active === true || this.openPanel !== undefined
    )
  }

  private refreshState() {
    this.iconBar.refresh()
    this.overlay.setSaving(hudState.saving)
    if (this.profile.isOpen) this.profile.refresh()
    if (this.shop.isOpen) this.shop.refresh()
    if (this.wardrobe.isOpen) this.wardrobe.showOwned()
    const toast = hudState.toast
    if (toast && toast.at !== this.shownToastAt && performance.now() - toast.at < TOAST_FRESH_MS) {
      this.shownToastAt = toast.at
      this.overlay.showToast(toast.message)
    }
  }

  private refreshConnection() {
    const { status, message } = getWorldStatus()
    if (getSurvivalStatus() === 'joining') this.overlay.setConnection('moving', '')
    else this.overlay.setConnection(status, message)
    if (this.overlay.connectionBlocking) this.chat?.close()
  }

  private onKeydown(event: KeyboardEvent) {
    if (this.handledKeys.has(event)) return
    this.handledKeys.add(event)
    if (this.overlay.connectionBlocking) return
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
    if (this.settings.capturing) {
      this.settings.capture(event.keyCode)
      return
    }
    if (event.keyCode === Input.Keyboard.KeyCodes.ESC) {
      this.openPanel?.cancel()
      return
    }
    const action = actionFor(event.keyCode)
    if (!action) return
    if (action === 'chat') event.preventDefault()
    this.run(action)
  }

  private run(action: ActionId) {
    if (hudState.saving) return
    if (this.survival && !SURVIVAL_ACTIONS.includes(action)) return
    if (action === 'chat') {
      if (this.openPanel) return
      this.chat?.open()
    } else if (action === 'study') {
      if (!this.openPanel) EventBus.emit(HUD_STUDY_TOGGLE)
    } else if (action === 'wardrobe' || action === 'profile' || action === 'settings' || action === 'shop') {
      this.toggle(action)
    }
  }

  private toggle(name: 'wardrobe' | 'profile' | 'settings' | 'shop') {
    const panel = this[name]
    const wasOpen = panel.isOpen
    this.chat?.close()
    for (const other of this.panels) other.cancel()
    if (wasOpen) return
    if (name === 'wardrobe' || name === 'shop') EventBus.emit(SHOP_LOAD)
    if (name !== 'wardrobe') {
      this[name].open()
      return
    }
    const appearance = (this.scene.get('MainScene') as MainScene).appearance
    if (appearance) this.wardrobe.open(appearance.colors, appearance.expression, appearance.equipment)
  }
}
