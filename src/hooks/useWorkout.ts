import { useEffect, useReducer, useRef } from 'react'
import { BUILT_IN_STRENGTH_PROGRAMS, isRecord, NORWEGIAN_PROGRAM, type Program } from '../lib/programs'
import { readStored, writeStored } from '../lib/storage'
import { createStrengthSession, MAX_STRENGTH_MS, parseStrengthSession, reduceStrength, serializeStrength, settleStrength, strengthPosition, tickStrength, toStrengthRecord, type StrengthAction, type StrengthSession } from '../lib/strength'
import { addRecord, createSession, parseHistory, parseSession, pauseSession, resumeSession, sessionPosition, settleSession, skipStep, startSession, type Session, type WorkoutRecord } from '../lib/timer'

export interface WorkoutState {
  session: Session
  strength: StrengthSession
  active: 'interval' | 'strength'
  history: WorkoutRecord[]
  now: number
  restored: boolean
}

export type WorkoutAction =
  | { type: 'tick' | 'pause' | 'resume' | 'reset'; now: number }
  | { type: 'toggle'; now: number; id: string }
  | { type: 'skip'; now: number; resume: boolean }
  | { type: 'select'; now: number; program: Program; sessionId?: string | null }
  | { type: 'clearHistory' | 'dismissRestored'; now: number }
  // Strength commands are explicitly scoped: a stale UI cannot change the other engine.
  | { type: 'strength'; action: StrengthAction }

const busy = (session: { status: Session['status'] }) => session.status === 'running' || session.status === 'paused'

function withInterval(state: WorkoutState, session: Session): WorkoutState {
  const history = state.session.status !== 'completed' && session.status === 'completed' ? addRecord(state.history, session) : state.history
  return { ...state, session, history }
}

function withStrength(state: WorkoutState, strength: StrengthSession): WorkoutState {
  let history = state.history
  if (state.strength.status !== 'completed' && strength.status === 'completed') {
    const record = toStrengthRecord(strength)
    if (record && !history.some((item) => item.id === record.id)) {
      const evicted = history.length >= 100 ? history[history.length - 1] : null
      history = [record, ...history].slice(0, 100)
      if (strength.undo) strength = { ...strength, undo: { ...strength.undo, evicted } }
    }
  }
  return { ...state, strength, history }
}

/** Pure recovery, also used for reload/clock tests. IO belongs only to the hook. */
export function initialState(saved: unknown, wallNow: number): WorkoutState {
  const envelope = isRecord(saved) && saved.version === 1 ? saved : null
  const parsedInterval = parseSession(envelope?.session)
  const parsedStrength = parseStrengthSession(envelope?.strength)
  const active = envelope?.active === 'strength' && parsedStrength ? 'strength' : 'interval'
  let session = parsedInterval ?? createSession(NORWEGIAN_PROGRAM)
  let strength = parsedStrength ?? createStrengthSession(BUILT_IN_STRENGTH_PROGRAMS[0])
  // Include the saved clocks BEFORE dropping a conflicting, inactive running session.
  const now = Math.max(wallNow, session.anchorAt ?? 0, session.startedAt ?? 0, strength.anchorAt ?? 0, strength.startedAt ?? 0,
    ...strength.slots.flatMap((row) => row.map((slot) => slot.s === 'pending' ? 0 : slot.at)))
  if (active !== 'interval' && busy(session)) session = createSession(session.program)
  if (active !== 'strength' && busy(strength)) strength = createStrengthSession(strength.program)
  const state: WorkoutState = { session, strength, active, history: parseHistory(envelope?.history), now, restored: busy(active === 'interval' ? session : strength) }
  return active === 'interval' ? withInterval(state, settleSession(session, now)) : withStrength(state, tickStrength(strength, now))
}

/** One envelope, one owner. Session transients must never leak into a snapshot. */
export function serializeWorkout(state: Pick<WorkoutState, 'session' | 'strength' | 'history' | 'active'>) {
  return { version: 1, session: state.session, history: state.history, strength: serializeStrength(state.strength), active: state.active }
}

