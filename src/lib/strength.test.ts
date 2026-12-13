import { describe, expect, it } from 'vitest'
import { BUILT_IN_STRENGTH_PROGRAMS, type StrengthProgram } from './programs'
import { parseHistory } from './timer'
import { classify, consumeRestCue, convertWeight, createStrengthSession, exerciseYoutubeUrl, MAX_STRENGTH_MS, nextCursor, nextStrengthDay, parseStrengthRecord, parseStrengthSession, prefillSet, reduceStrength, restCueKey, serializeStrength, settleStrength, strengthPosition, tickStrength, toStrengthRecord, validSetValues, type RecordSlot, type SetValues, type StrengthAction, type StrengthRecord, type StrengthSession } from './strength'

const T = 100_000
const values: SetValues = { reps: 8, weight: 40, unit: 'kg' }
const program = (restSeconds = 15, sets = 3): StrengthProgram => ({
  ...BUILT_IN_STRENGTH_PROGRAMS[0], exercises: [{ ...BUILT_IN_STRENGTH_PROGRAMS[0].exercises[0], restSeconds, sets }],
})
type WithoutClock<A> = A extends unknown ? Omit<A, 'sessionId' | 'now'> : never
type Command = WithoutClock<StrengthAction>
const act = (session: StrengthSession, action: Command, now = T) => reduceStrength(session, { ...action, sessionId: session.id, now })
const running = (rest = 15, sets = 3) => act(createStrengthSession(program(rest, sets)), { type: 'start', id: 'session-1' })
const log = (session: StrengthSession, now = T) => act(session, { type: 'logSet', expect: session.cursor, values }, now)
const roundTrip = (session: StrengthSession) => parseStrengthSession(JSON.parse(JSON.stringify(serializeStrength(session))))

function record(slots: RecordSlot[], options: Partial<StrengthRecord> = {}): StrengthRecord {
  return { kind: 'strength', id: 'previous', programId: program().id, lineage: program().id, programName: 'Previous', startedAt: T, finishedAt: T + 1000,
    activeSeconds: 1, ended: classify([slots]), exercises: [{ ...program().exercises[0], slots }], ...options }
}
const done = (weight: number | null, unit: SetValues['unit'] = 'kg', reps = 8): RecordSlot => ({ s: 'done', reps, weight, unit })

describe('strength values and shared slot helpers', () => {
  it.each([
    { reps: 1, weight: null, unit: 'kg' }, { reps: 100, weight: 500, unit: 'kg' }, { reps: 8, weight: 0, unit: 'kg' },
    { reps: 8, weight: 499.99, unit: 'kg' }, { reps: 8, weight: 1099.99, unit: 'lb' }, { reps: 8, weight: 1100, unit: 'lb' },
    { reps: 8, weight: 0.1 + 0.2, unit: 'kg' },
  ])('accepts bounded values %j', (value) => expect(validSetValues(value)).toBe(true))
  it.each([
    { reps: 0 }, { reps: 101 }, { reps: 1.5 }, { reps: '8' }, { weight: -1 }, { weight: NaN }, { weight: Infinity },
    { weight: 500.01 }, { weight: 1100.01, unit: 'lb' }, { weight: 1.001 }, { weight: '40' }, { unit: 'stone' },
  ])('rejects invalid values %j', (value) => expect(validSetValues({ ...values, ...value })).toBe(false))
  it('classifies both timed and untimed slots using the same rule', () => {
    expect(classify([[done(1), { s: 'pending' }, { s: 'skipped' }]])).toBe('early')
    expect(classify([[done(1), { s: 'skipped' }]])).toBe('partial')
    expect(classify([[done(1)]])).toBe('all')
    expect(classify(log(running(0, 1)).slots)).toBe('all')
  })
  it('finds pending slots forward, wraps, and never revisits skipped slots', () => {
    const slots: RecordSlot[][] = [[{ s: 'pending' }, done(10)], [{ s: 'skipped' }, { s: 'pending' }]]
    expect(nextCursor(slots, { exercise: 0, set: 0 })).toEqual({ exercise: 1, set: 1 })
    expect(nextCursor(slots, { exercise: 1, set: 1 })).toEqual({ exercise: 0, set: 0 })
    expect(nextCursor([[done(10), { s: 'skipped' }]], { exercise: 0, set: 0 })).toBeNull()
  })
})

