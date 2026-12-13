import { t } from '../i18n'
import { newId } from './ids'

export type StepKind = 'warmup' | 'work' | 'recovery' | 'cooldown'

export interface HeartRateTarget {
  min: number
  max: number
}

export interface ProgramStep {
  id: string
  name: string
  kind: StepKind
  durationSeconds: number
  cue: string
  target?: HeartRateTarget
}

/** A program is data, not executable code. The runner knows nothing about 4×4. */
export type Program = IntervalProgram | StrengthProgram

export interface IntervalProgram {
  schemaVersion: 1
  kind?: 'interval'
  id: string
  name: string
  description: string
  steps: ProgramStep[]
}

export interface StrengthProgram {
  schemaVersion: 1
  kind: 'strength'
  id: string
  name: string
  description: string
  basedOn?: string
  exercises: StrengthExercise[]
}

export interface StrengthExercise {
  id: string
  name: string
  sets: number
  reps: { min: number; max: number }
  restSeconds: number
  load: 'total' | 'perHand' | 'added'
  side?: 'leg' | 'arm'
  cue?: string
}

export const STEP_KINDS: StepKind[] = ['warmup', 'work', 'recovery', 'cooldown']

export const MAX_STEPS = 40
export const MAX_PROGRAM_SECONDS = 6 * 60 * 60
export const MAX_CUSTOM_PROGRAMS = 20

export function createIntervalSteps(options: {
  warmup: number
  work: number
  recovery: number
  rounds: number
  cooldown: number
}): ProgramStep[] {
  const { warmup, work, recovery, rounds, cooldown } = options
  if (!Number.isInteger(rounds) || rounds < 1 || rounds > 20
    || ![warmup, work, recovery, cooldown].every((time) => Number.isInteger(time) && time >= 0 && time <= 7200)
    || work < 5 || [warmup, recovery, cooldown].some((time) => time > 0 && time < 5)) {
    throw new Error(t().errors.recipe)
  }
  const text = t().generated
  const steps: ProgramStep[] = []
  if (warmup > 0) {
    steps.push({ id: 'warmup', kind: 'warmup', name: text.warmup, durationSeconds: warmup, cue: text.cues.warmup })
  }
  for (let round = 1; round <= rounds; round++) {
    steps.push({ id: `work-${round}`, kind: 'work', name: text.work(round), durationSeconds: work, cue: text.cues.work })
    // Recovery belongs BETWEEN rounds, never after the final work interval.
    if (round < rounds && recovery > 0) {
      steps.push({ id: `recovery-${round}`, kind: 'recovery', name: text.recovery, durationSeconds: recovery, cue: text.cues.recovery })
    }
  }
  if (cooldown > 0) {
    steps.push({ id: 'cooldown', kind: 'cooldown', name: text.cooldown, durationSeconds: cooldown, cue: text.cues.cooldown })
  }
  if (steps.length > MAX_STEPS || steps.reduce((sum, step) => sum + step.durationSeconds, 0) > MAX_PROGRAM_SECONDS) {
    throw new Error(t().errors.tooManySteps(MAX_STEPS))
  }
  return steps
}

const NORWEGIAN_ID = 'norwegian-4x4'
const NORWEGIAN_STEPS = createIntervalSteps({ warmup: 600, work: 240, recovery: 180, rounds: 4, cooldown: 300 })

/** The built-in Norwegian 4×4 program, with names and cues in the active language. */
export function norwegianProgram(): IntervalProgram {
  const text = t().builtIn
  return {
    schemaVersion: 1,
    id: NORWEGIAN_ID,
    name: text.name,
    description: text.description,
    steps: NORWEGIAN_STEPS.map((step) => ({
      ...step,
      name: step.kind === 'work' ? text.work(Number(step.id.split('-')[1])) : text[step.kind],
      target: step.kind === 'work' ? { min: 85, max: 95 } : { min: 60, max: 70 },
      cue: text.cues[step.kind],
    })),
  }
}

/** The built-in program as first loaded (Korean is the default language). */
export const NORWEGIAN_PROGRAM: IntervalProgram = norwegianProgram()

const K20_ID = 'k20-kettlebell'
type K20ExerciseKey = keyof ReturnType<typeof t>['builtInK20']['exercises']
const K20_PARTS: readonly (readonly K20ExerciseKey[])[] = [
  ['hand-to-hand-swing', 'walkout-push-up', 'row-r', 'row-l', 'burpee'],
  ['dbl-clean-press', 'kneeling-get-up-r', 'kneeling-get-up-l', 'alternating-clean', 'side-to-side-push-up'],
]

