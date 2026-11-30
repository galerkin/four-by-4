import { useEffect, type RefObject } from 'react'

/** Safari's keyboard shrinks the visual viewport rather than the layout viewport. */
export function useKeyboardViewport(content: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const dialog = content.current?.closest('dialog')
    const viewport = window.visualViewport
    if (!dialog || !viewport) return
    let previousHeight = viewport.height
    const reset = () => {
      dialog.style.maxHeight = ''
      dialog.style.top = ''
      dialog.style.bottom = ''
      dialog.style.marginTop = ''
    }
    const place = () => {
      const keyboardOpen = viewport.height < window.innerHeight - 120
      const shrank = viewport.height < previousHeight
      previousHeight = viewport.height
      dialog.style.maxHeight = keyboardOpen ? `${Math.max(120, viewport.height - 24)}px` : ''
      dialog.style.top = keyboardOpen ? `${viewport.offsetTop + 12}px` : ''
      dialog.style.bottom = keyboardOpen ? 'auto' : ''
      dialog.style.marginTop = keyboardOpen ? '0' : ''
      if (shrank || keyboardOpen) {
        const focused = document.activeElement
        if (focused instanceof HTMLElement && content.current?.contains(focused)) focused.scrollIntoView({ block: 'nearest' })
      }
    }
    place()
    viewport.addEventListener('resize', place)
    viewport.addEventListener('scroll', place)
    return () => {
      viewport.removeEventListener('resize', place)
      viewport.removeEventListener('scroll', place)
      reset()
    }
  }, [content])
}
