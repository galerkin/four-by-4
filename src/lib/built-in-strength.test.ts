import { afterEach, describe, expect, expectTypeOf, it } from 'vitest'
import { DICTIONARIES, setLanguage } from '../i18n'
import { BUILT_IN_PROGRAMS, BUILT_IN_STRENGTH_PROGRAMS, estimatedStrengthMinutes, estimatedStrengthSeconds, isBuiltInId, localizeProgram, NORWEGIAN_PROGRAM, parseProgram, type IntervalProgram, type StrengthExercise, type StrengthProgram } from './programs'

// Independent fixtures from plan §2: id, English name, name shown in Korean mode (also English), sets, reps, rest, load, side.
type ExerciseFixture = [string, string, string, number, number, number, number, StrengthExercise['load'], StrengthExercise['side']?]
const fixtures: ExerciseFixture[][] = [
  [
    ['d1-ohp', 'Barbell Overhead Press', 'Barbell Overhead Press', 3, 6, 8, 150, 'total'],
    ['d1-pullup', 'Weighted Pull-up', 'Weighted Pull-up', 3, 6, 8, 150, 'added'],
    ['d1-dip', 'Parallel Bar Dip', 'Parallel Bar Dip', 3, 8, 10, 120, 'added'],
    ['d1-lat-raise', 'Machine Lateral Raise', 'Machine Lateral Raise', 3, 12, 15, 90, 'total'],
    ['d1-oh-tri', 'Cable Overhead Triceps Extension', 'Cable Overhead Triceps Extension', 3, 10, 12, 90, 'total'],
    ['d1-preacher', 'EZ-Bar Preacher Curl', 'EZ-Bar Preacher Curl', 3, 10, 12, 90, 'total'],
  ],
  [
    ['d2-bss', 'Bulgarian Split Squat', 'Bulgarian Split Squat', 3, 8, 10, 120, 'perHand', 'leg'],
    ['d2-hyperext', 'Weighted Hyperextension', 'Weighted Hyperextension', 3, 10, 12, 120, 'added'],
    ['d2-leg-ext', 'Leg Extension', 'Leg Extension', 3, 10, 15, 90, 'total'],
    ['d2-calf', 'Smith Machine Calf Raise', 'Smith Machine Calf Raise', 4, 10, 15, 60, 'total'],
    ['d2-rev-crunch', 'Reverse Incline Crunch', 'Reverse Incline Crunch', 3, 10, 15, 60, 'added'],
  ],
  [
    ['d3-lying-raise', 'Lying Cable Lateral Raise', 'Lying Cable Lateral Raise', 4, 12, 15, 60, 'total', 'arm'],
    ['d3-row', 'Plate-Loaded Row (Flat)', 'Plate-Loaded Row (Flat)', 3, 8, 10, 120, 'total'],
    ['d3-incline', 'Incline Dumbbell Press', 'Incline Dumbbell Press', 3, 8, 10, 150, 'perHand'],
    ['d3-incline-curl', 'Seated Incline Dumbbell Curl', 'Seated Incline Dumbbell Curl', 3, 10, 12, 90, 'perHand'],
    ['d3-lying-tri', 'Lying Dumbbell Triceps Extension', 'Lying Dumbbell Triceps Extension', 3, 10, 12, 90, 'perHand'],
  ],
  [
    ['d4-pendulum', 'Hack Squat', 'Hack Squat', 4, 8, 10, 150, 'total'],
    ['d4-leg-curl', 'Seated Leg Curl', 'Seated Leg Curl', 3, 10, 12, 90, 'total'],
    ['d4-pulldown', 'Cable Straight-Arm Pulldown', 'Cable Straight-Arm Pulldown', 3, 12, 15, 90, 'total'],
    ['d4-hammer', 'Dumbbell Hammer Curl', 'Dumbbell Hammer Curl', 3, 10, 12, 90, 'perHand'],
    ['d4-rope', 'Cable Rope Triceps Extension', 'Cable Rope Triceps Extension', 3, 10, 12, 90, 'total'],
    ['d4-cable-crunch', 'Kneeling Cable Crunch', 'Kneeling Cable Crunch', 3, 10, 15, 60, 'total'],
  ],
]
const routines = BUILT_IN_PROGRAMS.filter((program) => program.kind === 'strength')

afterEach(() => setLanguage('ko'))

