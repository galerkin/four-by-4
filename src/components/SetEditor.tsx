import { useEffect, useId, useRef, useState } from 'react'
import { useT } from '../i18n'
import { MAX_WEIGHT, type SetValues } from '../lib/strength'
import { parseSetInput } from '../lib/strengthInput'
import { useKeyboardViewport } from '../hooks/useKeyboardViewport'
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
  useKeyboardViewport(input)
  useEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [])
  return <Modal className="strength-modal" title={field === 'weight' ? tx.editWeight : tx.editReps} onClose={onClose}>
    <form onSubmit={(event) => {
      event.preventDefault()
      const number = parseSetInput(value, field, values.unit)
      if (number === undefined) { setError(true); return }
      onSave({ ...values, [field]: number })
    }}>
      <label className="field-label" htmlFor={id}>{field === 'weight' ? `${tx.weight} (${values.unit})` : tx.reps}</label>
      <input id={id} ref={input} enterKeyHint="done" autoComplete="off" inputMode={field === 'weight' ? 'decimal' : 'numeric'} value={value} onChange={(event) => { setValue(event.target.value.replace(',', '.')); setError(false) }} aria-invalid={error || undefined} aria-describedby={`${id}-help${error ? ` ${id}-error` : ''}`} />
      <p className="field-help" id={`${id}-help`}>{field === 'weight' ? tx.weightHelp(max, values.unit) : tx.repsHelp}</p>
      {error && <p className="form-error" role="alert" id={`${id}-error`}>{field === 'weight' ? tx.invalidWeight(max, values.unit) : tx.invalidReps}</p>}
      <div className="confirmation-actions set-editor-actions"><button type="button" className="secondary-button" onClick={onClose}>{text.confirm.cancel}</button><button className="primary-button" type="submit">{tx.save}</button></div>
    </form>
  </Modal>
}