describe('M2 review follow-ups', () => {
  it('never uses the current session\'s own record as "previous"', () => {
    const older = record([done(30), done(35), done(40)], { id: 'older', finishedAt: T - 100000 })
    let session = log(running(0))
    session = act(session, { type: 'skipSet', expect: session.cursor }, T + 700)
    session = log(session, T + 1400)
    expect(session.status).toBe('completed')
    const own = toStrengthRecord(session)!
    const prefill = prefillSet(session, { exercise: 0, set: 1 }, [own, older], 'kg')
    expect(prefill.previous).toEqual(done(35))
    expect(prefill.weight).toBe(35)
  })
  it('keeps the original time when editing a done set, and uses now when recording a skipped one', () => {
    let session = log(running(0), T + 100)
    session = act(session, { type: 'skipSet', expect: session.cursor }, T + 800)
    const edited = act(session, { type: 'recordSlot', slot: { exercise: 0, set: 0 }, values: { ...values, reps: 9 }, weightUnit: 'kg' }, T + 5000)
    expect(edited.slots[0][0]).toEqual({ s: 'done', ...values, reps: 9, at: T + 100 })
    const recorded = act(edited, { type: 'recordSlot', slot: { exercise: 0, set: 1 }, values, weightUnit: 'kg' }, T + 6000)
    expect(recorded.slots[0][1]).toEqual({ s: 'done', ...values, at: T + 6000 })
  })
  it('copies only the set value fields from actions', () => {
    const extra = { ...values, injected: true } as SetValues
    const session = act(running(0), { type: 'logSet', expect: { exercise: 0, set: 0 }, values: extra })
    expect(Object.keys(session.slots[0][0]).sort()).toEqual(['at', 'reps', 's', 'unit', 'weight'])
  })
  it('treats a malformed rest adjustment after expiry as a full settle that still round-trips', () => {
    const resting = log(running(15))
    const late = act(resting, { type: 'adjustRest', deltaSeconds: 7 } as unknown as Command, T + 20000)
    expect(late.phase).toBe('set')
    expect(late.rest).toBeNull()
    expect(roundTrip(late)).not.toBeNull()
  })
  it('resets the cursor and phase on start even if a stored idle session had another cursor', () => {
    const idle = { ...createStrengthSession(program()), cursor: { exercise: 0, set: 2 } }
    expect(act(idle, { type: 'start', id: 'session-1' })).toMatchObject({ cursor: { exercise: 0, set: 0 }, phase: 'set', rest: null })
  })
  it('rejects conversions that only fit after rounding', () => {
    expect(convertWeight(498.96, 'kg', 'lb')).toBeNull()
    expect(convertWeight(498.95, 'kg', 'lb')).toBe(1100)
    expect(convertWeight(1100, 'lb', 'kg')).toBe(499)
  })
})

