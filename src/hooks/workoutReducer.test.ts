import { describe, expect, it } from 'vitest'
import { BUILT_IN_STRENGTH_PROGRAMS, NORWEGIAN_PROGRAM, type StrengthProgram } from '../lib/programs'
import { consumeRestCue, createStrengthSession, MAX_STRENGTH_MS, parseStrengthSession, prefillSet, restCueKey, serializeStrength, strengthPosition, type SetValues, type StrengthAction } from '../lib/strength'
import { createSession, parseHistory, sessionPosition, startSession } from '../lib/timer'
import { initialState, serializeWorkout, workoutReducer, type WorkoutState } from './useWorkout'

const T = 100_000
const values: SetValues = { reps: 8, weight: 40, unit: 'kg' }
const program = (sets = 3, restSeconds = 0): StrengthProgram => ({ ...BUILT_IN_STRENGTH_PROGRAMS[0], exercises: [{ ...BUILT_IN_STRENGTH_PROGRAMS[0].exercises[0], sets, restSeconds }] })
type WithoutClock<A> = A extends unknown ? Omit<A, 'sessionId' | 'now'> : never
type Command = WithoutClock<StrengthAction>
const command = (state: WorkoutState, action: Command, now = state.now, sessionId = state.strength.id) => workoutReducer(state, { type: 'strength', action: { ...action, sessionId, now } })
const idle = (sets = 3, rest = 0) => workoutReducer(initialState(null, T), { type: 'select', program: program(sets, rest), now: T })
const running = (sets = 3, rest = 0) => command(idle(sets, rest), { type: 'start', id: 'session-1' })
const log = (state: WorkoutState, now = state.now) => command(state, { type: 'logSet', expect: state.strength.cursor, values }, now)
const skip = (state: WorkoutState, now = state.now) => command(state, { type: 'skipSet', expect: state.strength.cursor }, now)
const tick = (state: WorkoutState, now: number) => workoutReducer(state, { type: 'tick', now })
const reload = (state: WorkoutState, now = state.now) => initialState(JSON.parse(JSON.stringify(serializeWorkout(state))), now)

