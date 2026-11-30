// @vitest-environment jsdom
import { act, createElement, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BUILT_IN_STRENGTH_PROGRAMS } from '../lib/programs'
import { readPreferences } from '../lib/storage'
import { useWorkout, type WorkoutAction } from './useWorkout'

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const T = 100_000
const program = { ...BUILT_IN_STRENGTH_PROGRAMS[0], exercises: [{ ...BUILT_IN_STRENGTH_PROGRAMS[0].exercises[0], sets: 1, restSeconds: 0 }] }
let root: Root | null
let container: HTMLDivElement
let current: ReturnType<typeof useWorkout> | null

function Harness() {
  const workout = useWorkout()
  useLayoutEffect(() => { current = workout })
  return null
}
function state() {
  if (!current) throw new Error('Harness not mounted')
  return current
}
function dispatch(action: WorkoutAction) { act(() => state().dispatch(action)) }
function mount() {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  act(() => root!.render(createElement(Harness)))
}
function startStrength() {
  dispatch({ type: 'select', program, now: Date.now() })
  dispatch({ type: 'strength', action: { type: 'start', id: 'one', sessionId: null, now: Date.now() } })
}
function complete() {
  dispatch({ type: 'strength', action: { type: 'logSet', sessionId: 'one', expect: { exercise: 0, set: 0 }, values: { reps: 8, weight: 40, unit: 'kg' }, now: Date.now() } })
}
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(T)
  // Node's native localStorage can shadow jsdom's Storage (Node 25+).
  const dom = (globalThis as unknown as { jsdom: { window: Window } }).jsdom
  vi.stubGlobal('localStorage', dom.window.localStorage)
  localStorage.clear()
  current = null
  root = null
})
afterEach(() => {
  act(() => root?.unmount())
  container?.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('useWorkout storage and scheduling', () => {
  it.each(['interval', 'strength'] as const)('1,000 ordinary %s ticks make zero localStorage.setItem calls', (kind) => {
    const writes = vi.spyOn(Storage.prototype, 'setItem')
    mount()
    if (kind === 'strength') startStrength()
    else dispatch({ type: 'toggle', id: 'interval', now: T })
    const original = state()
    writes.mockClear()
    act(() => vi.advanceTimersByTime(250 * 1000))
    expect(state().now).toBe(T + 250000)
    expect(state().strength).toBe(original.strength)
    expect(state().session).toBe(original.session)
    expect(state().history).toBe(original.history)
    expect(writes).toHaveBeenCalledTimes(0)
  })
  it('undo expires five seconds after completion with no interaction or running ticks', () => {
    mount()
    startStrength()
    complete()
    expect(state().strength.status).toBe('completed')
    expect(state().strength.undo).not.toBeNull()
    expect(state().history).toHaveLength(1)
    const writes = vi.spyOn(Storage.prototype, 'setItem')
    act(() => vi.advanceTimersByTime(4999))
    expect(state().strength.undo).not.toBeNull()
    expect(state().now).toBe(T)
    expect(writes).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))
    expect(state().strength.undo).toBeNull()
    expect(state().history).toHaveLength(1)
    expect(state().now).toBe(T + 5000)
    const persisted = JSON.parse(localStorage.getItem('four-by-four:v1:workout')!)
    expect(persisted.strength).not.toHaveProperty('undo')
    expect(persisted.strength).not.toHaveProperty('cooldownUntil')
    expect(persisted.strength).not.toHaveProperty('lastRestEnded')
  })
  it('uses the effective clock for undo expiry even when the wall clock moves backward', () => {
    mount()
    startStrength()
    act(() => vi.advanceTimersByTime(1000))
    vi.setSystemTime(T - 10000)
    complete()
    expect(state().strength.undo?.expiresAt).toBe(T + 6000)
    act(() => vi.advanceTimersByTime(4999))
    expect(state().strength.undo).not.toBeNull()
    act(() => vi.advanceTimersByTime(1))
    expect(state().strength.undo).toBeNull()
    // Expiry must not move the effective clock forward while the wall clock is behind.
    expect(state().now).toBe(T + 1000)
  })
  it('expires undo during a running rest under a backward clock without adding active or rest time', () => {
    const resting = { ...program, exercises: [{ ...program.exercises[0], sets: 2, restSeconds: 60 }] }
    mount()
    dispatch({ type: 'select', program: resting, now: Date.now() })
    dispatch({ type: 'strength', action: { type: 'start', id: 'one', sessionId: null, now: Date.now() } })
    act(() => vi.advanceTimersByTime(1000))
    vi.setSystemTime(T - 30000)
    dispatch({ type: 'strength', action: { type: 'logSet', sessionId: 'one', expect: { exercise: 0, set: 0 }, values: { reps: 8, weight: 40, unit: 'kg' }, now: Date.now() } })
    expect(state().strength.phase).toBe('rest')
    const before = state().strengthPosition
    act(() => vi.advanceTimersByTime(5000))
    expect(state().strength.undo).toBeNull()
    expect(state().now).toBe(T + 1000)
    expect(state().strength.activeMs).toBe(1000)
    expect(state().strength.rest).toEqual({ exercise: 0, totalMs: 60000, elapsedMs: 0 })
    expect(state().strength.lastRestEnded).toBeNull()
    expect(state().strengthPosition).toEqual(before)
  })
  it('replaces the undo timer when a newer undo arrives, keeping the newer one until its own expiry', () => {
    const twoSets = { ...program, exercises: [{ ...program.exercises[0], sets: 3, restSeconds: 0 }] }
    mount()
    dispatch({ type: 'select', program: twoSets, now: Date.now() })
    dispatch({ type: 'strength', action: { type: 'start', id: 'one', sessionId: null, now: Date.now() } })
    dispatch({ type: 'strength', action: { type: 'logSet', sessionId: 'one', expect: { exercise: 0, set: 0 }, values: { reps: 8, weight: 40, unit: 'kg' }, now: Date.now() } })
    const first = state().strength.undo!.expiresAt
    act(() => vi.advanceTimersByTime(3000))
    dispatch({ type: 'strength', action: { type: 'logSet', sessionId: 'one', expect: { exercise: 0, set: 1 }, values: { reps: 8, weight: 40, unit: 'kg' }, now: Date.now() } })
    const second = state().strength.undo!.expiresAt
    expect(second).toBeGreaterThan(first)
    act(() => vi.advanceTimersByTime(2500))
    expect(state().now).toBeGreaterThan(first)
    expect(state().strength.undo?.expiresAt).toBe(second)
    act(() => vi.advanceTimersByTime(2500))
    expect(state().strength.undo).toBeNull()
  })
  it('lets the top-level select leave an idle strength session without a session id', () => {
    mount()
    dispatch({ type: 'select', program, now: Date.now() })
    expect(state().active).toBe('strength')
    expect(state().strength.status).toBe('idle')
    dispatch({ type: 'select', program: { ...program, id: 'other' }, now: Date.now() })
    expect(state().strength.program.id).toBe('other')
  })
  it('cancels an old undo timer when resetting/starting a new session', () => {
    mount()
    startStrength()
    complete()
    dispatch({ type: 'strength', action: { type: 'reset', sessionId: 'one', now: T + 1000 } })
    dispatch({ type: 'strength', action: { type: 'start', id: 'two', sessionId: null, now: T + 1000 } })
    act(() => vi.advanceTimersByTime(5000))
    expect(state().strength.id).toBe('two')
    expect(state().strength.status).toBe('running')
    expect(state().strength.undo).toBeNull()
    expect(state().history).toHaveLength(1)
  })
  it('continues fully in memory when storage access and writes are blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota') })
    expect(() => mount()).not.toThrow()
    startStrength()
    complete()
    expect(state().history).toHaveLength(1)
    expect(state().strength.status).toBe('completed')
    act(() => vi.advanceTimersByTime(5000))
    expect(state().strength.undo).toBeNull()
  })
  it('restores a saved strength envelope, ticking only the active session', () => {
    mount()
    startStrength()
    act(() => root!.unmount())
    container.remove()
    root = null
    vi.setSystemTime(T + 1000)
    mount()
    expect(state().active).toBe('strength')
    expect(state().restored).toBe(true)
    expect(state().strengthPosition.activeMs).toBe(1000)
    act(() => vi.advanceTimersByTime(1000))
    expect(state().strengthPosition.activeMs).toBe(2000)
    expect(state().session.status).toBe('idle')
  })
  it('parses the weight-unit preference with kg fallback', () => {
    for (const [value, expected] of [['kg', 'kg'], ['lb', 'lb'], ['stone', 'kg'], [null, 'kg']] as const) {
      localStorage.setItem('four-by-four:v1:preferences', JSON.stringify({ weightUnit: value }))
      expect(readPreferences().weightUnit).toBe(expected)
    }
  })
})