/** The built-in K20 20-minute kettlebell interval program (40s work / 20s rest, 2 rounds × 2 parts). */
export function k20Program(): IntervalProgram {
  const text = t().builtInK20
  const steps: ProgramStep[] = []
  K20_PARTS.forEach((exercises, partIndex) => {
    for (let round = 1; round <= 2; round++) {
      exercises.forEach((key, exerciseIndex) => {
        const entry = text.exercises[key]
        const prefix = `p${partIndex + 1}-r${round}-${exerciseIndex + 1}`
        const isLast = partIndex === K20_PARTS.length - 1 && round === 2 && exerciseIndex === exercises.length - 1
        steps.push({
          id: `${prefix}-work`,
          kind: 'work',
          name: entry.name,
          durationSeconds: 40,
          cue: entry.cue,
          target: { min: 75, max: 85 },
        })
        steps.push(isLast ? {
          id: 'cooldown',
          kind: 'cooldown',
          name: text.cooldown,
          durationSeconds: 20,
          cue: text.cooldownCue,
          target: { min: 60, max: 70 },
        } : {
          id: `${prefix}-rest`,
          kind: 'recovery',
          name: text.rest,
          durationSeconds: 20,
          cue: text.restCue,
          target: { min: 60, max: 70 },
        })
      })
    }
  })
  return { schemaVersion: 1, id: K20_ID, name: text.name, description: text.description, steps }
}

export const K20_PROGRAM: IntervalProgram = k20Program()

function strengthExercise(
  id: keyof ReturnType<typeof t>['builtInStrength']['exercises'],
  sets: number, min: number, max: number, restSeconds: number,
  load: StrengthExercise['load'], side?: StrengthExercise['side'],
): StrengthExercise {
  const text = t().builtInStrength.exercises[id]
  return { id, name: text.name, cue: text.cue, sets, reps: { min, max }, restSeconds, load, ...(side ? { side } : {}) }
}

function strengthProgram(id: keyof ReturnType<typeof t>['builtInStrength']['routines'], exercises: StrengthExercise[]): StrengthProgram {
  const text = t().builtInStrength.routines[id]
  return { schemaVersion: 1, kind: 'strength', id, name: text.name, description: text.description, exercises }
}

/** Day 1–4 strength routines (Korean, as first loaded). Use `localizeProgram` to display them. */
export const BUILT_IN_STRENGTH_PROGRAMS: readonly StrengthProgram[] = Object.freeze([
  strengthProgram('strength-day-1', [
    strengthExercise('d1-ohp', 3, 6, 8, 150, 'total'),
    strengthExercise('d1-pullup', 3, 6, 8, 150, 'added'),
    strengthExercise('d1-dip', 3, 8, 10, 120, 'added'),
    strengthExercise('d1-lat-raise', 3, 12, 15, 90, 'total'),
    strengthExercise('d1-oh-tri', 3, 10, 12, 90, 'total'),
    strengthExercise('d1-preacher', 3, 10, 12, 90, 'total'),
  ]),
  strengthProgram('strength-day-2', [
    strengthExercise('d2-bss', 3, 8, 10, 120, 'perHand', 'leg'),
    strengthExercise('d2-hyperext', 3, 10, 12, 120, 'added'),
    strengthExercise('d2-leg-ext', 3, 10, 15, 90, 'total'),
    strengthExercise('d2-calf', 4, 10, 15, 60, 'total'),
    strengthExercise('d2-rev-crunch', 3, 10, 15, 60, 'added'),
  ]),
  strengthProgram('strength-day-3', [
    strengthExercise('d3-lying-raise', 4, 12, 15, 60, 'total', 'arm'),
    strengthExercise('d3-row', 3, 8, 10, 120, 'total'),
    strengthExercise('d3-incline', 3, 8, 10, 150, 'perHand'),
    strengthExercise('d3-incline-curl', 3, 10, 12, 90, 'perHand'),
    strengthExercise('d3-lying-tri', 3, 10, 12, 90, 'perHand'),
  ]),
  strengthProgram('strength-day-4', [
    strengthExercise('d4-pendulum', 4, 8, 10, 150, 'total'),
    strengthExercise('d4-leg-curl', 3, 10, 12, 90, 'total'),
    strengthExercise('d4-pulldown', 3, 12, 15, 90, 'total'),
    strengthExercise('d4-hammer', 3, 10, 12, 90, 'perHand'),
    strengthExercise('d4-rope', 3, 10, 12, 90, 'total'),
    strengthExercise('d4-cable-crunch', 3, 10, 15, 60, 'total'),
  ]),
])

