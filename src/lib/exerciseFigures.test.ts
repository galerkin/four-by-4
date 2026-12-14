import { describe, expect, it } from 'vitest'
import { DICTIONARIES } from '../i18n'
import { FIGURE_IDS, figureFor, figureLayers, phaseAt, poseAt, traceOf } from './exerciseFigures'
import { guideFor } from './exerciseGuide'
import { BUILT_IN_STRENGTH_PROGRAMS } from './programs'

const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1])
const builtInIds = BUILT_IN_STRENGTH_PROGRAMS.flatMap((program) => program.exercises.map((exercise) => exercise.id))

describe('exercise form figures', () => {
  it('covers every built-in strength exercise with a figure and a bilingual guide', () => {
    expect([...FIGURE_IDS].sort()).toEqual([...builtInIds].sort())
    for (const [language, messages] of Object.entries(DICTIONARIES)) {
      for (const program of BUILT_IN_STRENGTH_PROGRAMS) {
        for (const exercise of program.exercises) {
          const guide = guideFor(program.id, exercise.id, messages.exerciseGuides)
          expect(guide, `${language} ${exercise.id}`).not.toBeNull()
          const text = [guide!.text.target, guide!.text.spine, guide!.text.joint, ...guide!.text.steps]
          expect(text.every((line) => line.trim().length > 0)).toBe(true)
          expect(text.some((line) => /[가-힣]/.test(line))).toBe(language === 'ko')
        }
      }
    }
  })

  it('does not attach built-in guides to custom routines reusing built-in ids', () => {
    expect(guideFor('custom-routine', 'd1-ohp', DICTIONARIES.ko.exerciseGuides)).toBeNull()
    expect(guideFor('strength-day-1', 'unknown', DICTIONARIES.ko.exerciseGuides)).toBeNull()
  })

  it('keeps keyframes exact, bone lengths constant and anchors fixed while animating', () => {
    for (const id of FIGURE_IDS) {
      const fig = figureFor(id)!
      expect(poseAt(fig, 0)).toBe(fig.keys[0])
      expect(poseAt(fig, 1)).toBe(fig.keys[1])
      const root = fig.poses[0].root
      for (const t of [.25, .5, .75]) {
        const pose = poseAt(fig, t)
        expect(dist(pose[root], fig.keys[0][root]), `${id} root`).toBeLessThan(1e-6)
        for (const bone of fig.bones) {
          if (!pose[bone.from] || !pose[bone.to] || bone.layer === 'hidden') continue
          const expected = dist(fig.keys[0][bone.from], fig.keys[0][bone.to])
          expect(Math.abs(dist(pose[bone.from], pose[bone.to]) - expected), `${id} ${bone.id} @${t}`).toBeLessThan(1.6)
        }
        for (const joint of fig.lin ?? []) {
          const a = fig.keys[0][joint], b = fig.keys[1][joint]
          expect(dist(pose[joint], [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]), `${id} ${joint}`).toBeLessThan(1e-6)
        }
      }
    }
  })

  it('draws red target muscles, green posture guides and a trajectory for every figure', () => {
    for (const id of FIGURE_IDS) {
      const fig = figureFor(id)!
      const layers = figureLayers(fig, poseAt(fig, .5), .5, traceOf(fig))
      expect(layers.target.length, id).toBeGreaterThan(0)
      expect(layers.target.every((shape) => shape.c.startsWith('fig-target')), id).toBe(true)
      expect(layers.guide.some((shape) => shape.c.includes('fig-spine-')), id).toBe(true)
      expect(layers.guide.some((shape) => shape.c === 'fig-trace'), id).toBe(true)
      const points = layers.body.flatMap((shape) => shape.t === 'line' ? [shape.a, shape.b] : shape.t === 'circle' ? [shape.p] : [])
      expect(points.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)), id).toBe(true)
    }
  })

  it('cycles start → end → start with holds at both ends', () => {
    expect(phaseAt(0)).toBe(0)
    expect(phaseAt(499)).toBe(0)
    expect(phaseAt(1600)).toBeCloseTo(1)
    expect(phaseAt(2000)).toBe(1)
    expect(phaseAt(3500)).toBeCloseTo(0)
    expect(phaseAt(3500 + 250)).toBe(0)
    expect(phaseAt(-250)).toBe(phaseAt(3250))
  })
})
