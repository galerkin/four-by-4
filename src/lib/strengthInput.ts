import { validSetValues, type WeightUnit } from './strength'

/** Decimal keyboard input only; an empty weight is valid, an empty rep count is not. */
export function parseSetInput(raw: string, field: 'weight' | 'reps', unit: WeightUnit): number | null | undefined {
  const text = raw.trim().replace(',', '.')
  const value = field === 'weight' && !text ? null : Number(text)
  if (text && !(field === 'reps' ? /^\d+$/ : /^\d+(?:\.\d{1,2})?$/).test(text)) return undefined
  const values = { weight: null, reps: 1, unit, [field]: value }
  return validSetValues(values) ? value : undefined
}
