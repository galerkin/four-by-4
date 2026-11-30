import { useLayoutEffect, useRef } from 'react'
import { Check } from 'lucide-react'
import { useT } from '../i18n'
import type { SetEntry } from '../lib/strength'
import type { StrengthExercise } from '../lib/programs'
import { formatWeight } from '../lib/formatWeight'

export function SetTable({ slots, current, target, plannedWeights, load, onEdit }: {
  slots: SetEntry[]; current: number; target: string; plannedWeights: string[]; onEdit: (set: number) => void
  load: StrengthExercise['load']
}) {
  const text = useT().strength
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const container = ref.current
    const row = container?.querySelector<HTMLElement>('[aria-current="true"]')
    if (!container || !row) return
    // Scroll only the table, never the page (or the primary action out of view).
    const top = row.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop
    if (top < container.scrollTop + 28) container.scrollTop = Math.max(0, top - 28)
    else if (top + row.offsetHeight > container.scrollTop + container.clientHeight) container.scrollTop = top + row.offsetHeight - container.clientHeight
  }, [current, slots])
  return <div className="set-table" ref={ref} tabIndex={0} role="region" aria-label={text.setTable}>
    <table><thead><tr><th scope="col">{text.set}</th><th scope="col">{text.reps}</th><th scope="col">{text.weight}</th></tr></thead>
      <tbody>{slots.map((slot, index) => <tr key={index} className={`slot-${slot.s}`} aria-current={index === current ? 'true' : undefined}>
        <th scope="row">
          <span className="set-marker">{slot.s === 'done' ? <Check size={16} aria-hidden="true" /> : null}{index + 1}</span>
          {index === current && slot.s === 'pending' && <span className="set-current"><span aria-hidden="true">▶ </span>{text.current}</span>}
        </th>
        {slot.s === 'done' ? <><td>{text.repsValue(slot.reps)}</td><td><div className="set-record-value"><span>{formatWeight(slot.weight, load, slot.unit, text.bodyweight)}</span><button className="set-row-edit" aria-label={text.editSet(index + 1)} onClick={() => onEdit(index)}>{text.edit}</button></div></td></>
          : slot.s === 'skipped' ? <td colSpan={2}>{text.skipped}</td>
          : <><td>{target}</td><td>{plannedWeights[index]}</td></>}
      </tr>)}</tbody>
    </table>
  </div>
}
