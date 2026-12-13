import { useT } from '../i18n'
import { BUILT_IN_PROGRAMS, BUILT_IN_STRENGTH_PROGRAMS, K20_PROGRAM, NORWEGIAN_PROGRAM, type Program } from '../lib/programs'
import { nextStrengthDay } from '../lib/strength'
import type { WorkoutRecord } from '../lib/timer'

export function ProgramChips({ selectedId, history, onSelect }: { selectedId: string; history: WorkoutRecord[]; onSelect: (program: Program) => void }) {
  const text = useT().strength
  const nextId = `strength-day-${nextStrengthDay(history)}`
  return <div className="program-chips" role="group" aria-label={text.chips}>
    {BUILT_IN_PROGRAMS.map((program) => {
      const label = program.id === NORWEGIAN_PROGRAM.id ? '4×4'
        : program.id === K20_PROGRAM.id ? 'K20'
        : text.days[BUILT_IN_STRENGTH_PROGRAMS.findIndex((item) => item.id === program.id)]
      return <button key={program.id} aria-pressed={selectedId === program.id} onClick={() => onSelect(program)}>{label}{program.id === nextId && <><span className="up-next-dot" aria-hidden="true" /><span className="sr-only"> · {text.upNext}</span></>}</button>
    })}
  </div>
}
