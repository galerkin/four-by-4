import { useEffect, useId, useRef, useState } from 'react'
import { useT } from '../i18n'
import { MAX_WEIGHT, validSetValues, type SetValues } from '../lib/strength'
import { Modal } from './Modal'

/** The draft is deliberately local: cancelling never changes the set or its clock. */
export function SetEditor({ field, values, onSave, onClose }: {
  field: 'weight' | 'reps'; values: SetValues; onSave: (values: SetValues) => void; onClose: () => void
}) {
  const text = useT()
  const tx = text.strength
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [value, setValue] = useState(String(values[field] ?? ''))
  const [error, setError] = useState(false)
  const max = MAX_WEIGHT[values.unit]
  useEffect(() => {
    input.current?.focus()
    input.current?.select()
    // Safari's numeric keyboard changes the visual viewport, not the layout viewport.
    const dialog = input.current?.closest('dialog')
    const viewport = window.visualViewport
    if (!dialog || !viewport) return
    const place = () => {
      // Keep the normal centered sheet until the on-screen keyboard reduces the viewport.
      const keyboardOpen = viewport.height < window.innerHeight - 120
      dialog.style.maxHeight = keyboardOpen ? `${Math.max(120, viewport.height - 24)}px` : ''
      dialog.style.top = keyboardOpen ? `${viewport.offsetTop + 12}px` : ''
      dialog.style.bottom = keyboardOpen ? 'auto' : ''
      dialog.style.marginTop = keyboardOpen ? '0' : ''
    }
    place()
    viewport.addEventListener('resize', place)
    viewport.addEventListener('scroll', place)
    return () => { viewport.removeEventListener('resize', place); viewport.removeEventListener('scroll', place) }
  }, [])
  return <Modal className="strength-modal" title={field === 'weight' ? tx.editWeight : tx.editReps} onClose={onClose}>
    <form onSubmit={(event) => {
      event.preventDefault()
      const trimmed = value.trim()
      const number = field === 'weight' && !trimmed ? null : Number(trimmed)
      const next = { ...values, [field]: number }
      // Reject exponent/hex syntax while accepting the decimal keyboard's comma separator.
      if ((trimmed !== '' && !/^\d+(?:\.\d{1,2})?$/.test(trimmed)) || !validSetValues(next)) { setError(true); return }
      onSave(next)
    }}>
      <label className="field-label" htmlFor={id}>{field === 'weight' ? `${tx.weight} (${values.unit})` : tx.reps}</label>
      <input id={id} ref={input} enterKeyHint="done" autoComplete="off" inputMode={field === 'weight' ? 'decimal' : 'numeric'} value={value} onChange={(event) => { setValue(event.target.value.replace(',', '.')); setError(false) }} aria-invalid={error || undefined} aria-describedby={`${id}-help${error ? ` ${id}-error` : ''}`} />
      <p className="field-help" id={`${id}-help`}>{field === 'weight' ? tx.weightHelp(max, values.unit) : tx.repsHelp}</p>
      {error && <p className="form-error" role="alert" id={`${id}-error`}>{field === 'weight' ? tx.invalidWeight(max, values.unit) : tx.invalidReps}</p>}
      <div className="confirmation-actions set-editor-actions"><button type="button" className="secondary-button" onClick={onClose}>{text.confirm.cancel}</button><button className="primary-button" type="submit">{tx.save}</button></div>
    </form>
  </Modal>
}
