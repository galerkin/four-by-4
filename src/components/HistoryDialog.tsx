import { useMemo, useState } from 'react'
import { Check, Copy, Download, Footprints, History, Share2, Trash2 } from 'lucide-react'
import { useT } from '../i18n'
import { analysisPackFilename, buildAgentPrompt, buildAnalysisPack, type AnalysisRangePreset } from '../lib/analysisPack'
import { BUILT_IN_PROGRAMS, formatDuration, localizeProgram } from '../lib/programs'
import { canShareJsonFile, downloadJson, shareOrDownloadJson } from '../lib/files'
import type { StrengthRecord, WorkoutRecord } from '../lib/timer'
import { Modal } from './Modal'

const PRESETS: readonly AnalysisRangePreset[] = ['this-week', 'last-week', 'last-7-days']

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
  const ax = text.analysis
  const language = all.meta.locale.startsWith('en') ? 'en' : 'ko'
  const [confirmClear, setConfirmClear] = useState(false)
  const [preset, setPreset] = useState<AnalysisRangePreset>('this-week')
  const [openedAt] = useState(() => Date.now())
  const [packStatus, setPackStatus] = useState('')
  const [showPrompt, setShowPrompt] = useState(false)
  const shareSupported = useMemo(() => canShareJsonFile(), [])
  const pack = useMemo(() => buildAnalysisPack(history, { preset, now: openedAt }), [history, preset, openedAt])
  const promptText = useMemo(() => buildAgentPrompt(pack, language), [pack, language])
  // Records of built-in programs show their names in the current language.
  const builtInNames = new Map(BUILT_IN_PROGRAMS.map((program) => [`${program.kind ?? 'interval'}:${program.id}`, localizeProgram(program).name]))

  const handleExportPack = async () => {
    if (pack.summary.totalWorkouts === 0) return
    const result = await shareOrDownloadJson(pack, analysisPackFilename(pack), ax.title)
    setPackStatus(result === 'shared' ? ax.shared : result === 'cancelled' ? ax.shareCancelled : ax.downloaded)
  }

  const handleCopyPrompt = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard-unavailable')
      await navigator.clipboard.writeText(promptText)
      setPackStatus(ax.copied)
    } catch {
      setShowPrompt(true)
      setPackStatus(ax.copyFallback)
    }
  }

  return (
    <Modal title={text.title} subtitle={text.subtitle} onClose={onClose}>
      {history.length === 0 ? <div className="empty-state"><span><Footprints size={32} /></span><h3>{text.emptyTitle}</h3><p>{text.emptyBody}<br />{text.emptyPartial}</p></div> : <>
        <div className="history-summary"><div><strong>{history.filter(isComplete).length}<small>{text.times}</small></strong><span>{text.completed}</span></div><div><strong>{Math.floor(history.reduce((sum, record) => sum + record.activeSeconds, 0) / 60)}<small>{text.minutes}</small></strong><span>{text.activeTime}</span></div></div>
        <ul className="history-list" tabIndex={0} aria-label={text.list}>{history.map((record) => <li key={record.id}>
          <span className={`history-icon ${isComplete(record) ? '' : 'partial'}`}>{isComplete(record) ? <Check size={19} /> : <History size={19} />}</span>
          <div><strong>{builtInNames.get(`${record.kind ?? 'interval'}:${record.programId}`) ?? record.programName}</strong><span>{new Intl.DateTimeFormat(all.meta.locale, { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(record.finishedAt)}</span></div>
          <RecordMeta record={record} />
        </li>)}</ul>
        <section className="analysis-pack" aria-labelledby="analysis-pack-heading">
          <div className="analysis-pack-head">
            <h3 id="analysis-pack-heading">{ax.title}</h3>
            <p>{ax.subtitle}</p>
          </div>
          <div className="analysis-presets" role="group" aria-label={ax.rangeLabel}>
            {PRESETS.map((item) => (
              <button key={item} type="button" aria-pressed={preset === item} onClick={() => { setPreset(item); setPackStatus('') }}>
                {ax.presets[item]}
              </button>
            ))}
          </div>
          <div className="analysis-preview">
            <p className="analysis-range">{ax.rangeSummary(pack.period.startDate, pack.period.endDate, pack.period.timeZone, pack.period.utcOffset)}</p>
            <p className="analysis-counts">{pack.summary.totalWorkouts > 0 ? ax.counts(pack.summary.totalWorkouts, pack.summary.intervalWorkouts, pack.summary.strengthWorkouts) : ax.emptyRange}</p>
            {pack.scope.possiblyTruncated && <p className="analysis-warning" role="alert">{ax.truncated}</p>}
          </div>
          <div className="analysis-actions">
            <button type="button" className="primary-button" disabled={pack.summary.totalWorkouts === 0} onClick={handleExportPack}>
              {shareSupported ? <Share2 size={15} /> : <Download size={15} />}
              {shareSupported ? ax.sharePack : ax.downloadPack}
            </button>
            <button type="button" className="secondary-button" disabled={pack.summary.totalWorkouts === 0} onClick={handleCopyPrompt}>
              <Copy size={15} />
              {ax.copyPrompt}
            </button>
            <button type="button" className="text-button" disabled={pack.summary.totalWorkouts === 0} aria-expanded={showPrompt} onClick={() => setShowPrompt((value) => !value)}>
              {showPrompt ? ax.hidePrompt : ax.showPrompt}
            </button>
          </div>
          {packStatus && <p className="analysis-status" role="status">{packStatus}</p>}
          {showPrompt && pack.summary.totalWorkouts > 0 && (
            <textarea className="analysis-prompt" readOnly rows={6} aria-label={ax.promptLabel} value={promptText} onFocus={(event) => event.currentTarget.select()} />
          )}
          <p className="analysis-privacy">{ax.privacy}</p>
        </section>
        <div className="history-actions"><button className="secondary-button" onClick={() => downloadJson({ version: 1, history }, 'four-by-four-history.json')}><Download size={16} />{text.export}</button><button className="text-button danger" onClick={() => setConfirmClear(true)}><Trash2 size={15} />{text.clear}</button></div>
        {confirmClear && <div className="inline-confirm" role="alert"><p>{text.clearConfirm}</p><div><button className="secondary-button" onClick={() => setConfirmClear(false)}>{text.cancel}</button><button className="danger-button" onClick={() => { onClear(); setConfirmClear(false) }}>{text.clearAction}</button></div></div>}
      </>}
      <p className="notice-small">{text.notice}</p>
    </Modal>
  )
}
