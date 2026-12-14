import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { Check, ChevronDown, ChevronUp, Info, MoreHorizontal, Pause, Play, RotateCcw, SkipForward, Volume2, VolumeX } from 'lucide-react'
import { useT } from '../i18n'
import { compactTime, estimatedStrengthMinutes, formatTime } from '../lib/programs'
import { newId } from '../lib/ids'
import { formatWeight } from '../lib/formatWeight'
import { convertWeight, MAX_WEIGHT, nextCursor, prefillSet, SET_COOLDOWN_MS, WEIGHT_STEP, type Cursor, type SetValues, type StrengthAction, type StrengthSession, type WeightUnit, type strengthPosition } from '../lib/strength'
import type { WorkoutRecord } from '../lib/timer'
import { FocusTimer } from './FocusTimer'
import { ExerciseLink } from './ExerciseLink'
import { ExerciseGuideSheet } from './ExerciseGuideSheet'
import { Modal } from './Modal'
import { SetEditor } from './SetEditor'
import { SetTable } from './SetTable'
import { SetLogSheet } from './SetLogSheet'

type Command = StrengthAction extends infer A ? A extends StrengthAction ? Omit<A, 'sessionId' | 'now'> : never : never

export function StrengthCard({ session, position, history, unit, now, sound, wakeWarning, onSound, onPrograms, onAction }: {
  session: StrengthSession; position: ReturnType<typeof strengthPosition>; history: WorkoutRecord[]; unit: WeightUnit; now: number
  sound: boolean; wakeWarning: boolean; onSound: () => void; onPrograms: () => void; onAction: (action: StrengthAction) => void
}) {
  const text = useT()
  const tx = text.strength
  const idle = session.status === 'idle'
  const complete = session.status === 'completed'
  const paused = session.status === 'paused'
  const busy = !idle && !complete
  const screen = idle ? 'idle' : complete ? 'done' : session.phase
  const { cursor, program } = session
  const exercise = program.exercises[cursor.exercise]
  const slots = session.slots[cursor.exercise]
  const pending = slots[cursor.set].s === 'pending'
  const prefill = prefillSet(session, cursor, history, unit)
  // The component survives start/reset for keyboard focus. Drafts never cross sessions or units.
  const [drafts, setDrafts] = useState<Record<string, SetValues>>({})
  const slotKey = (set: number) => `${session.id}:${unit}:${cursor.exercise}:${set}`
  const draftKey = slotKey(cursor.set)
  const values = drafts[draftKey] ?? prefill
  const setValues = ({ reps, weight, unit }: SetValues) => setDrafts((previous) => ({ ...previous, [draftKey]: { reps, weight, unit } }))
  const [draftSessionId, setDraftSessionId] = useState(session.id)
  if (draftSessionId !== session.id) {
    setDraftSessionId(session.id)
    setDrafts({})
  }
  const [sheet, setSheet] = useState<'weight' | 'reps' | 'menu' | 'reset' | 'finishEarly' | 'log' | null>(null)
  const [guideIndex, setGuideIndex] = useState<number | null>(null)
  const guideExercise = guideIndex === null ? undefined : program.exercises[guideIndex]
  const guideOpener = useRef<HTMLButtonElement | null>(null)
  const guideButton = (index: number, name: string) => <button type="button" className="icon-button guide-button" aria-label={tx.guide.open(name)} aria-haspopup="dialog"
    onClick={(event) => { guideOpener.current = event.currentTarget; setGuideIndex(index) }}><Info size={20} /></button>
  const [logEdit, setLogEdit] = useState<Cursor | null>(null)
  const [logFromMenu, setLogFromMenu] = useState(false)
  const openLog = (slot: Cursor | null, fromMenu = false) => {
    setLogEdit(slot)
    setLogFromMenu(fromMenu)
    setSheet('log')
  }
  const [wasRunning, setWasRunning] = useState(false)
  if ((idle || (complete && sheet !== 'log')) && sheet !== null) setSheet(null)
  const container = useRef<HTMLElement>(null)
  const more = useRef<HTMLButtonElement>(null)
  const keyboardFocus = useRef(false)
  const previousScreen = useRef(screen)
  useLayoutEffect(() => {
    if (previousScreen.current !== screen && keyboardFocus.current && !document.querySelector('dialog[open]')) {
      container.current?.querySelector<HTMLButtonElement>('[data-primary-action]')?.focus({ preventScroll: true })
    }
    previousScreen.current = screen
  }, [screen])
  const undoButton = useRef<HTMLButtonElement>(null)
  const previousUndo = useRef(session.undo)
  const previousUndoButton = useRef<HTMLButtonElement | null>(null)
  const undoHadFocus = useRef(false)
  const undoRequested = useRef(false)
  useLayoutEffect(() => {
    // Only repair body focus lost from the toast, not a removed pointer-focused rest control.
    if (previousUndo.current && !session.undo && !sheet && !document.querySelector('dialog[open]')
      && (document.activeElement === previousUndoButton.current
        || (document.activeElement === document.body && (undoHadFocus.current || undoRequested.current)))) {
      container.current?.querySelector<HTMLButtonElement>('[data-primary-action]')?.focus({ preventScroll: true })
    }
    if (!session.undo) undoHadFocus.current = false
    previousUndo.current = session.undo
    previousUndoButton.current = undoButton.current
  }, [session.undo, sheet])

  const total = session.slots.flat().length
  const done = session.slots.flat().filter((slot) => slot.s === 'done')
  const pendingCount = session.slots.flat().filter((slot) => slot.s === 'pending').length
  const primaryAction = idle ? 'start' : complete ? 'reset' : screen === 'rest' ? 'skipRest'
    : paused ? 'resume' : !pending ? 'goTo' : pendingCount === 1 ? 'logFinish' : 'logSet'
  // UI actions can change meaning without changing their DOM location (even on completion).
  // Use a monotonic clock, not workout time; keep focus and appearance during the lock.
  const previousAction = useRef(primaryAction)
  const [primaryLockUntil, setPrimaryLockUntil] = useState(0)
  const primaryLocked = primaryLockUntil > 0
  useLayoutEffect(() => {
    const changed = previousAction.current !== primaryAction
    previousAction.current = primaryAction
    if (undoRequested.current) {
      // Undo is a separate control, not a second tap on the changing primary action.
      undoRequested.current = false
      setPrimaryLockUntil(0)
    } else if (changed) setPrimaryLockUntil(performance.now() + SET_COOLDOWN_MS)
  }, [primaryAction, session.undo])
  useEffect(() => {
    if (!primaryLockUntil) return
    const timeout = window.setTimeout(() => setPrimaryLockUntil(0), Math.max(0, primaryLockUntil - performance.now()))
    return () => window.clearTimeout(timeout)
  }, [primaryLockUntil])
  const cooling = screen === 'set' && !paused && pending && session.cooldownUntil !== null && now < session.cooldownUntil
  const send = (command: Command) => onAction({ ...command, sessionId: session.id, now: Date.now() })
  const runPrimary = () => {
    if (performance.now() < primaryLockUntil || cooling) return
    if (primaryAction === 'start') send({ type: 'start', id: newId('strength-') })
    else if (primaryAction === 'reset' || primaryAction === 'resume' || primaryAction === 'skipRest') send({ type: primaryAction })
    else if (primaryAction === 'goTo') {
      const next = nextCursor(session.slots, cursor)
      if (next) send({ type: 'goTo', exercise: next.exercise })
    } else send({ type: 'logSet', expect: cursor, values })
  }
  const confirm = (action: 'reset' | 'finishEarly') => {
    setWasRunning(session.status === 'running')
    if (session.status === 'running') send({ type: 'pause' })
    setSheet(action)
  }
  const closeSheet = () => {
    if ((sheet === 'reset' || sheet === 'finishEarly') && wasRunning) send({ type: 'resume' })
    setSheet(null)
  }
  const weightText = (weight: number | null, load = exercise.load, weightUnit: WeightUnit = unit, withUnit = true): string =>
    formatWeight(weight, load, withUnit ? weightUnit : '', tx.bodyweight)
  const previous = prefill.previous
  const converted = previous && previous.unit !== unit && !(exercise.load === 'added' && previous.weight === 0)
    ? convertWeight(previous.weight, previous.unit, unit) : null
  const logLabel = paused ? text.timer.resume : !pending ? tx.nextPending : pendingCount === 1 ? tx.logFinish
    : exercise.restSeconds === 0 ? tx.log : tx.logRest(compactTime(formatTime(exercise.restSeconds)))
  const undoExercise = session.undo ? program.exercises[session.undo.slot.exercise].name : ''
  const undoText = session.undo ? `${undoExercise} ${(session.slots[session.undo.slot.exercise][session.undo.slot.set].s === 'skipped' ? tx.skippedSet : tx.loggedSet)(session.undo.slot.set + 1)}` : ''
  const undo = <div className="strength-undo-space">
    {session.undo && <div className="strength-undo-toast">
      <span>{undoText}</span>
      <button ref={undoButton} aria-label={tx.undoSet(undoExercise, session.undo.slot.set + 1)} onClick={() => { undoRequested.current = true; send({ type: 'undo' }) }}>{tx.undo}</button>
    </div>}
  </div>
  const controls = <PrimaryControls paused={paused} rest={screen === 'rest'} label={screen === 'rest' ? tx.skipRest : logLabel}
    locked={primaryLocked || cooling} onPrimary={runPrimary} onToggle={() => send({ type: paused ? 'resume' : 'pause' })}
    more={more} screen={screen} menuOpen={sheet === 'menu'} onMenu={() => setSheet('menu')} />

  // lastRestEnded is a durable engine event, not a durable screen-reader prefix.
  const previousView = useRef({ screen, seq: session.lastRestEnded?.seq ?? 0, id: session.id })
  const [announceRestEnded, setAnnounceRestEnded] = useState(false)
  useLayoutEffect(() => {
    const before = previousView.current
    const event = session.lastRestEnded
    setAnnounceRestEnded(before.id === session.id && before.screen === 'rest' && screen === 'set'
      && !!event && event.seq > before.seq && (event.cause === 'expired' || event.cause === 'skipped'))
    previousView.current = { screen, seq: event?.seq ?? 0, id: session.id }
  }, [screen, session.id, session.lastRestEnded, cursor.exercise, cursor.set, paused])
  const previousDisabled = paused || screen === 'rest' || cursor.exercise === 0
  const nextDisabled = paused || screen === 'rest' || cursor.exercise === program.exercises.length - 1
  const status = complete ? tx.done : paused ? text.timer.statusPaused : screen === 'rest' ? tx.restDuration(compactTime(formatTime(session.rest!.totalMs / 1000)))
    : busy ? announceRestEnded ? tx.restEnded(exercise.name, cursor.set + 1) : tx.setStatus(exercise.name, cursor.set + 1) : text.timer.statusIdle

  return <section ref={container} className={`timer-card strength-card strength-${screen} ${screen === 'rest' ? 'phase-recovery' : screen === 'set' ? 'phase-work' : complete ? 'timer-complete' : ''} ${wakeWarning ? 'has-wake-warning' : ''}`} aria-label={tx.region}
    onPointerDownCapture={() => { keyboardFocus.current = false }}
    onKeyDownCapture={(event) => { if (['Tab', 'Enter', ' '].includes(event.key)) keyboardFocus.current = true }}
    onFocusCapture={(event) => {
      undoHadFocus.current = event.target === undoButton.current
      if (event.target.matches(':focus-visible')) keyboardFocus.current = true
    }}
    onBlurCapture={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) keyboardFocus.current = false
      if (event.relatedTarget) undoHadFocus.current = false
    }}>
    <div className="timer-toolbar strength-toolbar">
      {busy ? <>
        <strong><span className="sr-only">{tx.exerciseContext} </span>{cursor.exercise + 1}/{program.exercises.length}</strong>
        <div className="exercise-navigation">
          <button className="icon-button" aria-label={tx.previousExercise} aria-disabled={previousDisabled} onClick={() => { if (!previousDisabled) send({ type: 'goTo', exercise: cursor.exercise - 1 }) }}><ChevronUp size={22} /></button>
          <button className="icon-button" aria-label={tx.nextExercise} aria-disabled={nextDisabled} onClick={() => { if (!nextDisabled) send({ type: 'goTo', exercise: cursor.exercise + 1 }) }}><ChevronDown size={22} /></button>
        </div>
      </> : <button className="program-picker" aria-label={text.timer.changeProgram(program.name)} onClick={onPrograms}><strong>{program.name}<ChevronDown size={18} /></strong></button>}
      <button className="icon-button timer-sound" aria-label={sound ? text.timer.soundOff : text.timer.soundOn} aria-pressed={sound} onClick={onSound}>{sound ? <Volume2 size={20} /> : <VolumeX size={20} />}</button>
    </div>
    {idle && <>
      <h2 className="strength-summary">{tx.summary(program.exercises.length, total, estimatedStrengthMinutes(program))}</h2>
      <ExerciseList>{program.exercises.map((item, index) => {
        const previous = prefillSet(session, { exercise: index, set: 0 }, history, unit).previous
        return <li key={item.id}><div className="strength-exercise-text"><strong title={item.name}><ExerciseLink name={item.name} iconSize={13} /></strong><span>{tx.prescription(item.sets, item.reps.min, item.reps.max)}{previous && previous.weight !== null && <> · {tx.previous(weightText(previous.weight, item.load, previous.unit))}</>}</span></div>{guideButton(index, item.name)}</li>
      })}</ExerciseList>
      {wakeWarning && <p className="timer-warning">{text.timer.wakeWarning}</p>}
      <button className="start-button strength-start" data-primary-action aria-disabled={primaryLocked || undefined} onClick={runPrimary}><Play size={21} fill="currentColor" />{text.timer.start}</button>
    </>}
    {screen === 'set' && <>
      <div className="strength-set-details">
        <div className="strength-exercise-heading">
          <div className="strength-exercise-title"><h2 title={exercise.name}>{exercise.name}</h2>{guideButton(cursor.exercise, exercise.name)}</div>
          <p>{tx.prescription(exercise.sets, exercise.reps.min, exercise.reps.max)} · {tx.restDuration(compactTime(formatTime(exercise.restSeconds)))} · {tx.load[exercise.load]}{exercise.side && ` · ${tx.side}`}</p>
        </div>
        <SetTable slots={slots} current={cursor.set} target={tx.repsRange(exercise.reps.min, exercise.reps.max)}
          plannedWeights={slots.map((_, set) => weightText((drafts[slotKey(set)] ?? prefillSet(session, { ...cursor, set }, history, unit)).weight))}
          load={exercise.load} onEdit={(set) => openLog({ exercise: cursor.exercise, set })} />
      </div>
      {pending ? <div className="set-inputs">
        <InputCard label={tx.weight} value={weightText(values.weight, exercise.load, unit, false)} unit={unit}
          textValue={values.weight === null || (values.weight === 0 && exercise.load === 'added')} disabled={paused}
          onEdit={() => setSheet('weight')} minusDisabled={values.weight === null || values.weight <= 0}
          plusDisabled={values.weight !== null && values.weight >= MAX_WEIGHT[unit]}
          onStep={(direction) => setValues({ ...values, weight: Math.round(Math.min(MAX_WEIGHT[unit], Math.max(0, (values.weight ?? 0) + direction * WEIGHT_STEP[unit])) * 100) / 100 })} />
        <InputCard label={tx.reps} value={String(values.reps)} unit={tx.repUnit} anchor disabled={paused}
          onEdit={() => setSheet('reps')} minusDisabled={values.reps <= 1} plusDisabled={values.reps >= 100}
          onStep={(direction) => setValues({ ...values, reps: Math.min(100, Math.max(1, values.reps + direction)) })} />
      </div> : <div className="set-inputs finished-exercise"><Check size={36} /><p>{tx.exerciseDone}</p></div>}
      <p className="strength-previous">{previous ? tx.previous(`${weightText(previous.weight, exercise.load, previous.unit)} × ${previous.reps}`) + (converted !== null ? tx.converted(weightText(converted)) : '') : tx.noPrevious}</p>
      {undo}
      {controls}
    </>}
    {screen === 'rest' && <RestPanel session={session} remainingSeconds={position.remainingSeconds} onAction={send}
      next={tx.next(session.rest?.exercise !== cursor.exercise ? exercise.name : '', cursor.set + 1, exercise.sets,
        `${prefill.weight === null ? '' : `${weightText(prefill.weight)} × `}${tx.repsRange(exercise.reps.min, exercise.reps.max)}`)}>
      {undo}
      {controls}
    </RestPanel>}
    {complete && <CompletionPanel activeMs={position.activeMs} total={total} done={done.length} reps={done.reduce((sum, slot) => sum + slot.reps, 0)} locked={primaryLocked} onReset={runPrimary} onViewLog={() => openLog(null)}>{undo}</CompletionPanel>}
    <p className="sr-only" role="status">{undoText ? `${undoText}. ${status}` : status}</p>
    {guideExercise && <ExerciseGuideSheet exercise={guideExercise} programId={program.id} returnFocusTo={guideOpener} onClose={() => setGuideIndex(null)} />}
    {sheet === 'log' && <SetLogSheet session={session} history={history} unit={unit} initialEdit={logEdit} returnFocusTo={logFromMenu ? more : undefined}
      onSave={(slot, values) => send({ type: 'recordSlot', slot, values, weightUnit: unit })} onClose={closeSheet} />}
    {(sheet === 'weight' || sheet === 'reps') && <SetEditor field={sheet} values={values} onSave={(value) => { setValues(value); setSheet(null) }} onClose={closeSheet} />}
    {sheet === 'menu' && <Modal className="strength-modal" key="menu" title={tx.more} onClose={closeSheet} returnFocusTo={more}>
      <div className="strength-menu" role="menu" aria-label={tx.more} onKeyDown={(event) => {
        const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)'))
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
        const target = event.key === 'ArrowDown' ? (index + 1) % buttons.length : event.key === 'ArrowUp' ? (index - 1 + buttons.length) % buttons.length : event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : -1
        if (target >= 0) { event.preventDefault(); buttons[target]?.focus() }
      }}>
        <button role="menuitem" onClick={() => openLog(null, true)}>{tx.viewLog}</button>
        {screen === 'set' && pending && <button role="menuitem" disabled={paused} onClick={() => { send({ type: 'skipSet', expect: cursor }); setSheet(null) }}>{tx.skipSet}</button>}
        <button role="menuitem" onClick={() => confirm('finishEarly')}>{tx.finish}</button>
        <button role="menuitem" onClick={() => confirm('reset')}>{text.timer.restart}</button>
      </div>
    </Modal>}
    {(sheet === 'reset' || sheet === 'finishEarly') && <Modal className="strength-modal" key="confirm" title={sheet === 'reset' ? text.confirm.resetTitle : tx.finishTitle} subtitle={text.confirm.paused} onClose={closeSheet} returnFocusTo={more}>
      <p className="confirmation-copy">{sheet === 'reset' ? text.confirm.resetBody : tx.finishBody}</p>
      <div className="confirmation-actions">
        <button className="secondary-button" onClick={closeSheet}>{wasRunning ? text.confirm.keepGoing : text.confirm.cancel}</button>
        <button className="primary-button" onClick={() => { send({ type: sheet }); setSheet(null) }}>{sheet === 'reset' ? text.confirm.reset : tx.finish}</button>
      </div>
    </Modal>}
  </section>
}

