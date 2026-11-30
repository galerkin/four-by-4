import { afterEach, describe, expect, it } from 'vitest'
import { setLanguage, t } from '../i18n'
import { parseLibrary, saveToLibrary } from './library'
import { BUILT_IN_PROGRAMS, importProgram, NORWEGIAN_PROGRAM, parseProgram, type IntervalProgram, type StrengthExercise, type StrengthProgram } from './programs'
import { createSession, parseHistory, parseSession, pauseSession, settleSession, startSession, toRecord } from './timer'

const exercise: StrengthExercise = {
  id: 'exercise-1', name: 'Exercise', sets: 3, reps: { min: 6, max: 8 }, restSeconds: 150, load: 'total',
}
const routine: StrengthProgram = {
  schemaVersion: 1, kind: 'strength', id: 'custom-strength', name: 'Routine', description: '', exercises: [exercise],
}
const withExercise = (patch: Record<string, unknown>) => ({ ...routine, exercises: [{ ...exercise, ...patch }] })

afterEach(() => setLanguage('ko'))

describe('strength program validation', () => {
  it('parses the minimal shape without inventing optional fields', () => {
    expect(parseProgram(routine)).toEqual(routine)
    expect(parseProgram(JSON.parse(JSON.stringify(routine)))).toEqual(routine)
    expect(parseProgram(withExercise({ id: 'A', name: 'X', sets: 1, reps: { min: 1, max: 1 }, restSeconds: 0 }))).toEqual({
      ...routine, exercises: [{ ...exercise, id: 'A', name: 'X', sets: 1, reps: { min: 1, max: 1 }, restSeconds: 0 }],
    })
  })

  it('accepts all upper boundaries and 20 distinct exercises', () => {
    const maxExercise: StrengthExercise = {
      id: 'a'.repeat(80), name: '가'.repeat(50), sets: 10, reps: { min: 100, max: 100 },
      restSeconds: 600, load: 'perHand', side: 'leg', cue: '가'.repeat(200),
    }
    const maxRoutine = {
      ...routine, id: 'B'.repeat(80), name: '가'.repeat(60), description: '가'.repeat(180), basedOn: 'c'.repeat(80),
      exercises: [maxExercise, ...Array.from({ length: 19 }, (_, index) => ({ ...maxExercise, id: `exercise_${index}` }))],
    }
    expect(parseProgram(maxRoutine)).toEqual(maxRoutine)
  })

  it.each(['total', 'perHand', 'added'])('accepts load %s', (load) => {
    expect(parseProgram(withExercise({ load }))).toEqual(withExercise({ load }))
  })

  it.each(['leg', 'arm'])('accepts side %s', (side) => {
    expect(parseProgram(withExercise({ side }))).toEqual(withExercise({ side }))
  })

  it('trims text, permits an empty cue, and strips unsupported data', () => {
    expect(parseProgram({
      ...routine, name: ' Routine ', description: ' Description ', extra: true, steps: NORWEGIAN_PROGRAM.steps,
      exercises: [{ ...exercise, name: ' Exercise ', cue: ' ', extra: true, reps: { min: 6, max: 8, extra: true } }],
    })).toEqual({ ...routine, description: 'Description', exercises: [{ ...exercise, cue: '' }] })
  })

  it.each([undefined, null, {}, 'exercise', [], Array(21).fill(exercise)])('rejects an invalid exercise list (%j)', (exercises) => {
    expect(() => parseProgram({ ...routine, exercises })).toThrow(t().errors.exerciseCount)
  })

  it.each([null, [], false, 'exercise', 1])('rejects a non-object exercise (%j)', (value) => {
    expect(() => parseProgram({ ...routine, exercises: [value] })).toThrow(t().errors.exerciseId(t().errors.exerciseLabel(1)))
  })

  it.each(['', 'a'.repeat(81), 'with space', 'a/b', '가', '<script>', null, 1])('rejects an invalid exercise id (%j)', (id) => {
    expect(() => parseProgram(withExercise({ id }))).toThrow(t().errors.exerciseId(t().errors.exerciseLabel(1)))
  })

  it('rejects duplicate exercise IDs and accepts valid ID characters', () => {
    expect(() => parseProgram({ ...routine, exercises: [exercise, exercise] })).toThrow(t().errors.exerciseId(t().errors.exerciseLabel(2)))
    expect(parseProgram(withExercise({ id: 'AZaz09_-' }))).toEqual(withExercise({ id: 'AZaz09_-' }))
  })

  it.each(['', ' ', 'a'.repeat(51), null, 1, undefined])('rejects an invalid exercise name (%j)', (name) => {
    expect(() => parseProgram(withExercise({ name }))).toThrow(t().errors.exerciseText(t().errors.exerciseLabel(1)))
  })

  it.each(['a'.repeat(201), null, 1, false])('rejects an invalid cue (%j)', (cue) => {
    expect(() => parseProgram(withExercise({ cue }))).toThrow(t().errors.exerciseText(t().errors.exerciseLabel(1)))
  })

  it.each([0, -1, 11, 1.5, '3', null, undefined, NaN, Infinity])('rejects invalid sets (%j)', (sets) => {
    expect(() => parseProgram(withExercise({ sets }))).toThrow(t().errors.exerciseSets(t().errors.exerciseLabel(1)))
  })

  it.each([
    null, [], undefined, {}, { min: 8, max: 6 },
    ...[0, -1, 101, 1.5, '6', null, undefined, NaN, Infinity].flatMap((value) => [{ min: value, max: 100 }, { min: 1, max: value }]),
  ])('rejects invalid reps (%j)', (reps) => {
    expect(() => parseProgram(withExercise({ reps }))).toThrow(t().errors.exerciseReps(t().errors.exerciseLabel(1)))
  })

  it.each([-1, 601, 0.5, '150', null, undefined, NaN, Infinity])('rejects invalid rest seconds (%j)', (restSeconds) => {
    expect(() => parseProgram(withExercise({ restSeconds }))).toThrow(t().errors.exerciseRest(t().errors.exerciseLabel(1)))
  })

  it.each(['', 'bodyweight', 'TOTAL', ['total'], null, undefined, 0])('rejects an invalid load (%j)', (load) => {
    expect(() => parseProgram(withExercise({ load }))).toThrow(t().errors.exerciseLoad(t().errors.exerciseLabel(1)))
  })

  it.each(['', 'both', ['arm'], null, 0])('rejects an invalid side (%j)', (side) => {
    expect(() => parseProgram(withExercise({ side }))).toThrow(t().errors.exerciseSide(t().errors.exerciseLabel(1)))
  })

  it.each(['', ' ', 'a'.repeat(81), 'a/b', null, 1])('rejects an invalid lineage id (%j)', (basedOn) => {
    expect(() => parseProgram({ ...routine, basedOn })).toThrow(t().errors.basedOn)
  })

  it.each(['A', 'AZaz09_-', 'strength-day-1', 'a'.repeat(80)])('accepts a valid lineage id (%s)', (basedOn) => {
    expect(parseProgram({ ...routine, basedOn })).toEqual({ ...routine, basedOn })
  })

  it.each([
    { schemaVersion: 2 }, { id: '' }, { id: 'a'.repeat(81) }, { id: 'a/b' },
    { name: '' }, { name: ' ' }, { name: 'a'.repeat(61) }, { name: null },
    { description: 'a'.repeat(181) }, { description: null }, { description: undefined },
  ])('retains the shared program field limits (%j)', (patch) => {
    expect(() => parseProgram({ ...routine, ...patch })).toThrow()
  })

  it.each([null, '', 'unknown', 'Strength', '__proto__', 1, false, ['strength'], {}])('rejects an unknown kind in either shape (%j)', (kind) => {
    for (const program of [routine, NORWEGIAN_PROGRAM]) {
      expect(() => parseProgram({ ...program, kind })).toThrow(t().errors.programKind)
    }
  })

  it.each(['ko', 'en'] as const)('uses %s validation messages for all strength errors', (language) => {
    setLanguage(language)
    const errors = t().errors
    const label = errors.exerciseLabel(1)
    for (const [patch, message] of [
      [{ id: '' }, errors.exerciseId(label)], [{ name: '' }, errors.exerciseText(label)],
      [{ sets: 0 }, errors.exerciseSets(label)], [{ reps: { min: 9, max: 8 } }, errors.exerciseReps(label)],
      [{ restSeconds: 601 }, errors.exerciseRest(label)], [{ load: 'bad' }, errors.exerciseLoad(label)],
      [{ side: 'bad' }, errors.exerciseSide(label)],
    ] as const) expect(() => parseProgram(withExercise(patch))).toThrow(message)
    expect(() => parseProgram({ ...routine, exercises: [] })).toThrow(errors.exerciseCount)
    expect(() => parseProgram({ ...routine, basedOn: '' })).toThrow(errors.basedOn)
    expect(() => parseProgram({ ...routine, kind: 'bad' })).toThrow(errors.programKind)
  })
})