describe('built-in strength registry', () => {
  it('registers exactly 4×4 and the four days, with 22 distinct exercises', () => {
    expect(BUILT_IN_PROGRAMS.map((program) => program.id)).toEqual(['norwegian-4x4', 'k20-kettlebell', 'strength-day-1', 'strength-day-2', 'strength-day-3', 'strength-day-4'])
    expect(BUILT_IN_PROGRAMS[0]).toBe(NORWEGIAN_PROGRAM)
    expect(routines.map((program) => program.exercises.length)).toEqual([6, 5, 5, 6])
    const ids = routines.flatMap((program) => program.exercises.map((exercise) => exercise.id))
    expect(ids).toHaveLength(22)
    expect(new Set(ids).size).toBe(22)
    expect(routines.map((program) => program.exercises.reduce((sum, exercise) => sum + exercise.sets, 0))).toEqual([18, 16, 16, 19])
  })

  it.each(['ko', 'en'] as const)('pins all 22 %s names, exercise order and training defaults', (language) => {
    setLanguage(language)
    expect(Object.keys(DICTIONARIES[language].builtInStrength.exercises)).toEqual(fixtures.flat().map(([id]) => id))
    for (const [index, routine] of routines.entries()) {
      const localized = localizeProgram(routine)
      const expected = fixtures[index].map(([id, en, ko, sets, min, max, restSeconds, load, side]) => ({
        id, name: language === 'ko' ? ko : en, sets, reps: { min, max }, restSeconds, load, ...(side ? { side } : {}),
      }))
      // Compare every non-cue field exactly; cues are localized guidance authored for this milestone.
      expect(localized.exercises.map((exercise) => ({
        id: exercise.id, name: exercise.name, sets: exercise.sets, reps: exercise.reps,
        restSeconds: exercise.restSeconds, load: exercise.load, ...(exercise.side ? { side: exercise.side } : {}),
      }))).toEqual(expected)
      expect(parseProgram(localized)).toEqual(localized)
      expect(localized.description.length).toBeGreaterThan(0)
      for (const exercise of localized.exercises) {
        expect(exercise.cue?.length).toBeGreaterThan(0)
        expect(exercise.cue!.length).toBeLessThanOrEqual(200)
        expect(/[가-힣]/.test(exercise.cue!)).toBe(language === 'ko')
      }
    }
    expect(routines.map((routine) => localizeProgram(routine).name)).toEqual(language === 'ko'
      ? ['Day 1 – 상체 1', 'Day 2 – 하체', 'Day 3 – 상체 2', 'Day 4 – 전신']
      : ['Day 1 – Upper 1', 'Day 2 – Lower', 'Day 3 – Upper 2', 'Day 4 – Full Body'])
  })

  it('localizes saved programs by id, without changing data, lineage or the source object', () => {
    const saved = structuredClone(routines[0])
    const original = structuredClone(saved)
    setLanguage('en')
    const localized = localizeProgram({ ...saved, basedOn: 'source', customField: true })
    expectTypeOf(localized).toExtend<StrengthProgram>()
    expectTypeOf(localized.customField).toBeBoolean()
    expect(localized.basedOn).toBe('source')
    expect(localized.exercises[0].name).toBe('Barbell Overhead Press')
    expect(localized.exercises[0].cue).not.toBe(saved.exercises[0].cue)
    setLanguage('ko')
    expect(localizeProgram(localized)).toEqual({ ...original, basedOn: 'source', customField: true })
    expect(saved).toEqual(original)
  })

  it('looks up exercise text by id rather than position and preserves unknown exercises', () => {
    const routine = routines[0]
    const extra = { ...routine.exercises[0], id: 'extra', name: 'My exercise', cue: 'My cue' }
    setLanguage('en')
    const localized = localizeProgram({ ...routine, exercises: [routine.exercises[1], extra, routine.exercises[0]] })
    expect(localized.exercises.map((exercise) => exercise.name)).toEqual(['Weighted Pull-up', 'My exercise', 'Barbell Overhead Press'])
    expect(localized.exercises[1]).toEqual(extra)
  })

  it('leaves user programs unchanged, even when they have built-in lineage or exercise IDs', () => {
    const custom = { ...routines[0], id: 'custom-strength', basedOn: routines[0].id }
    setLanguage('en')
    expect(localizeProgram(custom)).toBe(custom)
    const wrongKind = { ...routines[0], id: NORWEGIAN_PROGRAM.id }
    expect(localizeProgram(wrongKind)).toBe(wrongKind)
  })

  it('keeps interval type inference and localizes explicit interval kinds too', () => {
    setLanguage('en')
    const legacy = localizeProgram(NORWEGIAN_PROGRAM)
    expectTypeOf(legacy).toEqualTypeOf<IntervalProgram>()
    const explicit = localizeProgram({ ...NORWEGIAN_PROGRAM, kind: 'interval' as const })
    expect(explicit).toEqual({ ...legacy, kind: 'interval' })
    expect(legacy.name).toBe('Norwegian 4×4')
  })
})

