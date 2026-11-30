import { useT } from '../i18n'
import { BUILT_IN_PROGRAMS, type Program } from '../lib/programs'
import { nextStrengthDay } from '../lib/strength'
import type { WorkoutRecord } from '../lib/timer'

export function ProgramChips({ selectedId, history, onSelect }: { selectedId: string; history: WorkoutRecord[]; onSelect: (program: Program) => void }) {
  const text = useT().strength
  const next = nextStrengthDay(history)
  return <div className="program-chips" role="group" aria-label={text.chips}>
    {BUILT_IN_PROGRAMS.map((program, index) => <button key={program.id} aria-pressed={selectedId === program.id} onClick={() => onSelect(program)}>{index === 0 ? '4×4' : text.days[index - 1]}{index === next && <><span className="up-next-dot" aria-hidden="true" /><span className="sr-only"> · {text.upNext}</span></>}</button>)}
  </div>
}
