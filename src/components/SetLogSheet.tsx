import { useEffect, useId, useMemo, useRef, useState, type RefObject } from 'react'
import { useT } from '../i18n'
import { MAX_WEIGHT, prefillSet, type Cursor, type SetValues, type StrengthSession, type WeightUnit } from '../lib/strength'
import { parseSetInput } from '../lib/strengthInput'
import { formatWeight } from '../lib/formatWeight'
import { useKeyboardViewport } from '../hooks/useKeyboardViewport'
import type { WorkoutRecord } from '../lib/timer'
import { ExerciseLink } from './ExerciseLink'
import { Modal } from './Modal'

export function SetLogSheet({ session, history, unit, initialEdit, returnFocusTo, onSave, onClose }: {
  session: StrengthSession; history: WorkoutRecord[]; unit: WeightUnit; initialEdit: Cursor | null
  returnFocusTo?: RefObject<HTMLElement | null>; onSave: (slot: Cursor, values: SetValues) => void; onClose: () => void
}) {
  const tx = useT().strength
  const [editing, setEditing] = useState<Cursor | null>(initialEdit)
  const opener = useRef<HTMLButtonElement | null>(null)
  const content = useRef<HTMLDivElement>(null)
  const id = useId()
  // Ticks preserve session identity; only the skipped slot being edited needs a history scan.
  const editingValues = useMemo(() => {
    if (!editing) return null
    const entry = session.slots[editing.exercise][editing.set]
    return entry.s === 'done' ? entry : entry.s === 'skipped' ? prefillSet(session, editing, history, unit) : null
  }, [editing, session, history, unit])
  // This parent's effect runs after Modal.showModal(), including direct row-edit opens.
  // Restore the inline action on save/cancel, without reopening the sheet or moving the cursor.
  useEffect(() => {
    if (!editing) { opener.current?.focus({ preventScroll: true }); return }
    const input = content.current?.querySelector<HTMLInputElement>('.inline-set-editor input')
    input?.focus({ preventScroll: true })
    input?.select()
    input?.closest('.log-slot')?.scrollIntoView({ block: 'start' })
  }, [editing])
  return <Modal className="strength-modal set-log-sheet" title={tx.viewLog} subtitle={session.status === 'completed' ? tx.completedLogHelp : tx.logHelp} returnFocusTo={returnFocusTo} onClose={onClose}>
    <div ref={content} className="set-log-exercises">{session.program.exercises.map((exercise, exerciseIndex) => <section key={exercise.id} aria-labelledby={`${id}-${exerciseIndex}`}>
      <h3 id={`${id}-${exerciseIndex}`}><ExerciseLink name={exercise.name} iconSize={14} /></h3>
      <ol>{session.slots[exerciseIndex].map((entry, set) => {
        const slot = { exercise: exerciseIndex, set }
        const isEditing = editing?.exercise === exerciseIndex && editing.set === set
        return <li key={set} className={`log-slot log-slot-${entry.s}`}>
          <div className="log-slot-summary"><strong>{tx.setNumber(set + 1)}</strong>
            <span>{entry.s === 'done' ? `${formatWeight(entry.weight, exercise.load, entry.unit, tx.bodyweight)} × ${tx.repsValue(entry.reps)}` : entry.s === 'skipped' ? tx.skipped : tx.pending}</span>
            {entry.s !== 'pending' && <button className="secondary-button" ref={(node) => { if (isEditing && node) opener.current = node }} aria-expanded={isEditing}
              aria-label={(entry.s === 'done' ? tx.editExerciseSet : tx.logExerciseSet)(exercise.name, set + 1)}
              onClick={(event) => { opener.current = event.currentTarget; setEditing(isEditing ? null : slot) }}>{entry.s === 'done' ? tx.edit : tx.recordSkipped}</button>}
          </div>
          {isEditing && editingValues && <InlineSetEditor values={editingValues} addedLoad={exercise.load === 'added'} onCancel={() => setEditing(null)}
            onSave={(values) => { onSave(slot, values); setEditing(null) }} />}
        </li>
      })}</ol>
    </section>)}</div>
  </Modal>
}

function InlineSetEditor({ values, addedLoad, onSave, onCancel }: { values: SetValues; addedLoad: boolean; onSave: (values: SetValues) => void; onCancel: () => void }) {
  const text = useT()
  const tx = text.strength
  const id = useId()
  const [weight, setWeight] = useState(String(values.weight ?? ''))
  const [reps, setReps] = useState(String(values.reps))
  const [error, setError] = useState<'weight' | 'reps' | null>(null)
  const max = MAX_WEIGHT[values.unit]
  const form = useRef<HTMLFormElement>(null)
  useKeyboardViewport(form)
  return <form ref={form} className="inline-set-editor" onKeyDown={(event) => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onCancel() }
  }} onSubmit={(event) => {
    event.preventDefault()
    const nextWeight = parseSetInput(weight, 'weight', values.unit)
    const nextReps = parseSetInput(reps, 'reps', values.unit)
    if (nextWeight === undefined) { setError('weight'); return }
    if (nextReps === undefined || nextReps === null) { setError('reps'); return }
    onSave({ weight: nextWeight, reps: nextReps, unit: values.unit })
  }}>
    <div className="inline-set-fields">
      <div><label className="field-label" htmlFor={`${id}-weight`}>{tx.weight} ({values.unit})</label>
        <input id={`${id}-weight`} enterKeyHint="done" inputMode="decimal" autoComplete="off" value={weight} onChange={(event) => { setWeight(event.target.value.replace(',', '.')); setError(null) }} aria-invalid={error === 'weight' || undefined} aria-describedby={`${id}-weight-help${error === 'weight' ? ` ${id}-error` : ''}`} /></div>
      <div><label className="field-label" htmlFor={`${id}-reps`}>{tx.reps}</label>
        <input id={`${id}-reps`} enterKeyHint="done" inputMode="numeric" autoComplete="off" value={reps} onChange={(event) => { setReps(event.target.value.replace(',', '.')); setError(null) }} aria-invalid={error === 'reps' || undefined} aria-describedby={`${id}-reps-help${error === 'reps' ? ` ${id}-error` : ''}`} /></div>
    </div>
    <p className="field-help" id={`${id}-weight-help`}>{tx.weightHelp(max, values.unit)}{addedLoad && ` ${tx.bodyweightHelp}`}</p>
    <p className="field-help" id={`${id}-reps-help`}>{tx.repsHelp}</p>
    {error && <p className="form-error" role="alert" id={`${id}-error`}>{error === 'weight' ? tx.invalidWeight(max, values.unit) : tx.invalidReps}</p>}
    <div className="confirmation-actions"><button className="secondary-button" type="button" onClick={onCancel}>{text.confirm.cancel}</button><button className="primary-button" type="submit">{tx.save}</button></div>
  </form>
}
