import type { RefObject } from 'react'
import { ExternalLink } from 'lucide-react'
import { useT } from '../i18n'
import { guideFor } from '../lib/exerciseGuide'
import type { StrengthExercise } from '../lib/programs'
import { exerciseYoutubeUrl } from '../lib/strength'
import { ExerciseFigure } from './ExerciseFigure'
import rowBack from '../assets/row-back.svg'
import { Modal } from './Modal'

export function ExerciseGuideSheet({ exercise, programId, returnFocusTo, onClose }: {
  exercise: StrengthExercise; programId: string; returnFocusTo?: RefObject<HTMLElement | null>; onClose: () => void
}) {
  const all = useT()
  const tx = all.strength.guide
  const guide = guideFor(programId, exercise.id, all.exerciseGuides)
  return <Modal className="strength-modal exercise-guide-sheet" title={exercise.name} subtitle={tx.title} returnFocusTo={returnFocusTo} onClose={onClose}>
    {guide ? <>
      <ExerciseFigure fig={guide.fig} label={tx.figure(exercise.name)} startLabel={tx.start} endLabel={tx.end} />
      <p className="guide-legend">{tx.legend}{guide.fig.spine === 'supported' && ` ${tx.padContact}`}</p>
      {guide.fig.backInset && <figure className="guide-back-map">
        <img src={rowBack} width="128" height="102" alt="" />
        <figcaption><strong>{tx.backMap}</strong><ol><li>{tx.upperBack}</li><li>{tx.lats}</li></ol></figcaption>
      </figure>}
      <dl className="guide-cues">
        <div className="guide-cue guide-cue-target"><dt>{tx.target}</dt><dd>{guide.text.target}</dd></div>
        <div className="guide-cue guide-cue-form"><dt>{tx.spine}</dt><dd>{guide.text.spine}</dd></div>
        <div className="guide-cue guide-cue-form"><dt>{tx.joint}</dt><dd>{guide.text.joint}</dd></div>
      </dl>
      <ol className="form-steps">{guide.text.steps.map((step, index) => <li key={index}><strong>{tx.steps[index]}</strong><span>{step}</span></li>)}</ol>
    </> : <>
      <p className="guide-none">{tx.none}</p>
      {exercise.cue && <p className="guide-cue-text">{exercise.cue}</p>}
    </>}
    <a className="secondary-button guide-youtube" href={exerciseYoutubeUrl(exercise.name)} target="_blank" rel="noopener noreferrer">
      {tx.youtube}<ExternalLink size={16} aria-hidden="true" />
    </a>
    {guide && <p className="guide-source">{tx.source}</p>}
  </Modal>
}
