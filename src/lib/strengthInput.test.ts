import { describe, expect, it } from 'vitest'
import { parseSetInput } from './strengthInput'

describe('parseSetInput', () => {
  it.each([
    ['', 'weight', 'kg', null], ['  ', 'weight', 'lb', null], ['40,25', 'weight', 'kg', 40.25],
    [' 500 ', 'weight', 'kg', 500], ['1100', 'weight', 'lb', 1100], ['0', 'weight', 'kg', 0],
    ['100', 'reps', 'kg', 100], ['6', 'reps', 'lb', 6],
    ['500.01', 'weight', 'kg', undefined], ['1100.01', 'weight', 'lb', undefined],
    ['1.001', 'weight', 'kg', undefined], ['-1', 'weight', 'lb', undefined],
    ['1e2', 'weight', 'kg', undefined], ['0x10', 'weight', 'kg', undefined],
    ['Infinity', 'weight', 'kg', undefined], ['NaN', 'weight', 'kg', undefined],
    ['', 'reps', 'kg', undefined], ['0', 'reps', 'lb', undefined], ['101', 'reps', 'kg', undefined],
    ['6.0', 'reps', 'kg', undefined], ['6.00', 'reps', 'lb', undefined],
    ['6.5', 'reps', 'kg', undefined], ['abc', 'reps', 'kg', undefined],
  ] as const)('parses %j as %s in %s', (raw, field, unit, expected) => {
    expect(parseSetInput(raw, field, unit)).toBe(expected)
  })
})
