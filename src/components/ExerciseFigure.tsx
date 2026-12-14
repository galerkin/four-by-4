import { useEffect, useMemo, useState } from 'react'
import { figureLayers, phaseAt, poseAt, traceOf, viewBox, type Figure, type Shape } from '../lib/exerciseFigures'

function reducedMotion() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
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
  const [still] = useState(reducedMotion)
  const [t, setT] = useState(0)
  useEffect(() => {
    if (still) return
    let frame = 0
    const begin = performance.now()
    const tick = (now: number) => { setT(phaseAt(now - begin)); frame = requestAnimationFrame(tick) }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [still])
  if (still) {
    return <div className="exercise-figure exercise-figure-still" role="img" aria-label={label}>
      {([0, 1] as const).map((k) => <figure key={k}>
        <svg viewBox={viewBox(fig)} className="fig" aria-hidden="true"><Frame fig={fig} t={k} trace={trace} /></svg>
        <figcaption>{k === 0 ? startLabel : endLabel}</figcaption>
      </figure>)}
    </div>
  }
  return <div className="exercise-figure" role="img" aria-label={label}>
    <svg viewBox={viewBox(fig)} className="fig" aria-hidden="true"><Frame fig={fig} t={t} trace={trace} /></svg>
  </div>
}
