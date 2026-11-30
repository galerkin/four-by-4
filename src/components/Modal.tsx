import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useT } from '../i18n'

export function Modal({ title, subtitle, onClose, children, wide = false, returnFocusTo, className = '' }: {
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
  className?: string
  returnFocusTo?: RefObject<HTMLElement | null>
}) {
  const close = useT().modal.close
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const dialog = ref.current!
    // Snapshot the node on open, not the ref on close: a new phase may replace the button.
    // body is not a meaningful return target (notably after a Safari pointer tap).
    const active = document.activeElement
    const previous = returnFocusTo?.current ?? (active instanceof HTMLElement && active !== document.body ? active : null)
    dialog.showModal()
    return () => {
      dialog.close()
      if (previous?.isConnected) previous.focus({ preventScroll: true })
      else if (previous) document.querySelector<HTMLElement>('[data-primary-action]')?.focus({ preventScroll: true })
    }
  }, [returnFocusTo])
  return createPortal(
    <dialog ref={ref} className={`modal ${wide ? 'modal-wide' : ''} ${className}`} aria-labelledby={id} onCancel={(event) => { event.preventDefault(); onClose() }}>
      <div className="modal-inner">
        <header className="modal-heading">
          <div><h2 id={id}>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
          <button className="icon-button subtle" aria-label={close} onClick={onClose}><X size={21} /></button>
        </header>
        {children}
      </div>
    </dialog>, document.body,
  )
}