describe('strength kind discriminator', () => {
  it('treats a strength-shaped object without kind as interval and rejects it (no steps)', () => {
    const { kind: _kind, ...withoutKind } = BUILT_IN_PROGRAMS.find((program) => program.kind === 'strength') as StrengthProgram
    void _kind
    expect(() => parseProgram(withoutKind)).toThrow()
    expect(() => parseProgram({ ...withoutKind, kind: undefined })).toThrow()
  })

  it('normalises a negative-zero rest to zero', () => {
    const base = BUILT_IN_PROGRAMS.find((program) => program.kind === 'strength') as StrengthProgram
    const parsed = parseProgram(JSON.parse(JSON.stringify({ ...base, exercises: [{ ...base.exercises[0], restSeconds: 0 }] }).replace('"restSeconds":0', '"restSeconds":-0'))) as StrengthProgram
    expect(Object.is(parsed.exercises[0].restSeconds, 0)).toBe(true)
  })
})

describe('strength imports and library protection', () => {
  it('assigns fresh IDs and strips lineage on import, including claimed built-in IDs', () => {
    const source = { ...routine, id: 'strength-day-1', basedOn: 'strength-day-2' }
    const json = JSON.stringify(source)
    const first = importProgram(json)
    const second = importProgram(json)
    expect(first.id).toMatch(/^custom-/)
    expect(second.id).toMatch(/^custom-/)
    expect(first.id).not.toBe(second.id)
    expect(first).toEqual({ ...routine, id: first.id })
    expect(first).not.toHaveProperty('basedOn')
    expect(second).not.toHaveProperty('basedOn')
    expect(source.basedOn).toBe('strength-day-2')
  })

  it('saves, restores and updates custom strength programs without losing lineage', () => {
    const custom = { ...routine, basedOn: 'strength-day-1' }
    const saved = saveToLibrary([], custom)
    expect(saved).toEqual([custom])
    expect(parseLibrary(JSON.parse(JSON.stringify({ version: 1, programs: saved })))).toEqual(saved)
    expect(saveToLibrary(saved, { ...custom, name: 'Updated' })).toEqual([{ ...custom, name: 'Updated' }])
    expect(parseLibrary({ version: 1, programs: [null, custom, custom, { ...custom, exercises: [] }] })).toEqual([custom])
  })

  it('protects every built-in id from saving or parsing, regardless of candidate kind', () => {
    for (const builtin of BUILT_IN_PROGRAMS) {
      for (const candidate of [builtin, { ...routine, id: builtin.id }, { ...NORWEGIAN_PROGRAM, id: builtin.id }]) {
        expect(() => saveToLibrary([], candidate)).toThrow(t().errors.builtInSave)
        expect(parseLibrary({ version: 1, programs: [candidate, routine] })).toEqual([routine])
      }
    }
  })

  it('shares the existing library cap across interval and strength programs', () => {
    const library = Array.from({ length: 20 }, (_, index) => ({ ...(index % 2 ? routine : NORWEGIAN_PROGRAM), id: `custom-${index}` }))
    expect(() => saveToLibrary(library, routine)).toThrow(t().errors.libraryFull(20))
    expect(saveToLibrary(library, { ...routine, id: 'custom-0' })).toHaveLength(20)
    expect(parseLibrary({ version: 1, programs: [...library, routine] })).toEqual(library)
  })
})

