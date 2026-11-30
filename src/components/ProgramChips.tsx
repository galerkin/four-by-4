import { useT } from '../i18n'
import { BUILT_IN_PROGRAMS, type Program } from '../lib/programs'

export function ProgramChips({ selectedId, onSelect }: { selectedId: string; onSelect: (program: Program) => void }) {
  const text = useT().strength
  return <div className="program-chips" role="group" aria-label={text.chips}>
    {BUILT_IN_PROGRAMS.map((program, index) => <button key={program.id} aria-pressed={selectedId === program.id} onClick={() => onSelect(program)}>{index === 0 ? '4×4' : text.days[index - 1]}</button>)}
  </div>
}