describe('strength session engine', () => {
  it('starts only idle, then logs and rests using the just-finished exercise', () => {
    const idle = createStrengthSession(program())
    const current = act(idle, { type: 'start', id: 'session-1' })
    expect(current).toMatchObject({ status: 'running', startedAt: T, anchorAt: T, phase: 'set' })
    expect(act(current, { type: 'start', id: 'other' })).toBe(current)
    const resting = log(current, T + 1000)
    expect(resting).toMatchObject({ activeMs: 1000, phase: 'rest', cursor: { exercise: 0, set: 1 }, rest: { totalMs: 15000, elapsedMs: 0 } })
    expect(resting.slots[0][0]).toEqual({ s: 'done', ...values, at: T + 1000 })
    expect(resting.undo).toMatchObject({ slot: { exercise: 0, set: 0 }, expiresAt: T + 6000, before: { cursor: { exercise: 0, set: 0 }, phase: 'set', rest: null } })
  })
  it('uses the previous exercise rest while the cursor already points to the next exercise', () => {
    const p = program(30, 1)
    p.exercises.push({ ...p.exercises[0], id: 'next', restSeconds: 60 })
    const session = log(act(createStrengthSession(p), { type: 'start', id: 'one' }))
    expect(session.cursor).toEqual({ exercise: 1, set: 0 })
    expect(session.rest).toEqual({ exercise: 0, totalMs: 30000, elapsedMs: 0 })
    expect(roundTrip(session)?.rest).toEqual(session.rest)
    // Timestamps may tie or later edits may change them: the rest source is explicit.
    const edited = act(session, { type: 'recordSlot', slot: { exercise: 0, set: 0 }, values, weightUnit: 'kg' }, T + 1000)
    expect(edited.rest?.exercise).toBe(0)
    for (const exercise of [undefined, null, -1, 0.5, 2, '0']) {
      expect(parseStrengthSession({ ...serializeStrength(session), rest: { ...session.rest, exercise } })).toBeNull()
    }
  })
  it('display clock is pure and ordinary ticks preserve identity', () => {
    const session = running()
    const before = structuredClone(session)
    expect(strengthPosition(session, T + 1000).activeMs).toBe(1000)
    expect(strengthPosition(session, T - 1000).activeMs).toBe(0)
    for (let i = 0; i < 1000; i++) expect(tickStrength(session, T + i * 250)).toBe(session)
    expect(session).toEqual(before)
    const rest = log(session)
    expect(strengthPosition(rest, T + 5000)).toEqual({ activeMs: 5000, restElapsedMs: 5000, remainingSeconds: 10 })
    expect(rest.rest?.elapsedMs).toBe(0)
  })
  it('settles time separately from natural expiry, retaining the real deadline', () => {
    const rest = log(running())
    expect(settleStrength(rest, T + 5000)).toMatchObject({ activeMs: 5000, anchorAt: T + 5000, rest: { elapsedMs: 5000 } })
    const timeOnly = settleStrength(rest, T + 20000, 'timeOnly')
    expect(timeOnly).toMatchObject({ phase: 'rest', activeMs: 20000, rest: { elapsedMs: 15000 }, lastRestEnded: null })
    const expired = settleStrength(rest, T + 20000)
    expect(expired).toMatchObject({ phase: 'set', rest: null, activeMs: 20000, cooldownUntil: T + 20600, lastRestEnded: { seq: 1, cause: 'expired', endedAt: T + 15000 } })
    expect(tickStrength(expired, T + 22000).lastRestEnded).toBe(expired.lastRestEnded)
  })
  it('pause fully settles an expired rest and resume excludes paused time', () => {
    const paused = act(log(running()), { type: 'pause' }, T + 15001)
    expect(paused).toMatchObject({ status: 'paused', phase: 'set', rest: null, anchorAt: null, undo: null, lastRestEnded: { cause: 'expired' } })
    const resumed = act(paused, { type: 'resume' }, T + 20000)
    expect(strengthPosition(resumed, T + 21000).activeMs).toBe(16001)
    expect(consumeRestCue(paused, null, T + 15001, true, true).play).toBe(false)
  })
  it('undo cancels a rest with timeOnly settlement, not an expired cue', () => {
    const session = log(running(1))
    const undone = act(session, { type: 'undo' }, T + 2000)
    expect(undone).toMatchObject({ status: 'running', phase: 'set', rest: null, activeMs: 2000, anchorAt: T + 2000, cooldownUntil: null, undo: null, lastRestEnded: { cause: 'undo', seq: 1 } })
    expect(undone.slots[0][0]).toEqual({ s: 'pending' })
    expect(roundTrip(undone)).not.toBeNull()
  })
  it('an expired/unavailable undo does not persist an expired rest or a false recent cue', () => {
    const expired = act(log(running(1)), { type: 'undo' }, T + 10000)
    expect(expired).toMatchObject({ phase: 'set', undo: null, lastRestEnded: { cause: 'expired', endedAt: T + 1000 } })
    expect(roundTrip(expired)).not.toBeNull()
    expect(consumeRestCue(expired, null, T + 10000, true, true).play).toBe(false)
  })
  it('skipRest at expiry wins over an expired cue and a second tap does not reset the cooldown', () => {
    const skipped = act(log(running()), { type: 'skipRest' }, T + 15000)
    expect(skipped).toMatchObject({ phase: 'set', cooldownUntil: T + 15600, lastRestEnded: { cause: 'skipped', seq: 1 } })
    const twice = act(skipped, { type: 'skipRest' }, T + 15100)
    expect(twice.lastRestEnded).toBe(skipped.lastRestEnded)
    expect(twice.cooldownUntil).toBe(T + 15600)
    expect(log(twice, T + 15599).slots).toBe(twice.slots)
    expect(log(twice, T + 15600).slots[0][1].s).toBe('done')
    expect(consumeRestCue(skipped, null, T + 15000, true, true).play).toBe(false)
  })
  it('rest adjustments settle elapsed time, clamp to ten minutes and can end paused rests', () => {
    let rest = act(log(running(600)), { type: 'adjustRest', deltaSeconds: 15 }, T + 1000)
    expect(rest.rest).toEqual({ exercise: 0, totalMs: 600000, elapsedMs: 1000 })
    rest = act(log(running(15)), { type: 'adjustRest', deltaSeconds: -15 }, T + 1000)
    expect(rest).toMatchObject({ phase: 'set', activeMs: 1000, cooldownUntil: T + 1600, lastRestEnded: { cause: 'adjusted' } })
    expect(log(rest, T + 1599).slots).toBe(rest.slots)
    const paused = act(log(running()), { type: 'pause' }, T + 2000)
    const extended = act(paused, { type: 'adjustRest', deltaSeconds: 15 }, T + 5000)
    expect(extended.rest).toEqual({ exercise: 0, totalMs: 30000, elapsedMs: 2000 })
    const skipped = act(extended, { type: 'skipRest' }, T + 6000)
    expect(skipped).toMatchObject({ status: 'paused', phase: 'set', activeMs: 2000, cooldownUntil: T + 6600 })
    const adjusted = act(act(extended, { type: 'adjustRest', deltaSeconds: -15 }), { type: 'adjustRest', deltaSeconds: -15 })
    expect(adjusted).toMatchObject({ status: 'paused', phase: 'set', lastRestEnded: { cause: 'adjusted' } })
  })
  it('goTo clears undo/cooldown, chooses first pending or last completed set', () => {
    const session = log(running(0))
    const moved = act(session, { type: 'goTo', exercise: 0 })
    expect(moved).toMatchObject({ cursor: { exercise: 0, set: 1 }, undo: null, cooldownUntil: null })
    expect(act(moved, { type: 'goTo', exercise: 99 })).toBe(moved)
    const p = program(0, 1)
    p.exercises.push({ ...p.exercises[0], id: 'other' })
    const next = log(act(createStrengthSession(p), { type: 'start', id: 'one' }))
    expect(act(next, { type: 'goTo', exercise: 0 }).cursor).toEqual({ exercise: 0, set: 0 })
  })
  it('the cap wins over rest expiry, finishes at its exact boundary, and round-trips', () => {
    const base = { ...log(running(1)), activeMs: MAX_STRENGTH_MS - 1000 }
    for (const delta of [1000, 1001, 1e9]) {
      const capped = settleStrength(base, T + delta)
      expect(capped).toMatchObject({ status: 'completed', activeMs: MAX_STRENGTH_MS, finishedAt: T + 1000, phase: 'set', rest: null, anchorAt: null, undo: null, ended: 'early', lastRestEnded: { cause: 'finished' } })
      expect(roundTrip(capped)).toEqual({ ...capped, lastRestEnded: null })
      expect(parseStrengthRecord(toStrengthRecord(capped))).toEqual(toStrengthRecord(capped))
      expect(toStrengthRecord(capped)?.activeSeconds).toBe(43200)
      expect(consumeRestCue(capped, null, T + delta, true, true).play).toBe(false)
    }
  })
  it('cap completion timestamp cannot precede startedAt even with a restored earlier anchor', () => {
    const session = { ...running(), anchorAt: T - 2000, activeMs: MAX_STRENGTH_MS - 1000 }
    expect(parseStrengthSession(serializeStrength(session))).not.toBeNull()
    expect(settleStrength(session, T).finishedAt).toBe(T)
  })
  it('finishEarly clears a rest without any expired cue, reset keeps the chosen program', () => {
    const early = act(log(running(1)), { type: 'finishEarly' }, T + 2000)
    expect(early).toMatchObject({ status: 'completed', ended: 'early', phase: 'set', rest: null, anchorAt: null, undo: null, finishedAt: T + 2000, lastRestEnded: { cause: 'finished' } })
    expect(act(early, { type: 'reset' })).toEqual(createStrengthSession(early.program))
    expect(act(early, { type: 'select', program: BUILT_IN_STRENGTH_PROGRAMS[1] })).toEqual(createStrengthSession(BUILT_IN_STRENGTH_PROGRAMS[1]))
  })
})