describe('atomic strength transitions and guards', () => {
  it('defaults to interval and a hidden Day 1 idle, and scopes commands to the active engine', () => {
    const state = initialState(null, T)
    expect(state.active).toBe('interval')
    expect(state.strength).toEqual(createStrengthSession(BUILT_IN_STRENGTH_PROGRAMS[0]))
    expect(command(state, { type: 'start', id: 'ignored' }).strength).toBe(state.strength)
    const strength = running()
    for (const action of [{ type: 'toggle', id: 'wrong' }, { type: 'pause' }, { type: 'resume' }, { type: 'reset' }, { type: 'skip', resume: true }] as const) expect(workoutReducer(strength, { ...action, now: T }).strength).toBe(strength.strength)
  })
  it('rejects every command with another session ID before settlement', () => {
    const state = log(running(3, 1))
    const actions: Command[] = [
      { type: 'start', id: 'other' }, { type: 'logSet', expect: state.strength.cursor, values }, { type: 'skipSet', expect: state.strength.cursor },
      { type: 'undo' }, { type: 'recordSlot', slot: { exercise: 0, set: 0 }, values, weightUnit: 'kg' }, { type: 'goTo', exercise: 0 },
      { type: 'adjustRest', deltaSeconds: 15 }, { type: 'skipRest' }, { type: 'pause' }, { type: 'resume' }, { type: 'finishEarly' },
      { type: 'expireUndo', expiresAt: state.strength.undo!.expiresAt }, { type: 'reset' }, { type: 'select', program: program() },
    ]
    for (const action of actions) {
      const next = command(state, action, T + 10000, 'stale-session')
      expect(next.strength).toBe(state.strength)
      expect(next.history).toBe(state.history)
      expect(next.now).toBe(T + 10000)
    }
  })
  it('rejects log/skip for idle, paused, completed and resting sessions and invalid values', () => {
    for (const state of [idle(), command(running(), { type: 'pause' }), log(running(1)), log(running(3, 15))]) {
      expect(log(state).strength.slots).toBe(state.strength.slots)
      expect(skip(state).strength.slots).toBe(state.strength.slots)
    }
    const state = running()
    expect(command(state, { type: 'logSet', expect: state.strength.cursor, values: { ...values, reps: 0 } }).strength).toBe(state.strength)
    expect(command(idle(), { type: 'pause' }).strength.status).toBe('idle')
    expect(command(idle(), { type: 'resume' }).strength.status).toBe('idle')
    expect(command(idle(), { type: 'finishEarly' }).history).toEqual([])
    expect(command(running(), { type: 'select', program: program(1) }).strength.program.exercises[0].sets).toBe(3)
    expect(command(log(running(3, 15)), { type: 'goTo', exercise: 0 }).strength.phase).toBe('rest')
    expect(command(command(running(), { type: 'pause' }), { type: 'goTo', exercise: 0 }).strength.status).toBe('paused')
  })
  it('ignores stale expected cursors, zero-rest double taps, and done-slot log/skip', () => {
    const first = log(running())
    const stale = { exercise: 0, set: 0 }
    for (const type of ['logSet', 'skipSet'] as const) {
      expect(command(first, { type, expect: stale, values }, T + 1000).strength.slots).toBe(first.strength.slots)
      expect(command(first, { type, expect: first.strength.cursor, values }, T + 599).strength.slots).toBe(first.strength.slots)
    }
    expect(log(first, T + 600).strength.slots[0][1].s).toBe('done')
    const skipped = skip(running())
    expect(log(skipped, T + 599).strength.slots).toBe(skipped.strength.slots)
    expect(skip(skipped, T + 600).strength.slots[0][1].s).toBe('skipped')
    const p = program(1)
    p.exercises.push({ ...p.exercises[0], id: 'second' })
    const state = log(command(workoutReducer(initialState(null, T), { type: 'select', program: p, now: T }), { type: 'start', id: 's' }))
    const doneCursor = command(state, { type: 'goTo', exercise: 0 })
    expect(log(doneCursor).strength.slots).toBe(doneCursor.strength.slots)
    expect(skip(doneCursor).strength.slots).toBe(doneCursor.strength.slots)
  })
  it('inserts exactly once on final-set completion, then undo restores a running clock and removes the record', () => {
    const completed = log(running(1), T + 1000)
    expect(completed.history).toHaveLength(1)
    expect(completed.strength).toMatchObject({ status: 'completed', ended: 'all', activeMs: 1000 })
    const undone = command(completed, { type: 'undo' }, T + 4000)
    expect(undone.history).toEqual([])
    expect(undone.strength).toMatchObject({ status: 'running', anchorAt: T + 4000, activeMs: 1000, finishedAt: null, ended: null, cooldownUntil: null })
    const resumed = command(undone, { type: 'resume' }, T + 4500)
    const ticked = tick(resumed, T + 5000)
    expect(strengthPosition(ticked.strength, ticked.now).activeMs).toBe(2000)
    const restored = reload(ticked)
    expect(restored.strength.status).toBe('running')
    expect(strengthPosition(restored.strength, restored.now).activeMs).toBe(2000)
    const finished = log(restored, T + 6000)
    expect(finished.history).toHaveLength(1)
    expect(finished.history[0].activeSeconds).toBe(3)
    expect(reload(finished).history).toHaveLength(1)
  })
  it('record → pause invalidates undo, including during rest', () => {
    for (const rest of [0, 15]) {
      const logged = log(running(3, rest))
      const paused = command(logged, { type: 'pause' }, T + 1000)
      expect(paused.strength.undo).toBeNull()
      expect(command(paused, { type: 'undo' }, T + 2000).strength.slots).toBe(paused.strength.slots)
      const resumed = command(paused, { type: 'resume' }, T + 3000)
      expect(resumed.strength.anchorAt).toBe(T + 3000)
      expect(resumed.strength.activeMs).toBe(1000)
    }
  })
  it('undo at the 100-record limit restores precisely the evicted oldest record', () => {
    const seed = log(running(1)).history[0]
    const history = Array.from({ length: 100 }, (_, index) => ({ ...seed, id: `old-${index}` }))
    const completed = log({ ...running(1), history }, T + 1000)
    expect(completed.history).toHaveLength(100)
    expect(completed.history.at(-1)?.id).toBe('old-98')
    expect(completed.strength.undo?.evicted).toBe(history[99])
    const undone = command(completed, { type: 'undo' }, T + 2000)
    expect(undone.history).toEqual(history)
    expect(log(undone).history).toHaveLength(100)
  })
  it('clearHistory invalidates undo and completion edits/reload/ticks never resurrect records', () => {
    const completed = log(running(1))
    const cleared = workoutReducer(completed, { type: 'clearHistory', now: T + 1000 })
    expect(cleared.strength.undo).toBeNull()
    const edited = command(cleared, { type: 'recordSlot', slot: { exercise: 0, set: 0 }, values: { ...values, reps: 9 }, weightUnit: 'kg' }, T + 2000)
    expect(edited.strength.slots[0][0]).toMatchObject({ reps: 9 })
    expect(edited.history).toEqual([])
    expect(reload(tick(edited, T + 3000)).history).toEqual([])
    expect(command(edited, { type: 'undo' }).history).toEqual([])
    expect(command(edited, { type: 'reset' }).history).toEqual([])
  })
  it('completed skipped-set recording updates partial → all while early stays early', () => {
    const partial = skip(running(1))
    expect(partial.history[0]).toMatchObject({ kind: 'strength', ended: 'partial', exercises: [{ slots: [{ s: 'skipped' }] }] })
    const edited = command(partial, { type: 'recordSlot', slot: partial.strength.cursor, values, weightUnit: 'lb' }, T + 1000)
    expect(edited.strength).toMatchObject({ ended: 'all', finishedAt: T, cursor: partial.strength.cursor, phase: 'set', undo: null })
    expect(edited.history[0]).toMatchObject({ ended: 'all', exercises: [{ slots: [{ s: 'done', unit: 'lb', weight: 40 }] }] })
    expect(parseHistory(edited.history)).toEqual(edited.history)
    const early = command(log(running()), { type: 'finishEarly' }, T + 1000)
    const afterEdit = command(early, { type: 'recordSlot', slot: { exercise: 0, set: 0 }, values: { ...values, reps: 9 }, weightUnit: 'lb' }, T + 2000)
    expect(afterEdit.strength.ended).toBe('early')
    expect(afterEdit.history[0]).toMatchObject({ ended: 'early', exercises: [{ slots: [{ s: 'done', reps: 9, unit: 'kg' }, { s: 'pending' }, { s: 'pending' }] }] })
    expect(reload(afterEdit).history).toEqual(afterEdit.history)
  })
  it('done edits force and validate their original unit, skipped edits use the current preference', () => {
    const kg = log(running())
    const edit: Command = { type: 'recordSlot', slot: { exercise: 0, set: 0 }, values: { ...values, unit: 'lb', weight: 600 }, weightUnit: 'lb' }
    expect(command(kg, edit).strength.slots).toBe(kg.strength.slots)
    const lb = command(running(), { type: 'logSet', expect: { exercise: 0, set: 0 }, values: { ...values, unit: 'lb', weight: 1000 } })
    expect(command(lb, { ...edit, values: { ...values, weight: 1099.99 }, weightUnit: 'kg' }).strength.slots[0][0]).toMatchObject({ unit: 'lb', weight: 1099.99 })
    const skipped = skip(running())
    expect(command(skipped, { ...edit, weightUnit: 'kg' }).strength.slots).toBe(skipped.strength.slots)
    expect(command(skipped, edit).strength.slots[0][0]).toMatchObject({ unit: 'lb', weight: 600 })
    expect(command(kg, { ...edit, slot: { exercise: 0, set: 1 }, values }).strength.slots).toBe(kg.strength.slots)
    expect(command(kg, { ...edit, slot: { exercise: 99, set: 0 }, values }).strength.slots).toBe(kg.strength.slots)
  })
  it('recordSlot during rest/paused preserves cursor and phase, invalidates only the same-slot undo', () => {
    const resting = log(running(3, 15))
    const edited = command(resting, { type: 'recordSlot', slot: { exercise: 0, set: 0 }, values, weightUnit: 'kg' }, T + 1000)
    expect(edited.strength).toMatchObject({ phase: 'rest', cursor: resting.strength.cursor, undo: null, rest: { totalMs: 15000, elapsedMs: 1000 } })
    const paused = command(edited, { type: 'pause' })
    expect(command(paused, { type: 'recordSlot', slot: { exercise: 0, set: 0 }, values: { ...values, reps: 10 }, weightUnit: 'kg' }).strength).toMatchObject({ status: 'paused', phase: 'rest', cursor: resting.strength.cursor })
    const second = log(log(running()), T + 600)
    expect(command(second, { type: 'recordSlot', slot: { exercise: 0, set: 0 }, values, weightUnit: 'kg' }).strength.undo).toBe(second.strength.undo)
  })
  it('undo expires at 5 seconds and stale expiry timers cannot invalidate a newer undo', () => {
    const first = log(running())
    const second = log(first, T + 1000)
    const stale = command(second, { type: 'expireUndo', expiresAt: T + 5000 }, T + 2000)
    expect(stale.strength.undo).toBe(second.strength.undo)
    expect(tick(second, T + 5999).strength.undo).not.toBeNull()
    expect(command(second, { type: 'undo' }, T + 6000).strength.slots).toBe(second.strength.slots)
    expect(tick(second, T + 6000).strength.undo).toBeNull()
    expect(command(second, { type: 'expireUndo', expiresAt: T + 6000 }, T + 6000).strength.undo).toBeNull()
  })
  it('reset/select and cross-kind selection invalidate transients without deleting completed history', () => {
    expect(command(log(running()), { type: 'reset' }).strength).toEqual(createStrengthSession(program()))
    const completed = log(running(1))
    expect(command(completed, { type: 'reset' }).history).toBe(completed.history)
    const selected = command(completed, { type: 'select', program: BUILT_IN_STRENGTH_PROGRAMS[1] })
    expect(selected.strength).toEqual(createStrengthSession(BUILT_IN_STRENGTH_PROGRAMS[1]))
    const interval = workoutReducer(completed, { type: 'select', program: NORWEGIAN_PROGRAM, sessionId: completed.strength.id, now: T })
    expect(interval.active).toBe('interval')
    expect(interval.strength.undo).toBeNull()
    expect(interval.strength.cooldownUntil).toBeNull()
    expect(interval.history).toBe(completed.history)
    expect(workoutReducer(completed, { type: 'select', program: NORWEGIAN_PROGRAM, sessionId: 'wrong', now: T }).active).toBe('strength')
    expect(workoutReducer(running(), { type: 'select', program: NORWEGIAN_PROGRAM, sessionId: 'session-1', now: T }).active).toBe('strength')
  })
  it('skip-rest double taps at natural expiry remain silent and cannot log the next set early', () => {
    const resting = log(running(2, 1))
    const skipped = command(resting, { type: 'skipRest' }, T + 1000)
    const twice = command(skipped, { type: 'skipRest' }, T + 1100)
    expect(twice.strength.lastRestEnded).toEqual({ seq: 1, cause: 'skipped', endedAt: T + 1000 })
    expect(twice.strength.cooldownUntil).toBe(T + 1600)
    expect(consumeRestCue(twice.strength, null, twice.now, true, true).play).toBe(false)
    expect(log(twice, T + 1599).strength.slots).toBe(twice.strength.slots)
    expect(twice.history).toEqual([])
    expect(log(twice, T + 1600).history).toHaveLength(1)
    const expired = tick(resting, T + 1000)
    expect(expired.strength.lastRestEnded?.cause).toBe('expired')
    expect(log(expired, T + 1599).strength.slots).toBe(expired.strength.slots)
    const paused = command(resting, { type: 'pause' }, T + 1000)
    expect(paused.strength).toMatchObject({ status: 'paused', phase: 'set', rest: null, undo: null })
    expect(paused.history).toEqual([])
  })
  it('cap and rest expiry in one reducer settlement produce only a finished event and a 12-hour record', () => {
    const resting = log(running(2, 1))
    const nearCap = { ...resting, strength: { ...resting.strength, activeMs: MAX_STRENGTH_MS - 1000 } }
    for (const next of [tick(nearCap, T + 1000), command(nearCap, { type: 'skipRest' }, T + 1000), command(nearCap, { type: 'pause' }, T + 2000)]) {
      expect(next.strength).toMatchObject({ status: 'completed', finishedAt: T + 1000, activeMs: MAX_STRENGTH_MS, lastRestEnded: { cause: 'finished' } })
      expect(next.history).toHaveLength(1)
      expect(next.history[0]).toMatchObject({ activeSeconds: 43200, ended: 'early' })
      expect(consumeRestCue(next.strength, null, next.now, true, true).play).toBe(false)
      expect(reload(next).history).toEqual(next.history)
      expect(reload(next).strength.status).toBe('completed')
    }
  })
  it('consecutive sessions and routine selection scope first rest cues by ID and reload never replays', () => {
    const first = tick(log(running(2, 1)), T + 1000)
    const cue = consumeRestCue(first.strength, null, first.now, true, true)
    expect(cue.play).toBe(true)
    const completed = command(first, { type: 'finishEarly' })
    const reset = command(completed, { type: 'reset' })
    const second = command(reset, { type: 'start', id: 'session-2' })
    const expired = tick(log(second), T + 2000)
    expect(expired.strength.lastRestEnded?.seq).toBe(1)
    expect(consumeRestCue(expired.strength, cue.key, expired.now, true, true)).toEqual({ key: 'session-2:1', play: true })
    const muted = consumeRestCue(expired.strength, cue.key, expired.now, false, true)
    expect(consumeRestCue(expired.strength, muted.key, expired.now, true, true).play).toBe(false)
    expect(restCueKey(reload(expired).strength)).toBeNull()
    const selected = command(command(expired, { type: 'finishEarly' }), { type: 'select', program: BUILT_IN_STRENGTH_PROGRAMS[1] })
    expect(restCueKey(selected.strength)).toBeNull()
    const third = command(selected, { type: 'start', id: 'session-3' })
    const thirdExpired = tick(log(third), third.now + third.strength.program.exercises[0].restSeconds * 1000)
    expect(consumeRestCue(thirdExpired.strength, muted.key, thirdExpired.now, true, true)).toEqual({ key: 'session-3:1', play: true })
  })
  it('prefills from atomic history with same-set priority and original units across sessions', () => {
    let state = running()
    for (const [index, weight] of [30, 40, 500].entries()) {
      state = command(state, { type: 'logSet', expect: state.strength.cursor, values: { ...values, weight } }, T + index * 600)
    }
    expect(state.history).toHaveLength(1)
    state = command(command(state, { type: 'reset' }), { type: 'start', id: 'session-2' })
    state = command(state, { type: 'logSet', expect: state.strength.cursor, values: { ...values, weight: 10 } })
    expect(prefillSet(state.strength, state.strength.cursor, state.history, 'kg')).toMatchObject({ weight: 40, unit: 'kg' })
    expect(prefillSet(state.strength, state.strength.cursor, state.history, 'lb')).toMatchObject({ weight: 88, unit: 'lb', previous: { weight: 40, unit: 'kg' } })
    expect(prefillSet(state.strength, { exercise: 0, set: 2 }, state.history, 'lb').weight).toBeNull()
  })
  it('all actions settle first, including skipSet/goTo/logSet at the cap and reset at completion', () => {
    for (const action of [{ type: 'logSet', expect: { exercise: 0, set: 0 }, values }, { type: 'skipSet', expect: { exercise: 0, set: 0 } }, { type: 'goTo', exercise: 0 }, { type: 'pause' }, { type: 'undo' }] satisfies Command[]) {
      const state = command(running(), action, T + MAX_STRENGTH_MS)
      expect(state.strength.status).toBe('completed')
      expect(state.strength.slots[0][0].s).toBe('pending')
      expect(state.history).toHaveLength(1)
      expect(reload(state).history).toEqual(state.history)
    }
    const reset = command(running(), { type: 'reset' }, T + MAX_STRENGTH_MS)
    expect(reset.strength.status).toBe('idle')
    expect(reset.history).toHaveLength(1)
  })
})

