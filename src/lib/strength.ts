import { boundedInteger, boundedText, isRecord, parseProgram, validId, type StrengthExercise, type StrengthProgram } from './programs'
import type { SessionStatus, WorkoutRecord } from './timer'

export type WeightUnit = 'kg' | 'lb'
export type SetValues = { reps: number; weight: number | null; unit: WeightUnit }
export type RecordSlot = { s: 'pending' } | { s: 'skipped' } | ({ s: 'done' } & SetValues)
export type SetEntry = { s: 'pending' } | { s: 'skipped'; at: number } | ({ s: 'done'; at: number } & SetValues)
export type Cursor = { exercise: number; set: number }
export type StrengthEnded = 'all' | 'partial' | 'early'
export interface StrengthRecord {
  kind: 'strength'
  id: string
  programId: string
  lineage: string
  programName: string
  startedAt: number
  finishedAt: number
  activeSeconds: number
  ended: StrengthEnded
  exercises: { id: string; name: string; load: StrengthExercise['load']; side?: StrengthExercise['side']; slots: RecordSlot[] }[]
}
export interface StrengthSession {
  version: 1
  kind: 'strength'
  program: StrengthProgram
  id: string | null
  status: SessionStatus
  cursor: Cursor
  phase: 'set' | 'rest'
  slots: SetEntry[][]
  rest: { exercise: number; totalMs: number; elapsedMs: number } | null
  activeMs: number
  anchorAt: number | null
  startedAt: number | null
  finishedAt: number | null
  ended: StrengthEnded | null
  undo: {
    slot: Cursor
    before: Pick<StrengthSession, 'cursor' | 'phase' | 'rest'>
    evicted: WorkoutRecord | null
    expiresAt: number
  } | null
  cooldownUntil: number | null
  lastRestEnded: { seq: number; cause: 'expired' | 'skipped' | 'adjusted' | 'undo' | 'finished'; endedAt: number } | null
}
export const MAX_STRENGTH_MS = 12 * 60 * 60 * 1000
export const SET_COOLDOWN_MS = 600
export const MAX_WEIGHT: Readonly<Record<WeightUnit, number>> = { kg: 500, lb: 1100 }
export const WEIGHT_STEP: Readonly<Record<WeightUnit, number>> = { kg: 2.5, lb: 5 }
export const UNDO_MS = 5000

export type StrengthAction = { sessionId: string | null; now: number } & (
  | { type: 'start'; id: string }
  | { type: 'logSet'; expect: Cursor; values: SetValues }
  | { type: 'skipSet'; expect: Cursor }
  | { type: 'undo' | 'skipRest' | 'pause' | 'resume' | 'finishEarly' | 'reset' }
  | { type: 'recordSlot'; slot: Cursor; values: SetValues; weightUnit: WeightUnit }
  | { type: 'goTo'; exercise: number }
  | { type: 'adjustRest'; deltaSeconds: -15 | 15 }
  | { type: 'expireUndo'; expiresAt: number }
  | { type: 'select'; program: StrengthProgram }
)

export function createStrengthSession(program: StrengthProgram): StrengthSession {
  return {
    version: 1, kind: 'strength', program, id: null, status: 'idle', cursor: { exercise: 0, set: 0 }, phase: 'set',
    slots: program.exercises.map((exercise) => Array.from({ length: exercise.sets }, () => ({ s: 'pending' }))),
    rest: null, activeMs: 0, anchorAt: null, startedAt: null, finishedAt: null, ended: null,
    undo: null, cooldownUntil: null, lastRestEnded: null,
  }
}

/** Shared by live sessions, historical records, edits and both parsers. */
export function classify(slots: readonly (readonly { s: RecordSlot['s'] }[])[]): StrengthEnded {
  if (slots.some((row) => row.some((slot) => slot.s === 'pending'))) return 'early'
  return slots.some((row) => row.some((slot) => slot.s === 'skipped')) ? 'partial' : 'all'
}