describe('fixed strength duration estimates', () => {
  it.each([[0, 2790, 47], [1, 2205, 37], [2, 2400, 40], [3, 2655, 44]])('pins routine index %i to %i seconds (about %i minutes)', (index, seconds, minutes) => {
    expect(estimatedStrengthSeconds(routines[index])).toBe(seconds)
    expect(Math.round(estimatedStrengthSeconds(routines[index]) / 60)).toBe(minutes)
  })

  it('rests after the finished exercise, including transitions, but not the final set', () => {
    const exercise = routines[0].exercises[0]
    const program: StrengthProgram = {
      ...routines[0], exercises: [
        { ...exercise, id: 'one', sets: 2, restSeconds: 120 },
        { ...exercise, id: 'two', sets: 1, restSeconds: 600 },
      ],
    }
    expect(estimatedStrengthSeconds(program)).toBe(45 + 120 + 45 + 120 + 45)
    expect(estimatedStrengthSeconds({ ...program, exercises: [program.exercises[1]] })).toBe(45)
  })

  it.each(['leg', 'arm'] as const)('uses 90 seconds per %s set and permits zero rest', (side) => {
    const exercise = { ...routines[0].exercises[0], side, sets: 2, restSeconds: 0 }
    expect(estimatedStrengthSeconds({ ...routines[0], exercises: [exercise] })).toBe(180)
    expect(estimatedStrengthSeconds({ ...routines[0], exercises: [{ ...exercise, restSeconds: 120 }] })).toBe(300)
  })
})

describe('exercise names', () => {
  it('shows built-in exercise names in English in both languages; cues stay localized', () => {
    expect(DICTIONARIES.ko.builtInStrength.exercises['d1-ohp'].name).toBe('Barbell Overhead Press')
    for (const [id, exercise] of Object.entries(DICTIONARIES.ko.builtInStrength.exercises)) {
      expect(exercise.name).toBe(DICTIONARIES.en.builtInStrength.exercises[id as keyof typeof DICTIONARIES.en.builtInStrength.exercises].name)
      expect(exercise.name).not.toMatch(/[가-힣]/)
    }
  })
})

describe('registry helpers and review follow-ups', () => {
  it('exposes the four days as typed strength programs and recognises every built-in id', () => {
    expect(BUILT_IN_STRENGTH_PROGRAMS.map((program) => program.id)).toEqual(['strength-day-1', 'strength-day-2', 'strength-day-3', 'strength-day-4'])
    expect(BUILT_IN_STRENGTH_PROGRAMS).toEqual(routines)
    expect(['norwegian-4x4', 'strength-day-1', 'strength-day-4'].every(isBuiltInId)).toBe(true)
    expect(isBuiltInId('custom-strength')).toBe(false)
    expect(Object.isFrozen(BUILT_IN_PROGRAMS)).toBe(true)
  })

  it('pins the dictionary routine keys in both languages', () => {
    for (const language of ['ko', 'en'] as const) {
      expect(Object.keys(DICTIONARIES[language].builtInStrength.routines)).toEqual(['strength-day-1', 'strength-day-2', 'strength-day-3', 'strength-day-4'])
    }
  })

  it('copies only schema fields from the dictionaries', () => {
    for (const language of ['ko', 'en'] as const) {
      setLanguage(language)
      for (const program of BUILT_IN_STRENGTH_PROGRAMS) {
        const localized = localizeProgram(program)
        expect(Object.keys(localized).sort()).toEqual(Object.keys(program).sort())
        expect(parseProgram(localized)).toEqual(localized)
        localized.exercises.forEach((exercise, index) => expect(Object.keys(exercise).sort()).toEqual(Object.keys(program.exercises[index]).sort()))
      }
    }
  })

  it('does not localize an interval program that reuses a strength built-in id', () => {
    const impostor: IntervalProgram = { ...NORWEGIAN_PROGRAM, id: 'strength-day-1', name: 'Mine' }
    expect(localizeProgram(impostor)).toBe(impostor)
  })

  it('rounds the displayed estimate to whole minutes', () => {
    expect(BUILT_IN_STRENGTH_PROGRAMS.map(estimatedStrengthMinutes)).toEqual([47, 37, 40, 44])
  })

  it('summarises strength programs with correct Korean and English plurals', () => {
    expect(DICTIONARIES.ko.library.strengthSummary(6, 18)).toBe('6개 운동 · 18세트')
    expect(DICTIONARIES.en.library.strengthSummary(6, 18)).toBe('6 exercises · 18 sets')
    expect(DICTIONARIES.en.library.strengthSummary(1, 1)).toBe('1 exercise · 1 set')
    expect(DICTIONARIES.ko.library.strengthEditingNote).toMatch(/준비 중/)
    expect(DICTIONARIES.en.library.strengthEditingNote).toMatch(/coming soon/)
  })

  it('keeps cues to form advice; load and side notes belong to the set screen', () => {
    for (const language of ['ko', 'en'] as const) {
      for (const { cue } of Object.values(DICTIONARIES[language].builtInStrength.exercises)) {
        expect(cue).not.toMatch(/덤벨 1개|맨몸|양쪽을 마친|per dumbbell|bodyweight|both sides/i)
      }
    }
  })
})
