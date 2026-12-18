import { useEffect, useRef, useState } from 'react'
import { Heart, Languages, Monitor, Paintbrush, RotateCcw, Volume2, Weight } from 'lucide-react'
import { DICTIONARIES, useT } from '../i18n'
import { DEFAULT_PREFERENCES, heartRateRange, isDefaultPreferences, maximumHeartRate, parseProfile, type HeartProfile, type Preferences } from '../lib/storage'
import { Modal } from './Modal'

function parseHeartDraft(method: 'age' | 'manual', raw: string): HeartProfile | null {
  const trimmed = raw.trim()
  if (!trimmed || !/^\d+$/.test(trimmed)) return null
  return parseProfile({ method, value: Number(trimmed) })
}

export function SettingsDialog({ preferences, storageAvailable, onChange, onReset, onClose }: {
  preferences: Preferences
  storageAvailable: boolean
  onChange: (patch: Partial<Preferences>) => void
  onReset: () => void
  onClose: () => void
}) {
  const all = useT()
  const text = all.settings
  const [method, setMethod] = useState<'age' | 'manual'>(preferences.profile?.method ?? 'age')
  const [age, setAge] = useState(preferences.profile?.method === 'age' ? String(preferences.profile.value) : '')
  const [manual, setManual] = useState(preferences.profile?.method === 'manual' ? String(preferences.profile.value) : '')
  const [error, setError] = useState<'age' | 'manual' | ''>('')
  const [confirmReset, setConfirmReset] = useState(false)
  const [status, setStatus] = useState('')
  const resetButton = useRef<HTMLButtonElement>(null)
  const cancelResetButton = useRef<HTMLButtonElement>(null)
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (confirmReset) cancelResetButton.current?.focus({ preventScroll: true })
  }, [confirmReset])

  const input = method === 'age' ? age : manual
  const parsedInput = parseHeartDraft(method, input)
  const previewProfile = parsedInput ?? preferences.profile
  const target = previewProfile ? heartRateRange(previewProfile, { min: 85, max: 95 }) : null
  const atDefault = isDefaultPreferences(preferences) && !age.trim() && !manual.trim()
  const errorMessage = error === 'age' ? text.ageError : error === 'manual' ? text.manualError : ''

  const handleMethodChange = (next: 'age' | 'manual') => {
    setMethod(next)
    setError('')
    const nextDraft = next === 'age' ? age : manual
    const nextProfile = parseHeartDraft(next, nextDraft)
    if (nextProfile) onChange({ profile: nextProfile })
  }

  const handleHeartInputChange = (value: string) => {
    if (method === 'age') setAge(value)
    else setManual(value)
    setError('')
    setStatus('')
    const nextProfile = parseHeartDraft(method, value)
    if (nextProfile) onChange({ profile: nextProfile })
  }

  const handleHeartInputBlur = () => {
    if (input.trim() && !parseHeartDraft(method, input)) setError(method)
  }

  const handleClearProfile = () => {
    setAge('')
    setManual('')
    setError('')
    onChange({ profile: null })
    setStatus(text.clearedProfile)
  }

  const handleCancelReset = () => {
    setConfirmReset(false)
    resetButton.current?.focus({ preventScroll: true })
  }

  const handleConfirmReset = () => {
    onReset()
    setMethod('age')
    setAge('')
    setManual('')
    setError('')
    setConfirmReset(false)
    setStatus(DICTIONARIES[DEFAULT_PREFERENCES.language].settings.resetDone)
    container.current?.closest('dialog')?.querySelector<HTMLButtonElement>('.modal-heading > .icon-button')?.focus({ preventScroll: true })
  }

  return (
    <Modal title={text.title} subtitle={text.subtitle} onClose={onClose}>
      <div ref={container} className="settings-form">
        {!storageAvailable && <p className="form-error" role="alert">{all.app.storageWarning}</p>}
        <h3 className="form-section-title"><Languages size={17} /> {text.language}</h3>
        <div className="segmented-control">{([['ko', '한국어'], ['en', 'English']] as const).map(([value, label]) => (
          <button key={value} type="button" lang={value} aria-pressed={preferences.language === value} className={preferences.language === value ? 'selected' : ''} onClick={() => { setStatus(''); onChange({ language: value }) }}>{label}</button>
        ))}</div>
        <h3 className="form-section-title"><Weight size={17} /> {text.weightUnit}</h3>
        <div className="segmented-control" role="group" aria-label={text.weightUnit}>{(['kg', 'lb'] as const).map((value) => (
          <button key={value} type="button" aria-pressed={preferences.weightUnit === value} className={preferences.weightUnit === value ? 'selected' : ''} onClick={() => { setStatus(''); onChange({ weightUnit: value }) }}>{value}</button>
        ))}</div>
        <h3 className="form-section-title"><Heart size={17} /> {text.heartSection}</h3>
        <div className="segmented-control">
          <button type="button" aria-pressed={method === 'age'} className={method === 'age' ? 'selected' : ''} onClick={() => handleMethodChange('age')}>{text.byAge}</button>
          <button type="button" aria-pressed={method === 'manual'} className={method === 'manual' ? 'selected' : ''} onClick={() => handleMethodChange('manual')}>{text.byManual}</button>
        </div>
        <label className="field-label" htmlFor="heart-value">{method === 'age' ? text.ageLabel : text.manualLabel}</label>
        <div className="input-with-unit">
          <input
            id="heart-value"
            type="number"
            inputMode="numeric"
            min={method === 'age' ? 18 : 80}
            max={method === 'age' ? 100 : 240}
            step="1"
            value={input}
            placeholder={method === 'age' ? text.agePlaceholder : text.manualPlaceholder}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'heart-input-help heart-input-error' : 'heart-input-help'}
            onChange={(event) => handleHeartInputChange(event.target.value)}
            onBlur={handleHeartInputBlur}
          />
          <span>{method === 'age' ? text.ageUnit : 'bpm'}</span>
        </div>
        <p id="heart-input-help" className="field-help">{method === 'age' ? text.ageHelp : text.manualHelp}</p>
        {errorMessage && <p id="heart-input-error" className="form-error" role="alert">{errorMessage}</p>}
        {previewProfile && target && <div className="heart-preview"><span>{previewProfile.method === 'age' ? text.estimated : ''}{text.maxHeartRate} <strong>{maximumHeartRate(previewProfile)} bpm</strong></span><span>{text.workTarget}</span><strong className="preview-value">{target.min}–{target.max} <small>bpm</small></strong></div>}
        {(preferences.profile || age.trim() || manual.trim()) && <button type="button" className="text-button clear-profile" onClick={handleClearProfile}>{text.clearProfile}</button>}
        <h3 className="form-section-title"><Paintbrush size={17} /> {text.fillSection}</h3>
        <div className="segmented-control">{([['sweep', text.fillSweep], ['circle', text.fillCircle]] as const).map(([value, label]) => (
          <button key={value} type="button" aria-pressed={preferences.fill === value} className={preferences.fill === value ? 'selected' : ''} onClick={() => { setStatus(''); onChange({ fill: value }) }}>{label}</button>
        ))}</div>
        <p className="field-help">{text.fillHelp}</p>
        <div className="settings-toggles">
          <label className="toggle-row"><span><Volume2 size={18} /><span><strong>{text.sound}</strong><small>{text.soundHelp}</small></span></span><input type="checkbox" role="switch" checked={preferences.sound} onChange={(event) => { setStatus(''); onChange({ sound: event.target.checked }) }} /><i className="switch-ui" aria-hidden="true" /></label>
          <label className="toggle-row"><span><Monitor size={18} /><span><strong>{text.keepAwake}</strong><small>{text.keepAwakeHelp}</small></span></span><input type="checkbox" role="switch" checked={preferences.keepAwake} onChange={(event) => { setStatus(''); onChange({ keepAwake: event.target.checked }) }} /><i className="switch-ui" aria-hidden="true" /></label>
        </div>
        <p className="notice-small">{text.notice}</p>
        {status && <p className="settings-status" role="status">{status}</p>}
        <div className="settings-actions">
          <button ref={resetButton} type="button" className="text-button danger" disabled={atDefault} onClick={() => setConfirmReset(true)}>
            <RotateCcw size={15} />
            {text.reset}
          </button>
        </div>
        {confirmReset && <div className="inline-confirm" role="alert">
          <p>{text.resetConfirm}</p>
          <div>
            <button ref={cancelResetButton} type="button" className="secondary-button" onClick={handleCancelReset}>{text.cancel}</button>
            <button type="button" className="danger-button" onClick={handleConfirmReset}>{text.resetAction}</button>
          </div>
        </div>}
      </div>
    </Modal>
  )
}