describe('defensive strength session persistence', () => {
  it('round-trips every status and strips all transients even if supplied by storage', () => {
    for (const session of [createStrengthSession(program()), running(), log(running()), act(running(), { type: 'pause' }), log(running(0, 1)), act(running(), { type: 'finishEarly' })]) {
      const serialized = serializeStrength(session)
      for (const key of ['undo', 'cooldownUntil', 'lastRestEnded']) expect(serialized).not.toHaveProperty(key)
      expect(roundTrip(session)).toEqual({ ...session, undo: null, cooldownUntil: null, lastRestEnded: null })
      expect(parseStrengthSession({ ...serialized, undo: 'corrupt', cooldownUntil: 'corrupt', lastRestEnded: 'corrupt' })).toEqual(roundTrip(session))
    }
  })
  it.each([
    { version: 2 }, { kind: 'interval' }, { status: 'unknown' }, { status: ['running'] }, { program: {} }, { id: null },
    { id: '' }, { startedAt: Infinity }, { startedAt: -1 }, { anchorAt: null }, { anchorAt: Infinity }, { activeMs: -1 },
    { activeMs: MAX_STRENGTH_MS }, { activeMs: NaN }, { finishedAt: T }, { ended: 'early' }, { phase: 'bad' },
    { slots: [] }, { slots: [[{ s: 'pending' }]] }, { cursor: { exercise: 1, set: 0 } }, { cursor: { exercise: 0, set: 3 } },
    { cursor: { exercise: 0.5, set: 0 } }, { rest: { totalMs: 10, elapsedMs: 0 } }, { phase: 'rest', rest: null },
    { phase: 'rest', rest: { totalMs: 0, elapsedMs: 0 } }, { phase: 'rest', rest: { totalMs: 600001, elapsedMs: 0 } },
    { phase: 'rest', rest: { totalMs: 10, elapsedMs: 10 } }, { phase: 'rest', rest: { totalMs: 10, elapsedMs: -1 } },
    { phase: 'rest', rest: { totalMs: Infinity, elapsedMs: 0 } }, { phase: 'rest', rest: { totalMs: 10, elapsedMs: NaN } },
  ])('rejects corrupt running invariants %j', (patch) => expect(parseStrengthSession({ ...serializeStrength(running()), ...patch })).toBeNull())
  it('rejects all idle/completed/paused and slot inconsistencies', () => {
    const idle = createStrengthSession(program(0, 1))
    const completed = log(running(0, 1))
    const paused = act(running(), { type: 'pause' })
    for (const patch of [{ id: 'bad' }, { startedAt: T }, { anchorAt: T }, { activeMs: 1 }, { ended: 'all' }, { finishedAt: T }, { phase: 'rest', rest: { totalMs: 10, elapsedMs: 0 } }, { slots: [[{ s: 'skipped', at: T }]] }]) expect(parseStrengthSession({ ...idle, ...patch })).toBeNull()
    for (const patch of [{ finishedAt: null }, { finishedAt: T - 1 }, { ended: 'partial' }, { ended: null }, { anchorAt: T }, { activeMs: MAX_STRENGTH_MS + 1 }, { phase: 'rest', rest: { totalMs: 10, elapsedMs: 0 } }]) expect(parseStrengthSession({ ...completed, ...patch })).toBeNull()
    for (const patch of [{ anchorAt: T }, { activeMs: MAX_STRENGTH_MS }, { finishedAt: T }, { ended: 'early' }]) expect(parseStrengthSession({ ...paused, ...patch })).toBeNull()
    for (const bad of [{ s: 'bad' }, { s: 'skipped', at: T - 1 }, { s: 'skipped', at: Infinity }, { s: 'done', ...values, at: T, reps: 0 }, { s: 'done', ...values, at: T, weight: 501 }, { s: 'done', ...values }]) expect(parseStrengthSession({ ...running(0, 1), slots: [[bad]] })).toBeNull()
    for (const status of ['running', 'paused']) expect(parseStrengthSession({ ...completed, status, anchorAt: status === 'running' ? T : null, finishedAt: null, ended: null })).toBeNull()
    expect(parseStrengthSession(null)).toBeNull()
  })
})

