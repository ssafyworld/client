export interface TextInputHandlers {
  change: () => void
  submit: () => void
  cancel: () => void
  scroll: (pages: number) => void
}

export class HiddenTextInput {
  private readonly element = document.createElement('input')
  private compositionStart = 0
  private compositionLength = 0

  constructor(parent: HTMLElement, maxLength: number, handlers: TextInputHandlers) {
    const element = this.element
    element.type = 'text'
    element.maxLength = maxLength
    element.autocomplete = 'off'
    element.setAttribute('aria-label', '채팅 입력')
    element.style.cssText =
      'position:fixed;left:16px;bottom:16px;width:1px;height:1px;border:0;padding:0;opacity:0;pointer-events:none'
    parent.appendChild(element)

    element.addEventListener('input', handlers.change)
    element.addEventListener('compositionstart', () => {
      this.compositionStart = element.selectionStart ?? element.value.length
      this.compositionLength = 0
    })
    element.addEventListener('compositionupdate', (event) => {
      this.compositionLength = event.data.length
      handlers.change()
    })
    element.addEventListener('compositionend', () => {
      this.compositionLength = 0
      handlers.change()
    })
    element.addEventListener('keydown', (event) => {
      event.stopPropagation()
      if (event.key === 'Tab') event.preventDefault()
      if (event.isComposing || event.keyCode === 229) return
      if (event.key === 'Enter') {
        event.preventDefault()
        handlers.submit()
      } else if (event.key === 'Escape') {
        handlers.cancel()
      } else if (event.key === 'PageUp' || event.key === 'PageDown') {
        event.preventDefault()
        handlers.scroll(event.key === 'PageUp' ? 1 : -1)
      }
    })
    element.addEventListener('keyup', (event) => {
      event.stopPropagation()
      handlers.change()
    })
    element.addEventListener('blur', () => {
      if (document.hasFocus()) handlers.cancel()
    })
  }

  get value() {
    return this.element.value
  }

  get caret() {
    return this.element.selectionStart ?? this.element.value.length
  }

  get composition() {
    return this.compositionLength > 0 ? { start: this.compositionStart, length: this.compositionLength } : null
  }

  focus() {
    this.element.focus({ preventScroll: true })
  }

  blur() {
    this.compositionLength = 0
    this.element.blur()
  }

  clear() {
    this.element.value = ''
    this.compositionLength = 0
  }

  destroy() {
    this.element.remove()
  }
}
