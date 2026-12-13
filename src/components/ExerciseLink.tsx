import { ExternalLink } from 'lucide-react'
import { useT } from '../i18n'
import { exerciseYoutubeUrl } from '../lib/strength'

export function ExerciseLink({ name, iconSize = 14 }: { name: string; iconSize?: number }) {
  const tx = useT().strength
  return (
    <a
      className="exercise-link"
      href={exerciseYoutubeUrl(name)}
      target="_blank"
      rel="noopener noreferrer"
      title={tx.youtubeLink(name)}
    >
      {name}
      <ExternalLink className="exercise-link-icon" size={iconSize} aria-hidden="true" />
      <span className="sr-only"> ({tx.youtubeLink(name)})</span>
    </a>
  )
}
