import type { StrengthExercise } from './programs'
import type { WeightUnit } from './strength'

export function formatWeight(weight: number | null, load: StrengthExercise['load'], unit: WeightUnit | '', bodyweightLabel: string): string {
  if (weight === null) return '—'
  if (weight === 0 && load === 'added') return bodyweightLabel
  return `${load === 'added' && weight > 0 ? '+' : ''}${weight}${unit}`
}