describe('M1 interval compatibility', () => {
  const legacy: IntervalProgram = {
    schemaVersion: 1, id: 'legacy', name: 'Legacy', description: 'Saved before kind existed',
    steps: [{ id: 'work', name: 'Work', kind: 'work', durationSeconds: 10, cue: '', target: { min: 85, max: 95 } }],
  }

  it('keeps legacy and explicitly marked interval JSON in the original parsed shape', () => {
    for (const source of [legacy, NORWEGIAN_PROGRAM]) {
      for (const json of [JSON.stringify(source), JSON.stringify({ ...source, kind: 'interval' })]) {
        const parsed = parseProgram(JSON.parse(json))
        expect(parsed).toEqual(source)
        expect(parsed).not.toHaveProperty('kind')
        const imported = importProgram(json)
        expect(imported).toEqual({ ...source, id: imported.id })
      }
    }
    expect(parseLibrary({ version: 1, programs: [legacy] })).toEqual([legacy])
  })

  it('restores legacy idle, running, paused and completed saved data identically', () => {
    const idle = createSession(legacy)
    const running = startSession(idle, 1000, 'legacy-session')
    const paused = pauseSession(running, 2000)
    const completed = settleSession(running, 11000)
    for (const session of [idle, running, paused, completed]) {
      const record = toRecord(session)
      const saved = JSON.parse(JSON.stringify({ version: 1, session, history: record ? [record] : [] }))
      expect(parseSession(saved.session)).toEqual(session)
      expect(parseSession(saved.session)?.program).not.toHaveProperty('kind')
      expect(parseHistory(saved.history)).toEqual(record ? [record] : [])
    }
  })

  it('rejects strength programs in interval sessions even with valid interval steps attached', () => {
    const idle = createSession(legacy)
    for (const program of [routine, { ...routine, steps: legacy.steps }, { ...legacy, kind: 'unknown' }]) {
      expect(parseSession({ ...idle, program })).toBeNull()
    }
  })
})