describe('single-owner recovery and monotone effective clock', () => {
  it('ordinary ticks keep both session and history object identities (1,000 ticks)', () => {
    const original = running()
    let state = original
    for (let i = 1; i <= 1000; i++) {
      state = tick(state, T + i * 250)
      expect(state.strength).toBe(original.strength)
      expect(state.session).toBe(original.session)
      expect(state.history).toBe(original.history)
    }
  })
  it('prevents rollback after several ticks and actions, with no double accounting on catch-up', () => {
    let state = running()
    for (const delta of [1000, 2000, 3000]) state = tick(state, T + delta)
    state = tick(state, T + 500)
    expect(state.now).toBe(T + 3000)
    expect(strengthPosition(state.strength, state.now).activeMs).toBe(3000)
    state = log(state, T - 10000)
    expect(state.strength.slots[0][0]).toMatchObject({ at: T + 3000 })
    expect(state.strength.activeMs).toBe(3000)
    expect(state.strength.anchorAt).toBe(T + 3000)
    expect(state.strength.cooldownUntil).toBe(T + 3600)
    state = tick(state, T + 4000)
    expect(strengthPosition(state.strength, state.now).activeMs).toBe(4000)
    expect(strengthPosition(reload(state).strength, state.now).activeMs).toBe(4000)
    const jump = tick(state, T + MAX_STRENGTH_MS * 2)
    expect(jump.strength.finishedAt).toBe(T + MAX_STRENGTH_MS)
    expect(reload(jump).strength.status).toBe('completed')
  })
  it('paused rollback → reload → resume/log → reload keeps the strength session valid', () => {
    const logged = log(running(), T + 3000)
    const paused = command(logged, { type: 'pause' }, T + 4000)
    const restored = reload(paused, T - 1000)
    expect(restored.now).toBe(T + 3000)
    const resumed = command(restored, { type: 'resume' }, T - 2000)
    const done = log(resumed, T - 3000)
    expect(done.strength.slots[0][1]).toMatchObject({ at: T + 3000 })
    const again = reload(done, T - 4000)
    expect(again.strength.id).toBe('session-1')
    expect(again.strength.status).toBe('running')
    expect(again.strength.activeMs).toBe(4000)
  })
  it('interval rollback after ticks/actions and paused reload preserves anchor ≥ startedAt', () => {
    let state = workoutReducer(initialState(null, T), { type: 'toggle', id: 'interval', now: T })
    for (const delta of [1000, 2000, 3000]) state = tick(state, T + delta)
    state = tick(state, T - 1000)
    expect(state.now).toBe(T + 3000)
    expect(sessionPosition(state.session, state.now).activeMs).toBe(3000)
    state = workoutReducer(state, { type: 'pause', now: T - 2000 })
    expect(state.session.activeMs).toBe(3000)
    state = reload(state, T - 3000)
    expect(state.now).toBe(T)
    state = workoutReducer(state, { type: 'resume', now: T - 4000 })
    expect(state.session.anchorAt).toBe(T)
    expect(reload(state, T - 5000).session.id).toBe('interval')
    state = tick(state, T + 1000)
    expect(sessionPosition(state.session, state.now).activeMs).toBe(4000)
  })
  it('initial clock includes both anchors/starts and the largest slot timestamp', () => {
    const state = log(running(), T + 3000)
    const saved = serializeWorkout(state)
    saved.session = startSession(createSession(NORWEGIAN_PROGRAM), T + 4000, 'interval')
    saved.strength = { ...saved.strength, anchorAt: T + 5000, slots: [[{ s: 'skipped', at: T + 6000 }, { s: 'pending' }, { s: 'pending' }]] }
    const restored = initialState(saved, T)
    expect(restored.now).toBe(T + 6000)
    expect(restored.session.status).toBe('idle')
    expect(restored.strength.id).toBe('session-1')
  })
  it('recovers a corrupt strength independently and resets the non-active running/paused session', () => {
    const interval = startSession(createSession(NORWEGIAN_PROGRAM), T, 'interval')
    const strength = running().strength
    const broken = initialState({ version: 1, session: interval, strength: { broken: true }, active: 'strength', history: log(running(1)).history }, T)
    expect(broken.active).toBe('interval')
    expect(broken.session.id).toBe('interval')
    expect(broken.strength.status).toBe('idle')
    expect(broken.history).toHaveLength(1)
    for (const status of ['running', 'paused'] as const) {
      const saved = { version: 1, session: { ...interval, status, anchorAt: status === 'running' ? T : null }, strength: serializeStrength({ ...strength, status, anchorAt: status === 'running' ? T : null }), active: 'strength' }
      expect(initialState(saved, T).session.status).toBe('idle')
      expect(initialState(saved, T).strength.status).toBe(status)
      expect(initialState({ ...saved, active: 'interval' }, T).strength.status).toBe('idle')
      expect(initialState({ ...saved, active: 'interval' }, T).session.status).toBe(status)
    }
    const missing = initialState({ version: 1, session: interval, active: 'strength' }, T)
    expect(missing.active).toBe('interval')
    expect(initialState({ version: 1, session: {}, strength: serializeStrength(strength), active: 'strength' }, T).strength.id).toBe('session-1')
    expect(initialState({ version: 2, session: interval }, T).session.status).toBe('idle')
  })
  it('records background completion only once for each engine, including recovery', () => {
    const strength = reload(running(), T + MAX_STRENGTH_MS)
    expect(strength.history).toHaveLength(1)
    expect(strength.strength.status).toBe('completed')
    const interval = workoutReducer(initialState(null, T), { type: 'toggle', id: 'interval', now: T })
    const completed = reload(interval, T + 2400000)
    expect(completed.history).toHaveLength(1)
    const cleared = workoutReducer(completed, { type: 'clearHistory', now: T + 2401000 })
    expect(reload(cleared).history).toEqual([])
    expect(workoutReducer(cleared, { type: 'pause', now: T + 2402000 }).history).toEqual([])
    expect(workoutReducer(cleared, { type: 'skip', resume: true, now: T + 2403000 }).history).toEqual([])
    expect(workoutReducer(cleared, { type: 'toggle', id: 'next', now: T + 2404000 }).history).toEqual([])
  })
  it('interval toggle/pause at completion stays completed, and reset at the boundary still records', () => {
    const state = workoutReducer(initialState(null, T), { type: 'toggle', id: 'interval', now: T })
    for (const type of ['toggle', 'pause', 'resume'] as const) {
      const next = workoutReducer(state, { type, id: 'unused', now: T + 2400000 })
      expect(next.session.status).toBe('completed')
      expect(next.history).toHaveLength(1)
    }
    const reset = workoutReducer(state, { type: 'reset', now: T + 2400000 })
    expect(reset.session.status).toBe('idle')
    expect(reset.history).toHaveLength(1)
  })
  it('maintains parser invariants through a deterministic mixed-action walk', () => {
    let state = idle(3, 1)
    let seed = 42
    for (let index = 0; index < 2000; index++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const now = state.now + (index % 53 === 0 ? MAX_STRENGTH_MS : seed % 8000)
      const actions: Command[] = [
        { type: 'start', id: `walk-${index}` }, { type: 'logSet', expect: state.strength.cursor, values }, { type: 'skipSet', expect: state.strength.cursor },
        { type: 'pause' }, { type: 'resume' }, { type: 'skipRest' }, { type: 'adjustRest', deltaSeconds: -15 }, { type: 'adjustRest', deltaSeconds: 15 },
        { type: 'undo' }, { type: 'goTo', exercise: 0 }, { type: 'finishEarly' }, { type: 'reset' },
        { type: 'recordSlot', slot: { exercise: 0, set: seed % 3 }, values, weightUnit: 'kg' },
      ]
      state = command(state, actions[seed % actions.length], now)
      expect(parseStrengthSession(serializeStrength(state.strength)), `action ${index}: ${actions[seed % actions.length].type}`).not.toBeNull()
      expect(parseHistory(state.history)).toEqual(state.history)
      if (index % 17 === 0) state = reload(state, now - 1000)
    }
  })
  it('legacy interval-only envelopes stay compatible and do not gain kind', () => {
    const state = initialState({ version: 1, session: createSession(NORWEGIAN_PROGRAM), history: [] }, T)
    expect(state.session.program).toEqual(NORWEGIAN_PROGRAM)
    expect(state.session.program).not.toHaveProperty('kind')
    expect(state.active).toBe('interval')
    expect(state.restored).toBe(false)
  })
})