export function nextCursor(slots: readonly (readonly { s: RecordSlot['s'] }[])[], from: Cursor): Cursor | null {
  const cursors = slots.flatMap((row, exercise) => row.map((_, set) => ({ exercise, set })))
  const start = cursors.findIndex((cursor) => sameCursor(cursor, from))
  for (let offset = 1; offset <= cursors.length; offset++) {
    const cursor = cursors[(start + offset) % cursors.length]
    if (slots[cursor.exercise][cursor.set].s === 'pending') return cursor
  }
  return null
}

function sameCursor(a: Cursor, b: Cursor): boolean { return a.exercise === b.exercise && a.set === b.set }
function validCursor(cursor: Cursor, slots: SetEntry[][]): boolean {
  return boundedInteger(cursor.exercise, 0, slots.length - 1) && boundedInteger(cursor.set, 0, slots[cursor.exercise].length - 1)
}
export function validSetValues(value: unknown): value is SetValues {
  if (!isRecord(value) || !boundedInteger(value.reps, 1, 100) || (value.unit !== 'kg' && value.unit !== 'lb')) return false
  return value.weight === null || (typeof value.weight === 'number' && Number.isFinite(value.weight)
    && value.weight >= 0 && value.weight <= MAX_WEIGHT[value.unit]
    && Math.abs(value.weight * 100 - Math.round(value.weight * 100)) < 1e-6)
}
function timestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 8.64e15
}
function nonNegative(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value) && value >= 0 }
function sessionId(value: unknown): value is string { return boundedText(value, 100) }
function atTime(session: StrengthSession, now: number): number { return Math.max(session.startedAt ?? 0, now, session.anchorAt ?? 0) }

export function strengthPosition(session: StrengthSession, now: number) {
  const delta = session.status === 'running' && session.anchorAt !== null ? Math.max(0, now - session.anchorAt) : 0
  const activeMs = Math.min(MAX_STRENGTH_MS, session.activeMs + delta)
  const restElapsedMs = session.rest ? Math.min(session.rest.totalMs, session.rest.elapsedMs + delta) : 0
  return { activeMs, restElapsedMs, remainingSeconds: session.rest ? (session.rest.totalMs - restElapsedMs) / 1000 : 0 }
}

function restEnded(session: StrengthSession, now: number, cause: NonNullable<StrengthSession['lastRestEnded']>['cause'], endedAt = now): StrengthSession {
  return {
    ...session, phase: 'set', rest: null, cooldownUntil: now + SET_COOLDOWN_MS,
    lastRestEnded: { seq: (session.lastRestEnded?.seq ?? 0) + 1, cause, endedAt },
  }
}
/** Completion never recursively settles: callers have already accounted for running time. */
function complete(session: StrengthSession, at: number): StrengthSession {
  const next = session.rest ? restEnded(session, at, 'finished') : session
  return { ...next, status: 'completed', phase: 'set', rest: null, anchorAt: null, finishedAt: Math.max(session.startedAt!, at), ended: classify(session.slots), cooldownUntil: null }
}

export function settleStrength(session: StrengthSession, now: number, mode: 'full' | 'timeOnly' = 'full'): StrengthSession {
  if (session.status !== 'running' || session.anchorAt === null) return session
  const t = atTime(session, now)
  const d = t - session.anchorAt
  const cap = MAX_STRENGTH_MS - session.activeMs
  // The cap wins even when a rest expires in the same settlement. Never emit an expired cue here.
  if (d >= cap) return complete({ ...session, activeMs: MAX_STRENGTH_MS, undo: null }, Math.max(session.startedAt!, session.anchorAt + cap))
  const rest = session.rest ? { ...session.rest, elapsedMs: Math.min(session.rest.totalMs, session.rest.elapsedMs + d) } : null
  let next = d === 0 ? session : { ...session, activeMs: session.activeMs + d, anchorAt: t, rest }
  if (mode === 'full' && rest && rest.elapsedMs >= rest.totalMs) {
    const endedAt = session.anchorAt + (session.rest!.totalMs - session.rest!.elapsedMs)
    next = restEnded(next, t, 'expired', endedAt)
  }
  return next
}

/** Ordinary ticks retain object identity; only actual transitions are persisted. */
export function tickStrength(session: StrengthSession, now: number): StrengthSession {
  const position = strengthPosition(session, now)
  let next = session
  if (session.status === 'running' && (position.activeMs >= MAX_STRENGTH_MS || (session.rest && position.remainingSeconds === 0))) next = settleStrength(session, now)
  if (next.undo && now >= next.undo.expiresAt) next = { ...next, undo: null }
  return next
}