/** Registry for identity/protection/localization; UI exposure is deliberately separate. */
export const BUILT_IN_PROGRAMS: readonly Program[] = Object.freeze([NORWEGIAN_PROGRAM, K20_PROGRAM, ...BUILT_IN_STRENGTH_PROGRAMS])
export const isBuiltInId = (id: string) => BUILT_IN_PROGRAMS.some((program) => program.id === id)

/**
 * Built-in programs are shown in the active language even if a session saved them in another one.
 * User programs are shown exactly as written.
 */
export function localizeProgram<T extends Program>(program: T): T {
  const builtin = BUILT_IN_PROGRAMS.find((item) => item.id === program.id)
  if (!builtin || (builtin.kind === 'strength') !== (program.kind === 'strength')) return program
  if (program.kind === 'strength') {
    const text = t().builtInStrength
    const routine = Object.hasOwn(text.routines, program.id) ? text.routines[program.id as keyof typeof text.routines] : null
    if (!routine) return program
    const exercises: Record<string, { name: string; cue: string }> = text.exercises
    return {
      ...program, name: routine.name, description: routine.description,
      exercises: program.exercises.map((exercise) => {
        const localized = Object.hasOwn(exercises, exercise.id) ? exercises[exercise.id] : null
        return localized ? { ...exercise, name: localized.name, cue: localized.cue } : exercise
      }),
    }
  }
  const localized = program.id === K20_ID ? k20Program() : norwegianProgram()
  const byId = new Map(localized.steps.map((step) => [step.id, step]))
  return { ...program, name: localized.name, description: localized.description, steps: program.steps.map((step) => ({ ...step, name: byId.get(step.id)?.name ?? step.name, cue: byId.get(step.id)?.cue ?? step.cue })) }
}

export function totalSeconds(program: IntervalProgram): number {
  return program.steps.reduce((sum, step) => sum + step.durationSeconds, 0)
}

/** 45 seconds per set (90 for both sides), plus the finished exercise's rest. */
export function estimatedStrengthSeconds(program: StrengthProgram): number {
  return program.exercises.reduce((sum, exercise, index) => sum
    + exercise.sets * ((exercise.side ? 90 : 45) + exercise.restSeconds)
    - (index === program.exercises.length - 1 ? exercise.restSeconds : 0), 0)
}

/** The estimate shown as “about N min”. */
export const estimatedStrengthMinutes = (program: StrengthProgram) => Math.round(estimatedStrengthSeconds(program) / 60)

