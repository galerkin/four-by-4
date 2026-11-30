import { useState } from 'react'
import { Check, Download, Footprints, History, Trash2 } from 'lucide-react'
import { useT } from '../i18n'
import { BUILT_IN_PROGRAMS, formatDuration, localizeProgram } from '../lib/programs'
import { downloadJson } from '../lib/files'
import type { StrengthRecord, WorkoutRecord } from '../lib/timer'
import { Modal } from './Modal'

const isComplete = (record: WorkoutRecord) => record.kind === 'strength' ? record.ended === 'all' : record.skippedStages === 0

function strengthSetCounts(record: StrengthRecord) {
  const slots = record.exercises.flatMap((exercise) => exercise.slots)
  return { done: slots.filter((slot) => slot.s === 'done').length, total: slots.length }
}

function RecordMeta({ record }: { record: WorkoutRecord }) {
  const text = useT().history
  const counts = record.kind === 'strength' ? strengthSetCounts(record) : null
  return <div className="record-meta">
    <strong>{formatDuration(record.activeSeconds)}</strong>
    {record.kind === 'strength' && counts ? <>
      <span>{text.strengthSets(counts.done, counts.total)}</span>
      <span>{text.strengthEnded[record.ended]}</span>
    </> : record.kind !== 'strength' && <span>{record.skippedStages ? text.partial(record.skippedStages) : text.full}</span>}
  </div>
}

export function HistoryDialog({ history, onClear, onClose }: { history: WorkoutRecord[]; onClear: () => void; onClose: () => void }) {
  const all = useT()
  const text = all.history
  const [confirmClear, setConfirmClear] = useState(false)
  // Records of built-in programs show their names in the current language.
  const builtInNames = new Map(BUILT_IN_PROGRAMS.map((program) => [`${program.kind ?? 'interval'}:${program.id}`, localizeProgram(program).name]))
  return (
    <Modal title={text.title} subtitle={text.subtitle} onClose={onClose}>
      {history.length === 0 ? <div className="empty-state"><span><Footprints size={32} /></span><h3>{text.emptyTitle}</h3><p>{text.emptyBody}<br />{text.emptyPartial}</p></div> : <>
        <div className="history-summary"><div><strong>{history.filter(isComplete).length}<small>{text.times}</small></strong><span>{text.completed}</span></div><div><strong>{Math.floor(history.reduce((sum, record) => sum + record.activeSeconds, 0) / 60)}<small>{text.minutes}</small></strong><span>{text.activeTime}</span></div></div>
        <ul className="history-list" tabIndex={0} aria-label={text.list}>{history.map((record) => <li key={record.id}>
          <span className={`history-icon ${isComplete(record) ? '' : 'partial'}`}>{isComplete(record) ? <Check size={19} /> : <History size={19} />}</span>
          <div><strong>{builtInNames.get(`${record.kind ?? 'interval'}:${record.programId}`) ?? record.programName}</strong><span>{new Intl.DateTimeFormat(all.meta.locale, { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(record.finishedAt)}</span></div>
          <RecordMeta record={record} />
        </li>)}</ul>
        <div className="history-actions"><button className="secondary-button" onClick={() => downloadJson({ version: 1, history }, 'four-by-four-history.json')}><Download size={16} />{text.export}</button><button className="text-button danger" onClick={() => setConfirmClear(true)}><Trash2 size={15} />{text.clear}</button></div>
        {confirmClear && <div className="inline-confirm" role="alert"><p>{text.clearConfirm}</p><div><button className="secondary-button" onClick={() => setConfirmClear(false)}>{text.cancel}</button><button className="danger-button" onClick={() => { onClear(); setConfirmClear(false) }}>{text.clearAction}</button></div></div>}
      </>}
      <p className="notice-small">{text.notice}</p>
    </Modal>
  )
}