function ExerciseList({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLUListElement>(null)
  const [scrolls, setScrolls] = useState(false)
  useLayoutEffect(() => {
    const list = ref.current!
    const measure = () => setScrolls(list.scrollHeight > list.clientHeight)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(list)
    Array.from(list.children).forEach((child) => observer.observe(child))
    return () => observer.disconnect()
  }, [])
  return <ul ref={ref} className="strength-exercises" tabIndex={scrolls ? 0 : undefined} aria-label={useT().strength.exerciseList}>{children}</ul>
}

function PrimaryControls({ paused, rest, label, locked, onPrimary, onToggle, more, screen, menuOpen, onMenu }: {
  paused: boolean; rest: boolean; label: string; locked: boolean; onPrimary: () => void; onToggle: () => void
  more: RefObject<HTMLButtonElement | null>; screen: string; menuOpen: boolean; onMenu: () => void
}) {
  const text = useT()
  return <div className="timer-controls strength-controls">
    <button className="icon-button secondary-control" aria-label={paused ? text.timer.resume : text.timer.pause} onClick={onToggle}>{paused ? <Play size={21} /> : <Pause size={21} />}</button>
    <button className="start-button" data-primary-action aria-disabled={locked || undefined} onClick={onPrimary}>
      {rest ? <SkipForward size={20} /> : paused ? <Play size={20} /> : <Check size={20} />}<span>{label}</span>
    </button>
    <button key={screen} ref={more} className="icon-button secondary-control" aria-label={text.strength.more} aria-haspopup="dialog" aria-expanded={menuOpen} onClick={onMenu}><MoreHorizontal size={22} /></button>
  </div>
}

function RestPanel({ session, remainingSeconds, next, onAction, children }: {
  session: StrengthSession; remainingSeconds: number; next: string; onAction: (action: Command) => void; children: ReactNode
}) {
  const tx = useT().strength
  const slots = session.slots[session.rest!.exercise]
  const atLimit = session.rest!.totalMs >= 600000
  return <>
    <div className="stage-panel">
      <h2 className="sr-only">{tx.rest}</h2>
      <FocusTimer text={compactTime(formatTime(remainingSeconds))} label={tx.restRemaining} />
      <div className="stage-segments" aria-hidden="true">{slots.map((slot, index) => <span key={index}><i style={{ width: slot.s !== 'pending' ? '100%' : '0%' }} /></span>)}</div>
    </div>
    <p className="timer-next strength-next">{next}</p>
    <div className="rest-adjust">
      <button onClick={() => onAction({ type: 'adjustRest', deltaSeconds: -15 })}>{tx.minusRest}</button>
      <button aria-disabled={atLimit} onClick={() => { if (!atLimit) onAction({ type: 'adjustRest', deltaSeconds: 15 }) }}>{tx.plusRest}</button>
    </div>
    {children}
  </>
}

function CompletionPanel({ activeMs, total, done, reps, locked, onReset, onViewLog, children }: {
  activeMs: number; total: number; done: number; reps: number; locked: boolean; onReset: () => void; onViewLog: () => void; children: ReactNode
}) {
  const text = useT()
  const tx = text.strength
  return <>
    <div className="strength-completion"><span className="completion-check"><Check size={44} /></span><h2>{tx.done}</h2></div>
    <dl className="strength-totals">
      <div><dt>{tx.totalTime}</dt><dd>{formatTime(activeMs / 1000)}</dd></div>
      <div><dt>{tx.totalSets}</dt><dd>{done}/{total}</dd></div>
      <div><dt>{tx.totalReps}</dt><dd>{reps}</dd></div>
    </dl>
    <button className="secondary-button strength-view-log" onClick={onViewLog}>{tx.editLog}</button>
    {children}
    <button className="start-button" data-primary-action aria-disabled={locked || undefined} onClick={onReset}><RotateCcw size={21} />{text.timer.again}</button>
  </>
}

function InputCard({ label, value, unit, anchor = false, textValue = false, disabled, minusDisabled, plusDisabled, onEdit, onStep }: {
  label: string; value: string; unit: string; anchor?: boolean; textValue?: boolean; disabled: boolean; minusDisabled: boolean; plusDisabled: boolean; onEdit: () => void; onStep: (direction: -1 | 1) => void
}) {
  const text = useT().strength
  const ems = [...value].reduce((sum, char) => sum + (char === '.' ? .27 : char === '+' || char === '−' ? .5 : .55), 0)
  const accessibleValue = value === '—' ? text.notSet : textValue ? value : `${value} ${unit}`
  return <div className="set-input-card" style={{ '--number-ems': ems } as CSSProperties}>
    <span className="set-input-label">{label}</span>
    <button className={`set-value ${textValue ? 'text-value' : ''}`} data-fill-anchor={anchor ? '' : undefined}
      aria-label={`${label}: ${accessibleValue}`} aria-haspopup="dialog" disabled={disabled} onClick={onEdit}>
      {textValue ? value : [...value].map((char, index) => <span key={index} style={{ width: `${char === '.' ? .27 : char === '+' ? .5 : .55}em` }}>{char}</span>)}
    </button>
    <span className="set-input-unit">{unit}</span>
    <div className="set-steppers">
      <button aria-label={text.decrease(label)} aria-disabled={disabled || minusDisabled} onClick={() => { if (!disabled && !minusDisabled) onStep(-1) }}>−</button>
      <button aria-label={text.increase(label)} aria-disabled={disabled || plusDisabled} onClick={() => { if (!disabled && !plusDisabled) onStep(1) }}>+</button>
    </div>
  </div>
}