export function workoutReducer(previous: WorkoutState, action: WorkoutAction): WorkoutState {
  const now = Math.max(previous.now, action.type === 'strength' ? action.action.now : action.now)
  let state = { ...previous, now }
  if (action.type === 'strength') {
    const command = { ...action.action, now }
    if (state.active !== 'strength' || command.sessionId !== state.strength.id) return state
    // Observe cap completion even if reset/select immediately follows it. Otherwise
    // let the engine settle once, preserving the original natural-rest deadline.
    if (command.type !== 'start' && state.strength.status === 'running' && strengthPosition(state.strength, now).activeMs >= MAX_STRENGTH_MS) {
      state = withStrength(state, settleStrength(state.strength, now))
    }
    const before = state.strength
    const next = reduceStrength(before, command)
    state = withStrength(state, next)
    if (command.type === 'undo' && before.status === 'completed' && next.status === 'running' && before.undo) {
      let history = state.history.filter((record) => record.id !== before.id)
      const evicted = before.undo.evicted
      if (evicted && !history.some((record) => record.id === evicted.id)) history = [...history, evicted].slice(0, 100)
      state = { ...state, history }
    }
    if (command.type === 'recordSlot' && next !== before && next.slots !== before.slots && next.status === 'completed') {
      const record = toStrengthRecord(next)!
      // Editing a cleared completion must never resurrect it.
      if (state.history.some((item) => item.id === record.id)) state = { ...state, history: state.history.map((item) => item.id === record.id ? record : item) }
    }
    return state
  }
  switch (action.type) {
    case 'tick':
      return state.active === 'strength' ? withStrength(state, tickStrength(state.strength, now)) : withInterval(state, settleSession(state.session, now))
    case 'clearHistory': {
      state = state.active === 'strength' ? withStrength(state, settleStrength(state.strength, now)) : withInterval(state, settleSession(state.session, now))
      return { ...state, history: [], strength: state.strength.undo ? { ...state.strength, undo: null } : state.strength }
    }
    case 'dismissRestored': return { ...state, restored: false }
    case 'select': {
      if (state.active === 'strength' && (action.sessionId ?? null) !== state.strength.id) return state
      state = state.active === 'strength' ? withStrength(state, settleStrength(state.strength, now)) : withInterval(state, settleSession(state.session, now))
      const activeSession = state.active === 'strength' ? state.strength : state.session
      if (busy(activeSession)) return state
      const strength = state.strength.undo || state.strength.cooldownUntil !== null ? { ...state.strength, undo: null, cooldownUntil: null } : state.strength
      return action.program.kind === 'strength'
        ? { ...state, active: 'strength', strength: createStrengthSession(action.program) }
        : { ...state, active: 'interval', session: createSession(action.program), strength }
    }
  }
  // Keep the existing interval API, but never let it operate on a hidden strength workout.
  if (state.active !== 'interval') return state
  state = withInterval(state, settleSession(state.session, now))
  // Dispatch based on the pre-settlement status (e.g. a running toggle at the finish
  // boundary completes instead of immediately resetting the just-finished workout).
  let session = previous.session
  switch (action.type) {
    case 'toggle':
      if (session.status === 'idle') session = startSession(session, now, action.id)
      else if (session.status === 'running') session = pauseSession(session, now)
      else if (session.status === 'paused') session = resumeSession(session, now)
      else session = createSession(session.program)
      break
    case 'pause': session = pauseSession(session, now); break
    case 'resume': session = resumeSession(state.session, now); break
    case 'reset': session = createSession(session.program); break
    case 'skip':
      session = skipStep(session, now)
      if (action.resume) session = resumeSession(session, now)
      break
  }
  return withInterval(state, session)
}

export function useWorkout() {
  const [state, dispatch] = useReducer(workoutReducer, undefined, () => initialState(readStored('workout'), Date.now()))

  const { session, strength, history, active } = state
  useEffect(() => {
    // now/restored are display-only: ordinary ticks must not rewrite the history envelope.
    writeStored('workout', serializeWorkout({ session, strength, history, active }))
  }, [session, strength, history, active])

  const running = state.active === 'strength' ? state.strength.status === 'running' : state.session.status === 'running'
  useEffect(() => {
    if (!running) return
    const tick = () => dispatch({ type: 'tick', now: Date.now() })
    const interval = window.setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)
    window.addEventListener('pageshow', tick)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', tick)
      window.removeEventListener('pageshow', tick)
    }
  }, [running])

  // Undo expires on its own timer (ticks stop once completed). The delay is measured on the
  // effective clock; the dispatch carries the real wall clock so a backward jump can't push
  // the effective clock (and active/rest time) forward.
  const undo = state.strength.undo
  const strengthId = state.strength.id
  const nowRef = useRef(state.now)
  useEffect(() => { nowRef.current = state.now }, [state.now])
  useEffect(() => {
    if (!undo) return
    const timeout = window.setTimeout(() => dispatch({ type: 'strength', action: {
      type: 'expireUndo', sessionId: strengthId, expiresAt: undo.expiresAt, now: Date.now(),
    } }), Math.max(0, undo.expiresAt - nowRef.current))
    return () => window.clearTimeout(timeout)
  }, [undo, strengthId])

  return { ...state, position: sessionPosition(state.session, state.now), strengthPosition: strengthPosition(state.strength, state.now), dispatch }
}