export function formatTime(seconds: number): string {
  const rounded = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(rounded / 60).toString().padStart(2, '0')}:${(rounded % 60).toString().padStart(2, '0')}`
}

export function formatDuration(seconds: number): string {
  return t().duration(Math.floor(seconds / 60), seconds % 60)
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function boundedText(value: unknown, max: number, required = true): value is string {
  return typeof value === 'string' && value.length <= max && (!required || value.trim().length > 0)
}

export function validId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value)
}

export function boundedInteger(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

function parseExercises(value: unknown): StrengthExercise[] {
  const errors = t().errors
  if (!Array.isArray(value) || value.length < 1 || value.length > 20) throw new Error(errors.exerciseCount)
  const ids = new Set<string>()
  return value.map((exercise: unknown, index): StrengthExercise => {
    const label = errors.exerciseLabel(index + 1)
    if (!isRecord(exercise) || !validId(exercise.id) || ids.has(exercise.id)) throw new Error(errors.exerciseId(label))
    ids.add(exercise.id)
    if (!boundedText(exercise.name, 50) || (exercise.cue !== undefined && !boundedText(exercise.cue, 200, false))) {
      throw new Error(errors.exerciseText(label))
    }
    if (!boundedInteger(exercise.sets, 1, 10)) throw new Error(errors.exerciseSets(label))
    if (!isRecord(exercise.reps) || !boundedInteger(exercise.reps.min, 1, 100)
      || !boundedInteger(exercise.reps.max, 1, 100) || exercise.reps.min > exercise.reps.max) {
      throw new Error(errors.exerciseReps(label))
    }
    if (!boundedInteger(exercise.restSeconds, 0, 600)) throw new Error(errors.exerciseRest(label))
    if (exercise.load !== 'total' && exercise.load !== 'perHand' && exercise.load !== 'added') throw new Error(errors.exerciseLoad(label))
    if (exercise.side !== undefined && exercise.side !== 'leg' && exercise.side !== 'arm') throw new Error(errors.exerciseSide(label))
    return {
      id: exercise.id, name: exercise.name.trim(), sets: exercise.sets,
      reps: { min: exercise.reps.min, max: exercise.reps.max }, restSeconds: exercise.restSeconds + 0, load: exercise.load,
      ...(exercise.side !== undefined ? { side: exercise.side } : {}),
      ...(exercise.cue !== undefined ? { cue: exercise.cue.trim() } : {}),
    }
  })
}

export function parseProgram(value: unknown): Program {
  if (!isRecord(value) || value.schemaVersion !== 1) throw new Error(t().errors.schema)
  if (value.kind !== undefined && value.kind !== 'interval' && value.kind !== 'strength') throw new Error(t().errors.programKind)
  if (!validId(value.id) || !boundedText(value.name, 60) || !boundedText(value.description, 180, false)) {
    throw new Error(t().errors.programFields)
  }
  if (value.kind === 'strength') {
    if (value.basedOn !== undefined && !validId(value.basedOn)) throw new Error(t().errors.basedOn)
    return {
      schemaVersion: 1, kind: 'strength', id: value.id, name: value.name.trim(), description: value.description.trim(),
      ...(value.basedOn !== undefined ? { basedOn: value.basedOn } : {}), exercises: parseExercises(value.exercises),
    }
  }
  if (!Array.isArray(value.steps) || value.steps.length < 1 || value.steps.length > MAX_STEPS) {
    throw new Error(t().errors.stepCount(MAX_STEPS))
  }
  const ids = new Set<string>()
  const errors = t().errors
  const steps = value.steps.map((step: unknown, index): ProgramStep => {
    const label = errors.stepLabel(index + 1)
    if (!isRecord(step) || !validId(step.id) || ids.has(step.id)) throw new Error(errors.stepId(label))
    ids.add(step.id)
    if (!boundedText(step.name, 50) || !boundedText(step.cue, 200, false)) throw new Error(errors.stepText(label))
    if (typeof step.kind !== 'string' || !STEP_KINDS.includes(step.kind as StepKind)) throw new Error(errors.stepKind(label))
    if (!Number.isInteger(step.durationSeconds) || Number(step.durationSeconds) < 5 || Number(step.durationSeconds) > 7200) {
      throw new Error(errors.stepDuration(label))
    }
    let target: HeartRateTarget | undefined
    if (step.target !== undefined) {
      if (!isRecord(step.target) || !Number.isInteger(step.target.min) || !Number.isInteger(step.target.max)
        || Number(step.target.min) < 40 || Number(step.target.max) > 100 || Number(step.target.min) >= Number(step.target.max)) {
        throw new Error(errors.stepTarget(label))
      }
      target = { min: Number(step.target.min), max: Number(step.target.max) }
    }
    return { id: step.id, name: step.name.trim(), kind: step.kind as StepKind, durationSeconds: Number(step.durationSeconds), cue: step.cue.trim(), ...(target ? { target } : {}) }
  })
  const program: IntervalProgram = { schemaVersion: 1, id: value.id, name: value.name.trim(), description: value.description.trim(), steps }
  if (totalSeconds(program) > MAX_PROGRAM_SECONDS) throw new Error(t().errors.programLength)
  return program
}

export function importProgram(json: string): Program {
  if (new TextEncoder().encode(json).byteLength > 100_000) throw new Error(t().errors.fileSize)
  let value: unknown
  try { value = JSON.parse(json) } catch { throw new Error(t().errors.json) }
  const program = parseProgram(value)
  // Imported files cannot overwrite local programs or inherit a built-in's history.
  if (program.kind === 'strength') delete program.basedOn
  return { ...program, id: newId('custom-') }
}

/** Drops the leading zero of the minutes ("02:31" → "2:31") so the play-mode digits can be larger. */
export const compactTime = (value: string) => value.replace(/^0(?=\d:)/, '')