function replaceSlot(session: StrengthSession, cursor: Cursor, entry: SetEntry): SetEntry[][] {
  return session.slots.map((row, exercise) => exercise === cursor.exercise ? row.map((slot, set) => set === cursor.set ? entry : slot) : row)
}

/** Session-only transition. useWorkout makes the corresponding history transaction atomic. */
export function reduceStrength(session: StrengthSession, action: StrengthAction): StrengthSession {
  if (action.sessionId !== session.id) return session
  const now = atTime(session, action.now)
  if (action.type === 'start') {
    if (session.status !== 'idle' || !sessionId(action.id)) return session
    return { ...session, id: action.id, status: 'running', cursor: { exercise: 0, set: 0 }, phase: 'set', rest: null, startedAt: now, anchorAt: now }
  }
  // A malformed rest adjustment is treated as no action (full settle), so it can never leave an
  // expired rest behind in 'rest' phase (that would break the parser invariant on reload).
  const badAdjust = action.type === 'adjustRest' && action.deltaSeconds !== 15 && action.deltaSeconds !== -15
  const timeOnly = !badAdjust && ['skipRest', 'adjustRest', 'finishEarly', 'undo'].includes(action.type)
  let next = settleStrength(session, now, timeOnly ? 'timeOnly' : 'full')
  if (next.undo && now >= next.undo.expiresAt) next = { ...next, undo: null }
  switch (action.type) {
    case 'logSet':
    case 'skipSet': {
      if (next.status !== 'running' || next.phase !== 'set' || !sameCursor(next.cursor, action.expect)
        || next.slots[next.cursor.exercise][next.cursor.set].s !== 'pending'
        || (next.cooldownUntil !== null && now < next.cooldownUntil)
        || (action.type === 'logSet' && !validSetValues(action.values))) return next
      const slot = next.cursor
      const entry: SetEntry = action.type === 'skipSet' ? { s: 'skipped', at: now }
        : { s: 'done', reps: action.values.reps, weight: action.values.weight, unit: action.values.unit, at: now }
      const slots = replaceSlot(next, slot, entry)
      const undo = { slot, before: { cursor: next.cursor, phase: next.phase, rest: next.rest }, evicted: null, expiresAt: now + UNDO_MS }
      const cursor = nextCursor(slots, slot)
      next = { ...next, slots, undo }
      if (!cursor) return complete(next, now)
      const restMs = action.type === 'logSet' ? next.program.exercises[slot.exercise].restSeconds * 1000 : 0
      return { ...next, cursor, phase: restMs ? 'rest' : 'set', rest: restMs ? { exercise: slot.exercise, totalMs: restMs, elapsedMs: 0 } : null, cooldownUntil: restMs ? null : now + SET_COOLDOWN_MS }
    }
    case 'undo': {
      const undo = next.undo
      if (!undo || (next.status !== 'running' && next.status !== 'completed')) {
        // An unavailable undo is not a rest skip. Settle the original rest so a
        // late dispatch retains its real expiry timestamp and parser invariants.
        return settleStrength(next.undo === session.undo ? session : { ...session, undo: next.undo }, now)
      }
      if (next.rest) next = restEnded(next, now, 'undo')
      return {
        ...next, ...undo.before, slots: replaceSlot(next, undo.slot, { s: 'pending' }),
        status: 'running', anchorAt: now, finishedAt: null, ended: null, undo: null, cooldownUntil: null,
      }
    }
    case 'recordSlot': {
      if (next.status === 'idle' || !validCursor(action.slot, next.slots)) return next
      const entry = next.slots[action.slot.exercise][action.slot.set]
      if (entry.s === 'pending') return next
      const values = { reps: action.values.reps, weight: action.values.weight, unit: entry.s === 'done' ? entry.unit : action.weightUnit }
      if (!validSetValues(values)) return next
      // An edited set keeps the time it was done; a skipped set recorded now gets `now`.
      const slots = replaceSlot(next, action.slot, { s: 'done', ...values, at: entry.s === 'done' ? entry.at : now })
      return { ...next, slots, ended: next.status === 'completed' ? classify(slots) : null, undo: next.undo && sameCursor(next.undo.slot, action.slot) ? null : next.undo }
    }
    case 'goTo': {
      if (next.status !== 'running' || next.phase !== 'set' || !boundedInteger(action.exercise, 0, next.slots.length - 1)) return next
      const row = next.slots[action.exercise]
      const pending = row.findIndex((slot) => slot.s === 'pending')
      return { ...next, cursor: { exercise: action.exercise, set: pending < 0 ? row.length - 1 : pending }, undo: null, cooldownUntil: null }
    }
    case 'adjustRest':
      if (badAdjust || !next.rest || (next.status !== 'running' && next.status !== 'paused')) return next
      next = { ...next, rest: { ...next.rest, totalMs: Math.max(next.rest.elapsedMs, Math.min(600_000, next.rest.totalMs + action.deltaSeconds * 1000)) } }
      return next.rest!.totalMs === next.rest!.elapsedMs ? restEnded(next, now, 'adjusted') : next
    case 'skipRest':
      return next.rest && (next.status === 'running' || next.status === 'paused') ? restEnded(next, now, 'skipped') : next
    case 'pause':
      return next.status === 'running' ? { ...next, status: 'paused', anchorAt: null, undo: null } : next
    case 'resume':
      return next.status === 'paused' ? { ...next, status: 'running', anchorAt: now } : next
    case 'finishEarly':
      return next.status === 'running' || next.status === 'paused' ? complete({ ...next, undo: null }, now) : next
    case 'expireUndo':
      return next.undo?.expiresAt === action.expiresAt ? { ...next, undo: null } : next
    case 'reset':
      return next.status !== 'idle' ? createStrengthSession(next.program) : next
    case 'select':
      // Engine-level only (tests and the reducer). The UI must use useWorkout's top-level
      // `select`, which also switches between interval and strength and guards the active session.
      return next.status === 'idle' || next.status === 'completed' ? createStrengthSession(action.program) : next
  }
}