describe('strength history, prefill and lineage', () => {
  it.each(['all', 'partial', 'early'] as const)('round-trips %s records without losing slot positions', (ended) => {
    const slots: RecordSlot[] = [done(40, 'kg'), ended === 'all' ? done(80, 'lb') : { s: ended === 'early' ? 'pending' : 'skipped' }]
    const value = record(slots)
    expect(parseStrengthRecord(JSON.parse(JSON.stringify(value)))).toMatchObject({ ended, exercises: [{ slots }] })
    expect(parseHistory([value, value])).toHaveLength(1)
  })
  it('rejects malformed record metadata, dimensions, duplicate exercise IDs and classification', () => {
    const value = record([done(40)])
    for (const patch of [{ kind: 'other' }, { id: '' }, { id: 'x'.repeat(101) }, { programId: 'bad id' }, { lineage: '' }, { programName: '' }, { programName: 'a'.repeat(61) }, { startedAt: -1 }, { finishedAt: T - 1 }, { finishedAt: Infinity }, { activeSeconds: 43201 }, { activeSeconds: 1.5 }, { activeSeconds: -1 }, { ended: 'early' }, { exercises: [] }, { exercises: Array(21).fill(value.exercises[0]) }, { exercises: [value.exercises[0], value.exercises[0]] }]) expect(parseStrengthRecord({ ...value, ...patch })).toBeNull()
    for (const patch of [{ id: '' }, { name: '' }, { name: 'a'.repeat(51) }, { load: ['total'] }, { load: 'other' }, { side: 'other' }, { slots: [] }, { slots: Array(11).fill(done(10)) }, { slots: [{ s: 'done', ...values, weight: 1000 }] }, { slots: [{ s: 'other' }] }]) expect(parseStrengthRecord({ ...value, exercises: [{ ...value.exercises[0], ...patch }] })).toBeNull()
    expect(parseStrengthRecord(null)).toBeNull()
    expect(parseHistory([{ ...value, kind: 'unknown' }])).toEqual([])
  })
  it('prefers last time same-set over this time, then this time over last done, then defaults', () => {
    const current = log(running(0))
    const cursor = { exercise: 0, set: 1 }
    const previous = record([done(30), done(50, 'kg', 9), done(60)])
    expect(prefillSet(current, cursor, [previous], 'kg')).toMatchObject({ weight: 50, reps: 9 })
    const missing = record([done(30), { s: 'skipped' }, done(60)])
    expect(prefillSet(current, cursor, [missing], 'kg')).toMatchObject({ weight: 40, previous: done(60) })
    expect(prefillSet(running(), cursor, [missing], 'kg')).toMatchObject({ weight: 60 })
    expect(prefillSet(running(), cursor, [], 'kg')).toMatchObject({ weight: null, reps: 6, previous: null })
    const added = createStrengthSession({ ...program(), exercises: [{ ...program().exercises[0], load: 'added' }] })
    expect(prefillSet(added, cursor, [], 'kg').weight).toBe(0)
  })
  it('searches back past early/no-done records for this exercise, but stops at the newest qualifying record', () => {
    const old = record([done(30), done(40), done(50)], { id: 'old' })
    const early = record([{ s: 'pending' }], { id: 'early', finishedAt: T + 3000 })
    const other = record([done(100)], { id: 'other', finishedAt: T + 4000, exercises: [{ ...old.exercises[0], id: 'other-exercise' }] })
    const newer = record([done(60), { s: 'pending' }], { id: 'newer', finishedAt: T + 2000 })
    expect(prefillSet(running(), { exercise: 0, set: 1 }, [early, other, old], 'kg').weight).toBe(40)
    expect(prefillSet(running(), { exercise: 0, set: 1 }, [old, newer, other, early], 'kg').weight).toBe(60)
    const copy = createStrengthSession({ ...program(), id: 'copy', basedOn: program().id })
    expect(prefillSet(copy, copy.cursor, [old], 'kg').weight).toBe(30)
    const imported = createStrengthSession({ ...program(), id: 'imported' })
    expect(prefillSet(imported, imported.cursor, [old], 'kg').weight).toBeNull()
  })
  it('converts mixed units with rounding, retains original previous values and leaves overflow blank', () => {
    expect(convertWeight(40, 'kg', 'lb')).toBe(88)
    expect(convertWeight(88, 'lb', 'kg')).toBe(40)
    expect(convertWeight(1100, 'lb', 'kg')).toBe(499)
    expect(convertWeight(500, 'kg', 'lb')).toBeNull()
    expect(convertWeight(null, 'kg', 'lb')).toBeNull()
    expect(convertWeight(49.99, 'kg', 'kg')).toBe(49.99)
    const previous = record([done(500)])
    expect(prefillSet(running(), { exercise: 0, set: 0 }, [previous], 'lb')).toMatchObject({ weight: null, reps: 8, previous: done(500) })
    const mixed = record([done(40), done(100, 'lb')])
    expect(prefillSet(running(), { exercise: 0, set: 1 }, [mixed], 'kg').weight).toBe(45.5)
  })
  it('recommends the day after the latest built-in lineage, regardless of ending, wrapping Day 4', () => {
    expect(nextStrengthDay([])).toBe(1)
    for (let day = 1; day <= 4; day++) {
      const latest = record([{ s: 'pending' }], { lineage: `strength-day-${day}`, programId: 'copy', finishedAt: T + 3000 })
      expect(nextStrengthDay([record([done(1)]), latest, record([done(1)], { lineage: 'import', finishedAt: T + 4000 })])).toBe(day % 4 + 1)
    }
  })
})

