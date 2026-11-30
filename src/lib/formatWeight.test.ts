import { describe, expect, it } from 'vitest'
import { formatWeight } from './formatWeight'

describe('formatWeight', () => {
  it.each([
    [null, 'total', 'kg', '맨몸', '—'],
    [0, 'added', 'kg', '맨몸', '맨몸'],
    [0, 'added', 'lb', 'bodyweight', 'bodyweight'],
    [0, 'total', 'kg', '맨몸', '0kg'],
    [40, 'perHand', 'lb', 'bodyweight', '40lb'],
    [1099.99, 'added', 'lb', 'bodyweight', '+1099.99lb'],
    [10, 'added', '', 'bodyweight', '+10'],
  ] as const)('formats %s with %s load and unit %s', (weight, load, unit, bodyweightLabel, expected) => {
    expect(formatWeight(weight, load, unit, bodyweightLabel)).toBe(expected)
  })
})