export function toStrengthRecord(session: StrengthSession): StrengthRecord | null {
  if (session.status !== 'completed' || !session.id || session.startedAt === null || session.finishedAt === null) return null
  return {
    kind: 'strength', id: session.id, programId: session.program.id, lineage: session.program.basedOn ?? session.program.id,
    programName: session.program.name, startedAt: session.startedAt, finishedAt: session.finishedAt,
    activeSeconds: Math.floor(session.activeMs / 1000), ended: classify(session.slots),
    exercises: session.program.exercises.map(({ id, name, load, side }, index) => ({
      id, name, load, ...(side ? { side } : {}), slots: session.slots[index].map((slot): RecordSlot => slot.s === 'done'
        ? { s: 'done', reps: slot.reps, weight: slot.weight, unit: slot.unit } : { s: slot.s }),
    })),
  }
}

export function serializeStrength(session: StrengthSession): Omit<StrengthSession, 'undo' | 'cooldownUntil' | 'lastRestEnded'> {
  // Explicit allowlist: transient events/undo (including an evicted history record) never reach storage.
  return {
    version: 1, kind: 'strength', program: session.program, id: session.id, status: session.status, cursor: session.cursor,
    phase: session.phase, slots: session.slots, rest: session.rest, activeMs: session.activeMs, anchorAt: session.anchorAt,
    startedAt: session.startedAt, finishedAt: session.finishedAt, ended: session.ended,
  }
}

function parseRecordSlot(value: unknown): RecordSlot | null {
  if (!isRecord(value)) return null
  if (value.s === 'pending' || value.s === 'skipped') return { s: value.s }
  if (value.s !== 'done' || !validSetValues(value)) return null
  return { s: 'done', reps: value.reps, weight: value.weight, unit: value.unit }
}