describe('rest cue event consumption', () => {
  it('plays a session’s first rest cue exactly once and scopes seq by session ID', () => {
    const expired = tickStrength(log(running(1)), T + 1000)
    expect(expired.lastRestEnded?.seq).toBe(1)
    const first = consumeRestCue(expired, null, T + 1000, true, true)
    expect(first).toEqual({ key: 'session-1:1', play: true })
    expect(consumeRestCue(expired, first.key, T + 1001, true, true).play).toBe(false)
    const next = tickStrength(log(act(createStrengthSession(program(1)), { type: 'start', id: 'session-2' })), T + 1000)
    expect(consumeRestCue(next, first.key, T + 1000, true, true)).toEqual({ key: 'session-2:1', play: true })
    const twice = tickStrength(log(expired, T + 1600), T + 2600)
    expect(twice.lastRestEnded?.seq).toBe(2)
    expect(consumeRestCue(twice, first.key, T + 2600, true, true).play).toBe(true)
  })
  it('consumes hidden/muted/late events, avoids replay after sound toggles, and drops events on reload/selection', () => {
    const expired = tickStrength(log(running(1)), T + 1000)
    for (const [now, sound, visible] of [[T + 1000, false, true], [T + 1000, true, false], [T + 3001, true, true]] as const) {
      const cue = consumeRestCue(expired, null, now, sound, visible)
      expect(cue.play).toBe(false)
      expect(consumeRestCue(expired, cue.key, now, true, true).play).toBe(false)
    }
    expect(consumeRestCue(expired, null, T + 3000, true, true).play).toBe(true)
    expect(restCueKey(roundTrip(expired)!)).toBeNull()
    const completed = act(expired, { type: 'finishEarly' }, T + 1001)
    expect(restCueKey(act(completed, { type: 'select', program: BUILT_IN_STRENGTH_PROGRAMS[1] }))).toBeNull()
    // A mount consumes whatever event was produced by background recovery.
    expect(consumeRestCue(expired, restCueKey(expired), T + 1000, true, true).play).toBe(false)
  })

  it('builds YouTube search links for English, Korean and blank exercise names', () => {
    expect(exerciseYoutubeUrl('Barbell Overhead Press')).toBe(
      'https://www.youtube.com/results?search_query=Barbell+Overhead+Press+exercise+form',
    )
    expect(exerciseYoutubeUrl('  스쿼트  ')).toBe(
      `https://www.youtube.com/results?${new URLSearchParams({ search_query: '스쿼트 운동 자세' })}`,
    )
    expect(exerciseYoutubeUrl('   ')).toBe('https://www.youtube.com/')
  })
})
