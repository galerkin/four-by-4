import type { Messages } from '../i18n'
import { figureFor } from './exerciseFigures'
import { isBuiltInId } from './programs'

/** The illustrated guide exists only for built-in exercise ids inside built-in routines. */
export function guideFor(programId: string, exerciseId: string, guides: Messages['exerciseGuides']) {
  if (!isBuiltInId(programId) || !Object.hasOwn(guides, exerciseId)) return null
  const fig = figureFor(exerciseId)
  return fig ? { fig, text: guides[exerciseId as keyof typeof guides] } : null
}