export function parseStrengthRecord(value: unknown): StrengthRecord | null {
  if (!isRecord(value) || value.kind !== 'strength' || !sessionId(value.id) || !validId(value.programId) || !validId(value.lineage)
    || !boundedText(value.programName, 60) || !timestamp(value.startedAt) || !timestamp(value.finishedAt) || value.finishedAt < value.startedAt
    || !boundedInteger(value.activeSeconds, 0, MAX_STRENGTH_MS / 1000)
    || !Array.isArray(value.exercises) || !boundedInteger(value.exercises.length, 1, 20)) return null
  const ids = new Set<string>()
  const exercises: StrengthRecord['exercises'] = []
  for (const exercise of value.exercises) {
    if (!isRecord(exercise) || !validId(exercise.id) || ids.has(exercise.id) || !boundedText(exercise.name, 50)
      || (exercise.load !== 'total' && exercise.load !== 'perHand' && exercise.load !== 'added')
      || (exercise.side !== undefined && exercise.side !== 'leg' && exercise.side !== 'arm')
      || !Array.isArray(exercise.slots) || !boundedInteger(exercise.slots.length, 1, 10)) return null
    ids.add(exercise.id)
    const slots = exercise.slots.map(parseRecordSlot)
    if (slots.some((slot) => slot === null)) return null
    exercises.push({ id: exercise.id, name: exercise.name, load: exercise.load as StrengthExercise['load'], ...(exercise.side ? { side: exercise.side } : {}), slots: slots as RecordSlot[] })
  }
  const ended = classify(exercises.map((exercise) => exercise.slots))
  if (value.ended !== ended) return null
  return { kind: 'strength', id: value.id, programId: value.programId, lineage: value.lineage, programName: value.programName, startedAt: value.startedAt, finishedAt: value.finishedAt, activeSeconds: value.activeSeconds, ended, exercises }
}

export function parseStrengthSession(value: unknown): StrengthSession | null {
  try {
    if (!isRecord(value) || value.version !== 1 || value.kind !== 'strength') return null
    const program = parseProgram(value.program)
    if (program.kind !== 'strength' || typeof value.status !== 'string' || !['idle', 'running', 'paused', 'completed'].includes(value.status)) return null
    if (!Array.isArray(value.slots) || value.slots.length !== program.exercises.length) return null
    const slots: SetEntry[][] = []
    for (const [index, row] of value.slots.entries()) {
      if (!Array.isArray(row) || row.length !== program.exercises[index].sets) return null
      const parsedRow: SetEntry[] = []
      for (const raw of row) {
        const slot = parseRecordSlot(raw)
        if (!slot) return null
        if (slot.s === 'pending') parsedRow.push(slot)
        else {
          if (!timestamp(raw.at) || !timestamp(value.startedAt) || raw.at < value.startedAt) return null
          parsedRow.push({ ...slot, at: raw.at })
        }
      }
      slots.push(parsedRow)
    }
    if (!isRecord(value.cursor) || !boundedInteger(value.cursor.exercise, 0, slots.length - 1)
      || !boundedInteger(value.cursor.set, 0, slots[value.cursor.exercise].length - 1)) return null
    if (value.phase !== 'set' && value.phase !== 'rest') return null
    let rest: StrengthSession['rest'] = null
    if (value.phase === 'rest') {
      if (!isRecord(value.rest) || !boundedInteger(value.rest.exercise, 0, slots.length - 1)
        || !nonNegative(value.rest.totalMs) || value.rest.totalMs <= 0 || value.rest.totalMs > 600_000
        || !nonNegative(value.rest.elapsedMs) || value.rest.elapsedMs >= value.rest.totalMs) return null
      rest = { exercise: value.rest.exercise, totalMs: value.rest.totalMs, elapsedMs: value.rest.elapsedMs }
    } else if (value.rest !== null) return null
    if (!nonNegative(value.activeMs) || value.activeMs > MAX_STRENGTH_MS) return null
    if (value.status === 'idle') {
      if (value.id !== null || value.startedAt !== null || value.anchorAt !== null || value.activeMs !== 0
        || value.finishedAt !== null || value.ended !== null || value.phase !== 'set' || slots.some((row) => row.some((slot) => slot.s !== 'pending'))) return null
    } else {
      if (!sessionId(value.id) || !timestamp(value.startedAt)) return null
      if (value.status === 'running' ? !timestamp(value.anchorAt) : value.anchorAt !== null) return null
      if (value.status === 'completed') {
        if (!timestamp(value.finishedAt) || value.finishedAt < value.startedAt || value.ended !== classify(slots) || value.phase !== 'set') return null
      } else if (value.finishedAt !== null || value.ended !== null || classify(slots) !== 'early' || value.activeMs >= MAX_STRENGTH_MS) return null
    }
    return {
      version: 1, kind: 'strength', program, id: value.id as string | null, status: value.status as SessionStatus,
      cursor: { exercise: value.cursor.exercise, set: value.cursor.set }, phase: value.phase, slots, rest, activeMs: value.activeMs,
      anchorAt: value.anchorAt as number | null, startedAt: value.startedAt as number | null, finishedAt: value.finishedAt as number | null,
      ended: value.ended as StrengthEnded | null, undo: null, cooldownUntil: null, lastRestEnded: null,
    }
  } catch { return null }
}

