import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useT } from '../i18n'
import { figureLayers, phaseAt, poseAt, traceOf, viewBox, type Figure, type Shape } from '../lib/exerciseFigures'

const motionQuery = '(prefers-reduced-motion: reduce)'
const reducedMotion = () => window.matchMedia?.(motionQuery).matches ?? false
function subscribeMotion(onChange: () => void) {
  const query = window.matchMedia?.(motionQuery)
  query?.addEventListener('change', onChange)
  return () => query?.removeEventListener('change', onChange)
}

function ShapeEl({ s }: { s: Shape }) {
  if (s.t === 'line') return <line x1={s.a[0]} y1={s.a[1]} x2={s.b[0]} y2={s.b[1]} strokeWidth={s.w} className={s.c} />
  if (s.t === 'path') return <path d={s.d} strokeWidth={s.w} className={s.c} />
  if (s.t === 'circle') return <circle cx={s.p[0]} cy={s.p[1]} r={s.r} className={s.c} />
  if (s.t === 'rect') return <rect x={s.x} y={s.y} width={s.w} height={s.h} rx={2} className={s.c} />
  return <text x={s.p[0]} y={s.p[1]} className={s.c}>{s.s}</text>
}

function Frame({ fig, t, trace }: { fig: Figure; t: number; trace: ReturnType<typeof traceOf> }) {
  const layers = figureLayers(fig, poseAt(fig, t), t, trace)
  const list = (shapes: Shape[], key: string) => shapes.map((s, i) => <ShapeEl key={`${key}${i}`} s={s} />)
  return <>
    {list(layers.back, 'b')}{list(layers.body, 'y')}
    <g className="fig-glow">{list(layers.target, 'g')}</g>{list(layers.target, 't')}
    {list(layers.front, 'f')}{list(layers.guide, 'u')}
  </>
}

/** C + E: animated silhouette with highlighted muscles; static start/end frames when motion is reduced. */
export function ExerciseFigure({ fig, label, startLabel, endLabel }: { fig: Figure; label: string; startLabel: string; endLabel: string }) {
  const trace = useMemo(() => traceOf(fig), [fig])
  const tx = useT().strength.guide
  const systemStill = useSyncExternalStore(subscribeMotion, reducedMotion, () => true)
  const [mode, setMode] = useState<'motion' | 'compare' | null>(null)
  const still = mode ? mode === 'compare' : systemStill
  const [t, setT] = useState(0)
  useEffect(() => {
    if (still) return
    let frame = 0
    const begin = performance.now()
    const tick = (now: number) => { setT(phaseAt(now - begin)); frame = requestAnimationFrame(tick) }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [still])
  return <div className={`form-demonstration${fig.view === 'front' && fig.only ? ' form-overhead' : ''}`}>
    <div className="form-mode" role="group" aria-label={tx.figureMode}>
      <button type="button" aria-pressed={!still} onClick={() => setMode('motion')}>{tx.playMotion}</button>
      <button type="button" aria-pressed={still} onClick={() => setMode('compare')}>{tx.comparePoses}</button>
    </div>
    <div className={`exercise-figure${still ? ' exercise-figure-still' : ''}`} role="img" aria-label={label}>
      {still ? ([0, 1] as const).map((k) => <figure key={k}>
        <svg viewBox={viewBox(fig)} className="fig" aria-hidden="true"><Frame fig={fig} t={k} trace={trace} /></svg>
        <figcaption>{k === 0 ? startLabel : endLabel}</figcaption>
      </figure>) : <svg viewBox={viewBox(fig)} className="fig" aria-hidden="true"><Frame fig={fig} t={t} trace={trace} /></svg>}
    </div>
    {fig.view === 'front' && fig.only && <p className="form-view-label">{tx.overheadView}</p>}
  </div>
}