export function convertWeight(weight: number | null, from: WeightUnit, to: WeightUnit): number | null {
  if (weight === null || from === to) return weight
  const converted = from === 'lb' ? weight * 0.45359237 : weight / 0.45359237
  const rounded = to === 'kg' ? Math.round(converted * 2) / 2 : Math.round(converted)
  // Check before rounding too: an out-of-range value must not be silently clamped by rounding.
  return converted > MAX_WEIGHT[to] || rounded > MAX_WEIGHT[to] ? null : rounded
}

export function prefillSet(session: StrengthSession, cursor: Cursor, history: readonly WorkoutRecord[], unit: WeightUnit) {
  const exercise = session.program.exercises[cursor.exercise]
  const lineage = session.program.basedOn ?? session.program.id
  // "Previous" means an earlier session: never this session's own record (it is in history once completed).
  const previousRecord = history.filter((record): record is StrengthRecord => record.kind === 'strength' && record.id !== session.id && record.lineage === lineage
    && record.exercises.some((entry) => entry.id === exercise.id && entry.slots.some((slot) => slot.s === 'done')))
    .sort((a, b) => b.finishedAt - a.finishedAt)[0]
  const previousSlots = previousRecord?.exercises.find((entry) => entry.id === exercise.id)?.slots
  const sameSet = previousSlots?.[cursor.set]
  const previous = sameSet?.s === 'done' ? sameSet : previousSlots?.slice().reverse().find((slot) => slot.s === 'done')
  const current = session.slots[cursor.exercise].slice(0, cursor.set).reverse().find((slot) => slot.s === 'done')
  const source = sameSet?.s === 'done' ? sameSet : current ?? previous
  return {
    reps: source?.s === 'done' ? source.reps : exercise.reps.min,
    weight: source?.s === 'done' ? convertWeight(source.weight, source.unit, unit) : exercise.load === 'added' ? 0 : null,
    unit, previous: previous?.s === 'done' ? previous : null,
  }
}

export function nextStrengthDay(history: readonly WorkoutRecord[]): number {
  const latest = history.filter((record): record is StrengthRecord => record.kind === 'strength' && /^strength-day-[1-4]$/.test(record.lineage))
    .sort((a, b) => b.finishedAt - a.finishedAt)[0]
  return latest ? Number(latest.lineage.at(-1)) % 4 + 1 : 1
}

export function restCueKey(session: StrengthSession): string | null {
  return session.id && session.lastRestEnded ? `${session.id}:${session.lastRestEnded.seq}` : null
}
/** Consume even muted/hidden/stale events; toggling sound cannot replay them. */
export function consumeRestCue(session: StrengthSession, consumed: string | null, now: number, sound: boolean, visible: boolean) {
  const key = restCueKey(session)
  const event = session.lastRestEnded
  return { key, play: !!(key && key !== consumed && event?.cause === 'expired' && session.status === 'running'
    && now >= event.endedAt && now - event.endedAt <= 2000 && sound && visible) }
}

export function exerciseYoutubeUrl(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) return 'https://www.youtube.com/'
  const query = /[가-힣]/.test(trimmed) ? `${trimmed} 운동 자세` : `${trimmed} exercise form`
  return `https://www.youtube.com/results?${new URLSearchParams({ search_query: query })}`
}
