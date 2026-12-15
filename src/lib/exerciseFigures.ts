// Exercise form figures: data-driven 2-keyframe skeletons (C + E design).
// - C: silhouette with the target muscles highlighted (red).
// - E: keyframe animation between start/end poses with a dotted trajectory.
// - Green guides: spine posture (neutral / flexion / supported) and a joint cue (angle / pin / align).
// Pure module with no imports so it can run in Node for a verification gallery.

export type Pt = readonly [number, number]
export type Joints = Record<string, Pt>
export type View = 'side' | 'front'
export type Zone = 'frontDelt' | 'sideDelt' | 'upperChest' | 'chest' | 'lats' | 'upperBack' | 'lowerBack' | 'abs'
  | 'biceps' | 'triceps' | 'forearm' | 'glutes' | 'quads' | 'hamstrings' | 'calves'
export type SpineMode = 'neutral' | 'flexion' | 'supported'
type JointCue = { at: string } & (
  | { kind: 'angle'; between: [string, string]; measure?: 'start' | 'end' | 'both' }
  | { kind: 'pin' }
  | { kind: 'align'; dir: number; phase?: 'start' | 'end' }
)

interface Bone { id: string; from: string; to: string; len: number; w: number; layer: 'far' | 'body' | 'near' | 'hidden' }

const SIDE: Bone[] = [
  { id: 'thigh2', from: 'hip', to: 'knee2', len: 30, w: 9, layer: 'far' },
  { id: 'shin2', from: 'knee2', to: 'ankle2', len: 30, w: 7.5, layer: 'far' },
  { id: 'foot2', from: 'ankle2', to: 'toe2', len: 12, w: 5, layer: 'far' },
  { id: 'upper2', from: 'shoulder', to: 'elbow2', len: 18.5, w: 7, layer: 'far' },
  { id: 'fore2', from: 'elbow2', to: 'hand2', len: 18, w: 6, layer: 'far' },
  { id: 'lumbar', from: 'hip', to: 'spine', len: 22, w: 15, layer: 'body' },
  { id: 'thoracic', from: 'spine', to: 'shoulder', len: 26, w: 15, layer: 'body' },
  { id: 'neck', from: 'shoulder', to: 'head', len: 18, w: 5.5, layer: 'body' },
  { id: 'foot', from: 'ankle', to: 'toe', len: 12, w: 5, layer: 'near' },
  { id: 'shin', from: 'knee', to: 'ankle', len: 30, w: 7.5, layer: 'near' },
  { id: 'thigh', from: 'hip', to: 'knee', len: 30, w: 9, layer: 'near' },
  { id: 'upper', from: 'shoulder', to: 'elbow', len: 18.5, w: 7, layer: 'near' },
  { id: 'fore', from: 'elbow', to: 'hand', len: 18, w: 6, layer: 'near' },
]

const FRONT: Bone[] = [
  { id: 'lumbar', from: 'hip', to: 'spine', len: 21, w: 20, layer: 'body' },
  { id: 'thoracic', from: 'spine', to: 'shoulder', len: 25, w: 22, layer: 'body' },
  { id: 'neck', from: 'shoulder', to: 'head', len: 17, w: 6, layer: 'body' },
  { id: 'clavL', from: 'shoulder', to: 'shL', len: 11, w: 0, layer: 'hidden' },
  { id: 'clavR', from: 'shoulder', to: 'shR', len: 11, w: 0, layer: 'hidden' },
  { id: 'pelvL', from: 'hip', to: 'hipL', len: 6.5, w: 0, layer: 'hidden' },
  { id: 'pelvR', from: 'hip', to: 'hipR', len: 6.5, w: 0, layer: 'hidden' },
  { id: 'thighL', from: 'hipL', to: 'kneeL', len: 31, w: 9.5, layer: 'near' },
  { id: 'shinL', from: 'kneeL', to: 'ankleL', len: 30, w: 7.5, layer: 'near' },
  { id: 'footL', from: 'ankleL', to: 'toeL', len: 7, w: 6, layer: 'near' },
  { id: 'thighR', from: 'hipR', to: 'kneeR', len: 31, w: 9.5, layer: 'near' },
  { id: 'shinR', from: 'kneeR', to: 'ankleR', len: 30, w: 7.5, layer: 'near' },
  { id: 'footR', from: 'ankleR', to: 'toeR', len: 7, w: 6, layer: 'near' },
  { id: 'upperL', from: 'shL', to: 'elbowL', len: 18.5, w: 7, layer: 'near' },
  { id: 'foreL', from: 'elbowL', to: 'handL', len: 18, w: 6, layer: 'near' },
  { id: 'upperR', from: 'shR', to: 'elbowR', len: 18.5, w: 7, layer: 'near' },
  { id: 'foreR', from: 'elbowR', to: 'handR', len: 18, w: 6, layer: 'near' },
]

export const bonesFor = (view: View) => view === 'side' ? SIDE : FRONT

interface PoseSpec { root: string; at: Pt; a: Record<string, number>; s?: Record<string, number> }
type Anchor = Pt | string | { bone: string; t: number; off?: number } | { mix: [Anchor, Anchor, number] }
export type Prop =
  | { k: 'line'; a: Anchor; b: Anchor; w: number; c?: PropClass; z?: 'back' | 'front' }
  | { k: 'circle'; at: Anchor; r: number; d?: Pt; c?: PropClass; z?: 'back' | 'front' }
  | { k: 'rect'; x: number; y: number; w: number; h: number; c?: PropClass; z?: 'back' | 'front' }
  | { k: 'dumbbell'; at: string; bone: string; z?: 'back' | 'front' }
type PropClass = 'gear' | 'fill' | 'pad' | 'cable' | 'plate' | 'floor'

export type FigureSpec = {
  view: View
  box?: readonly [number, number, number, number]
  poses: [PoseSpec, Partial<PoseSpec> & { a: Record<string, number> }]
  lin?: string[]
  /** Intermediate position for a guided bar or machine handle. */
  via?: { joint: string; t: number; at: Pt }
  ik?: [string, string, string][]
  zones: Zone[]
  /** Front view: highlight only this side (single-arm work). */
  only?: 'L' | 'R'
  trace: string
  props: Prop[]
  joint: JointCue
  backInset?: true
} & ({ spine: 'neutral' | 'flexion' } | { spine: 'supported'; contact: [Anchor, Anchor] })

export type Figure = FigureSpec & {
  bones: Bone[]
  keys: [Joints, Joints]
  angles: [Record<string, number>, Record<string, number>]
  scales: [Record<string, number>, Record<string, number>]
  roots: [Pt, Pt]
  signs: Record<string, number>
}

const rad = (deg: number) => deg * Math.PI / 180
const dir = (deg: number): Pt => [Math.cos(rad(deg)), Math.sin(rad(deg))]
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]]
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]]
const mul = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k]
const len = (v: Pt) => Math.hypot(v[0], v[1])
const unit = (v: Pt): Pt => { const l = len(v) || 1; return [v[0] / l, v[1] / l] }
const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const lerpAngle = (a: number, b: number, t: number) => {
  let d = (b - a) % 360
  if (d > 180) d -= 360
  if (d < -180) d += 360
  return a + d * t
}

function defaults(view: View, a: Record<string, number>): Record<string, number> {
  const out = { ...a }
  if (view === 'side') {
    out.lumbar ??= -90
    out.thoracic ??= out.lumbar
    out.neck ??= out.thoracic
    out.upper ??= 90; out.fore ??= 90; out.thigh ??= 90; out.shin ??= 90; out.foot ??= 8
  } else {
    out.lumbar ??= -90
    out.thoracic ??= out.lumbar
    out.neck ??= out.thoracic
    out.clavL ??= out.thoracic - 90; out.clavR ??= out.thoracic + 90
    out.pelvL ??= out.lumbar - 90; out.pelvR ??= out.lumbar + 90
    out.upperL ??= 96; out.foreL ??= 93; out.upperR ??= 84; out.foreR ??= 87
    out.thighL ??= 93; out.shinL ??= 90; out.footL ??= 90
    out.thighR ??= 87; out.shinR ??= 90; out.footR ??= 90
  }
  return out
}

/** Forward kinematics from any root joint; bones without an angle are omitted. */
function fk(bones: Bone[], root: string, at: Pt, angles: Record<string, number>, scale: Record<string, number>, seed: Joints = {}): Joints {
  const pos: Record<string, Pt> = { [root]: at, ...seed }
  const active = bones.filter((bone) => angles[bone.id] !== undefined)
  let changed = true
  while (changed) {
    changed = false
    for (const bone of active) {
      const l = bone.len * (scale[bone.id] ?? 1)
      const d = dir(angles[bone.id])
      if (pos[bone.from] && !pos[bone.to]) { pos[bone.to] = add(pos[bone.from], mul(d, l)); changed = true }
      else if (pos[bone.to] && !pos[bone.from]) { pos[bone.from] = sub(pos[bone.to], mul(d, l)); changed = true }
    }
  }
  return pos
}

export function buildFigure(spec: FigureSpec): Figure {
  const bones = bonesFor(spec.view)
  const [p0, p1raw] = spec.poses
  const a0 = defaults(spec.view, p0.a)
  const a1 = defaults(spec.view, { ...p0.a, ...p1raw.a })
  const s0 = p0.s ?? {}
  const s1 = { ...s0, ...(p1raw.s ?? {}) }
  const r1 = p1raw.root && p1raw.root !== p0.root ? p0.root : p0.root
  const at1 = p1raw.at ?? p0.at
  const k0 = fk(bones, p0.root, p0.at, a0, s0)
  const k1 = fk(bones, r1, at1, a1, s1)
  const signs: Record<string, number> = {}
  for (const [mid, a, b] of spec.ik ?? []) {
    const cross = (k: Joints) => { const v = sub(k[b], k[a]), w = sub(k[mid], k[a]); return v[0] * w[1] - v[1] * w[0] }
    const c = Math.abs(cross(k0)) > 1 ? cross(k0) : cross(k1)
    signs[mid] = c >= 0 ? 1 : -1
  }
  return { ...spec, bones, keys: [k0, k1], angles: [a0, a1], scales: [s0, s1], roots: [p0.at, at1], signs }
}

/** Joint positions at t ∈ [0, 1]: angle-interpolated FK, linear anchors, and two-bone IK. */
export function poseAt(fig: Figure, t: number): Joints {
  if (t <= 0) return fig.keys[0]
  if (t >= 1) return fig.keys[1]
  const [k0, k1] = fig.keys
  const angles: Record<string, number> = {}
  for (const id of Object.keys(fig.angles[0])) angles[id] = lerpAngle(fig.angles[0][id], fig.angles[1][id] ?? fig.angles[0][id], t)
  const scale: Record<string, number> = {}
  for (const id of new Set([...Object.keys(fig.scales[0]), ...Object.keys(fig.scales[1])])) {
    scale[id] = (fig.scales[0][id] ?? 1) + ((fig.scales[1][id] ?? 1) - (fig.scales[0][id] ?? 1)) * t
  }
  const root = fig.poses[0].root
  const seed: Record<string, Pt> = { [root]: lerp(fig.roots[0], fig.roots[1], t) }
  for (const j of fig.lin ?? []) seed[j] = lerp(k0[j], k1[j], t)
  const via = fig.via
  if (via) seed[via.joint] = t <= via.t
    ? lerp(k0[via.joint], via.at, t / via.t)
    : lerp(via.at, k1[via.joint], (t - via.t) / (1 - via.t))
  const mids = new Set((fig.ik ?? []).map(([mid]) => mid))
  // First pass: grow from anchors without crossing IK joints.
  const blocked = fig.bones.filter((bone) => !mids.has(bone.from) && !mids.has(bone.to))
  let pos = fk(blocked, root, seed[root], angles, scale, seed)
  for (const [mid, a, b] of fig.ik ?? []) {
    if (!pos[a] || !pos[b]) continue
    const l1 = len(sub(k0[mid], k0[a])), l2 = len(sub(k0[b], k0[mid]))
    const d = sub(pos[b], pos[a]), dl = Math.max(1e-6, len(d)), v = unit(d)
    const x = (l1 * l1 - l2 * l2 + dl * dl) / (2 * dl)
    const h = Math.sqrt(Math.max(0, l1 * l1 - x * x))
    pos = { ...pos, [mid]: add(add(pos[a], mul(v, x)), mul([-v[1], v[0]], h * fig.signs[mid])) }
  }
  return fk(fig.bones, root, pos[root], angles, scale, pos)
}

// ---------- Shapes ----------

export type Shape =
  | { t: 'line'; a: Pt; b: Pt; w: number; c: string }
  | { t: 'path'; d: string; w: number; c: string }
  | { t: 'circle'; p: Pt; r: number; c: string }
  | { t: 'rect'; x: number; y: number; w: number; h: number; c: string }
  | { t: 'text'; p: Pt; s: string; c: string }
export interface Layers { back: Shape[]; body: Shape[]; target: Shape[]; guide: Shape[]; front: Shape[] }

const r1 = (n: number) => Math.round(n * 10) / 10
const pt = (p: Pt) => `${r1(p[0])} ${r1(p[1])}`

function boneById(fig: Figure, id: string) { return fig.bones.find((bone) => bone.id === id) }
/** Side-view surface normal: "front" of the body for a bone (torso: chest side, limbs: anterior side). */
function frontNormal(fig: Figure, pos: Joints, boneId: string): Pt {
  const bone = boneById(fig, boneId)!
  const d = unit(sub(pos[bone.to], pos[bone.from]))
  const torso = ['lumbar', 'thoracic', 'neck'].includes(boneId)
  return torso ? [-d[1], d[0]] : [d[1], -d[0]]
}
function boneAt(fig: Figure, pos: Joints, boneId: string, t: number, off = 0): Pt {
  const bone = boneById(fig, boneId)!
  const p = lerp(pos[bone.from], pos[bone.to], t)
  return off ? add(p, mul(frontNormal(fig, pos, boneId), off)) : p
}
const isPoint = (anchor: Anchor): anchor is Pt => Array.isArray(anchor)
function resolve(fig: Figure, pos: Joints, anchor: Anchor): Pt {
  if (typeof anchor === 'string') return pos[anchor]
  if (isPoint(anchor)) return anchor
  if ('mix' in anchor) return lerp(resolve(fig, pos, anchor.mix[0]), resolve(fig, pos, anchor.mix[1]), anchor.mix[2])
  return boneAt(fig, pos, anchor.bone, anchor.t, anchor.off)
}
const propClass = (c: PropClass | undefined) => `fig-${c ?? 'gear'}`

function propShapes(fig: Figure, pos: Joints, z: 'back' | 'front'): Shape[] {
  const out: Shape[] = []
  for (const prop of fig.props) {
    if ((prop.z ?? (prop.k === 'dumbbell' ? 'front' : 'back')) !== z) continue
    if (prop.k === 'line') out.push({ t: 'line', a: resolve(fig, pos, prop.a), b: resolve(fig, pos, prop.b), w: prop.w, c: propClass(prop.c) })
    else if (prop.k === 'circle') out.push({ t: 'circle', p: add(resolve(fig, pos, prop.at), prop.d ?? [0, 0]), r: prop.r, c: propClass(prop.c) })
    else if (prop.k === 'rect') out.push({ t: 'rect', x: prop.x, y: prop.y, w: prop.w, h: prop.h, c: propClass(prop.c) })
    else {
      const bone = boneById(fig, prop.bone)!
      const along = unit(sub(pos[bone.to], pos[bone.from])), across: Pt = [-along[1], along[0]]
      const c = pos[prop.at]
      out.push({ t: 'line', a: add(c, mul(across, -6.5)), b: add(c, mul(across, 6.5)), w: 2.4, c: 'fig-gear' })
      for (const side of [-1, 1]) {
        const head = add(c, mul(across, side * 7.5))
        out.push({ t: 'line', a: add(head, mul(along, -3.6)), b: add(head, mul(along, 3.6)), w: 5, c: 'fig-plate' })
      }
    }
  }
  return out
}

const TORSO_W = (fig: Figure) => boneById(fig, 'thoracic')!.w

function zoneShapes(fig: Figure, pos: Joints, zone: Zone): Shape[] {
  const seg = (boneId: string, t0: number, t1: number, side: number, w: number): Shape | null => {
    const bone = boneById(fig, boneId)
    if (!bone || !pos[bone.from] || !pos[bone.to]) return null
    const off = side * Math.max(0, bone.w / 2 - w / 2 + .4)
    const a = boneAt(fig, pos, boneId, t0, off), b = boneAt(fig, pos, boneId, t1, off)
    const axis = unit(sub(b, a)), normal: Pt = [-axis[1], axis[0]]
    const mid = lerp(a, b, .5), belly = mul(normal, w)
    return { t: 'path', d: `M ${pt(a)} Q ${pt(add(mid, belly))} ${pt(b)} Q ${pt(sub(mid, belly))} ${pt(a)} Z`, w: 0, c: 'fig-target fig-muscle' }
  }
  const blob = (p: Pt | undefined, r: number): Shape | null => p ? { t: 'circle', p, r, c: 'fig-target-fill' } : null
  if (fig.view === 'front') {
    const sides = fig.only ? [fig.only] : ['L', 'R']
    const list: (Shape | null)[] = []
    for (const s of sides) {
      if (zone === 'sideDelt' || zone === 'frontDelt') list.push(blob(pos[`sh${s}`], 5.6))
      if (zone === 'biceps' || zone === 'triceps') list.push(seg(`upper${s}`, .2, .85, 0, 4.5))
      if (zone === 'forearm') list.push(seg(`fore${s}`, .1, .7, 0, 4))
      if (zone === 'quads') list.push(seg(`thigh${s}`, .12, .88, 0, 6))
    }
    if (zone === 'chest' || zone === 'upperChest') list.push(seg('thoracic', .45, .9, 0, 14))
    if (zone === 'abs') list.push(seg('lumbar', .05, 1, 0, 8))
    return list.filter((shape): shape is Shape => shape !== null)
  }
  const tw = TORSO_W(fig)
  const back = (boneId: string, t: number, inset: number) => boneAt(fig, pos, boneId, t, -(tw / 2 - inset))
  const list: (Shape | null)[] = []
  switch (zone) {
    case 'frontDelt': list.push(blob(add(pos.shoulder, mul(frontNormal(fig, pos, 'thoracic'), 3)), 5)); break
    case 'sideDelt': list.push(blob(pos.shoulder, 5.6)); break
    case 'upperChest': list.push(seg('thoracic', .55, .95, 1, 6)); break
    case 'chest': list.push(seg('thoracic', .28, .9, 1, 6.5)); break
    case 'lats': list.push(seg('thoracic', .08, .72, -1, 6.5)); break
    case 'upperBack': list.push(seg('thoracic', .5, 1, -1, 6.5)); break
    case 'lowerBack': list.push(seg('lumbar', .05, .95, -1, 5.5)); break
    case 'abs': list.push(seg('lumbar', .05, 1, 1, 5.5), seg('thoracic', 0, .3, 1, 5.5)); break
    case 'biceps': list.push(seg('upper', .15, .85, 1, 4)); break
    case 'triceps': list.push(seg('upper', .15, .85, -1, 4)); break
    case 'forearm': list.push(seg('fore', .1, .7, 0, 4.4)); break
    case 'quads': list.push(seg('thigh', .12, .88, 1, 5)); break
    case 'hamstrings': list.push(seg('thigh', .12, .88, -1, 5)); break
    case 'calves': list.push(seg('shin', .08, .55, -1, 4.6)); break
    case 'glutes': list.push(blob(add(back('lumbar', .08, 3.5), mul(unit(sub(pos.hip, pos.spine)), 1.5)), 5.4)); break
  }
  return list.filter((shape): shape is Shape => shape !== null)
}

function arc(center: Pt, a: Pt, b: Pt, r: number): string {
  const va = unit(sub(a, center)), vb = unit(sub(b, center))
  const p0 = add(center, mul(va, r)), p1 = add(center, mul(vb, r))
  const cross = va[0] * vb[1] - va[1] * vb[0]
  return `M ${pt(p0)} A ${r} ${r} 0 0 ${cross > 0 ? 1 : 0} ${pt(p1)}`
}

function guideShapes(fig: Figure, pos: Joints, t: number): Shape[] {
  const out: Shape[] = []
  // A hatched strip marks the actual support, not a second neutral-spine line.
  if (fig.spine === 'supported') {
    const [a, b] = fig.contact.map((anchor) => resolve(fig, pos, anchor))
    const axis = unit(sub(b, a)), normal: Pt = [-axis[1], axis[0]]
    out.push({ t: 'line', a, b, w: 5, c: 'fig-contact-band fig-spine-supported' })
    for (const s of [.1, .3, .5, .7, .9]) {
      const p = lerp(a, b, s), tick = add(mul(normal, 2.5), mul(axis, 1.4))
      out.push({ t: 'line', a: sub(p, tick), b: add(p, tick), w: 1.4, c: 'fig-guide' })
    }
  } else if (fig.view === 'side') {
    const inset = TORSO_W(fig) / 2 + 2.4
    const pts = [boneAt(fig, pos, 'lumbar', .05, -inset), boneAt(fig, pos, 'lumbar', 1, -inset), boneAt(fig, pos, 'thoracic', .95, -inset)]
    out.push({ t: 'path', d: `M ${pt(pts[0])} L ${pt(pts[1])} L ${pt(pts[2])}`, w: 1.9, c: `fig-guide fig-spine-${fig.spine}` })
    if (fig.spine === 'flexion') {
      const tip = pts[2], v = unit(sub(pts[2], pts[1])), n: Pt = [-v[1], v[0]]
      out.push({ t: 'path', d: `M ${pt(add(sub(tip, mul(v, 4)), mul(n, 2.6)))} L ${pt(tip)} L ${pt(add(sub(tip, mul(v, 4)), mul(n, -2.6)))}`, w: 1.6, c: 'fig-guide' })
    }
  } else {
    const a = pos.hip, b = pos.shoulder
    out.push({ t: 'line', a, b, w: 1.9, c: `fig-guide fig-spine-${fig.spine}` })
  }
  // Joint cue.
  const j = fig.joint, c = pos[j.at]
  if (c) {
    if (j.kind === 'angle') {
      const [a, b] = j.between.map((joint) => pos[joint])
      out.push({ t: 'path', d: arc(c, a, b, 8), w: 1.8, c: 'fig-guide fig-joint-angle' })
      if ((t === 0 && (j.measure === 'start' || j.measure === 'both')) || (t === 1 && (j.measure === 'end' || j.measure === 'both'))) {
        const va = unit(sub(a, c)), vb = unit(sub(b, c))
        const degrees = Math.round(Math.acos(Math.max(-1, Math.min(1, va[0] * vb[0] + va[1] * vb[1]))) * 180 / Math.PI)
        const bis = unit(add(va, vb))
        out.push({ t: 'text', p: sub(c, mul(len(bis) ? bis : [0, -1], 14)), s: `${degrees}°`, c: 'fig-guide-text' })
      }
    } else if (j.kind === 'pin') {
      out.push({ t: 'circle', p: c, r: 6.2, c: 'fig-guide-ring' })
      out.push({ t: 'circle', p: c, r: 1.6, c: 'fig-guide-dot' })
    } else if (!j.phase || (j.phase === 'start' ? t === 0 : t === 1)) {
      const d = dir(j.dir)
      out.push({ t: 'line', a: add(c, mul(d, -26)), b: add(c, mul(d, 26)), w: 1.5, c: 'fig-guide fig-guide-dash' })
      out.push({ t: 'circle', p: c, r: 4.2, c: 'fig-guide-ring' })
    }
  }
  return out
}

export function figureLayers(fig: Figure, pos: Joints, t: number, trace?: Pt[]): Layers {
  const layers: Layers = { back: propShapes(fig, pos, 'back'), body: [], target: [], guide: [], front: propShapes(fig, pos, 'front') }
  const limb = (bone: Bone, cls: string) => {
    if (bone.layer === 'hidden' || !pos[bone.from] || !pos[bone.to] || fig.angles[0][bone.id] === undefined) return
    if (bone.layer === 'near' && /^(upper|fore)/.test(bone.id)) {
      layers.body.push({ t: 'line', a: pos[bone.from], b: pos[bone.to], w: bone.w + 2.6, c: 'fig-arm-edge' })
    }
    layers.body.push({ t: 'line', a: pos[bone.from], b: pos[bone.to], w: bone.w + 1.4, c: cls })
  }
  for (const bone of fig.bones.filter((b) => b.layer === 'far')) limb(bone, 'fig-body fig-far')
  // Torso as one rounded path so a flexed spine reads as a curve.
  if (pos.hip && pos.spine && pos.shoulder) {
    layers.body.push({ t: 'path', d: `M ${pt(pos.hip)} L ${pt(pos.spine)} L ${pt(pos.shoulder)}`, w: TORSO_W(fig) + 1.4, c: 'fig-body' })
  }
  const neck = boneById(fig, 'neck')!
  layers.body.push({ t: 'line', a: pos.shoulder, b: lerp(pos.shoulder, pos.head, .6), w: neck.w + 1, c: 'fig-body' })
  layers.body.push({ t: 'circle', p: pos.head, r: 9, c: 'fig-head' })
  if (fig.view === 'side') {
    const facing = frontNormal(fig, pos, 'neck')
    const nose = add(pos.head, mul(facing, 10.8))
    layers.body.push({ t: 'line', a: pos.head, b: nose, w: 3, c: 'fig-body' })
  }
  for (const bone of fig.bones.filter((b) => b.layer === 'near')) limb(bone, 'fig-body')
  for (const zone of fig.zones) layers.target.push(...zoneShapes(fig, pos, zone))
  if (trace && trace.length > 1) layers.guide.push({ t: 'path', d: `M ${trace.map(pt).join(' L ')}`, w: 1.8, c: 'fig-trace' })
  layers.guide.push(...guideShapes(fig, pos, t))
  return layers
}

export function traceOf(fig: Figure): Pt[] {
  return Array.from({ length: 25 }, (_, i) => poseAt(fig, i / 24)[fig.trace]).filter(Boolean)
}

const HOLD = 500, UP = 1100, BACK = 1400, CYCLE = HOLD + UP + HOLD + BACK
const ease = (x: number) => x < .5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2
/** Animation timeline: hold start → move → hold end → slower return. */
export function phaseAt(ms: number): number {
  let x = ((ms % CYCLE) + CYCLE) % CYCLE
  if (x < HOLD) return 0
  x -= HOLD
  if (x < UP) return ease(x / UP)
  x -= UP
  if (x < HOLD) return 1
  return 1 - ease((x - HOLD) / BACK)
}

export const viewBox = (fig: Figure) => (fig.box ?? [0, -22, 120, 182]).join(' ')

// ---------- Figure data (side view faces right; angles in degrees, 0 = right, 90 = down) ----------

const FLOOR = (y = 151): Prop => ({ k: 'line', a: [4, y], b: [116, y], w: 1.5, c: 'floor' })

// Keep the grip beside the face throughout the curl: the head and bent arms
// rotate together with the rib cage, rather than swinging independently.
const ropeHold = (thoracic: number) => ({ thoracic, neck: thoracic + 8, upper: thoracic + 78, fore: thoracic - 29 })

const ropeFrom = (pulley: Pt): Prop[] => [
  { k: 'line', a: pulley, b: 'hand', w: 1.2, c: 'cable' },
  { k: 'line', a: { mix: [pulley, 'hand', .85] }, b: 'hand', w: 3, c: 'gear', z: 'front' },
  { k: 'circle', at: 'hand', r: 2.6, c: 'plate', z: 'front' },
]

const SPECS = {
  'd1-ohp': {
    view: 'side', trace: 'hand', zones: ['frontDelt', 'triceps'], spine: 'neutral',
    via: { joint: 'hand', t: .72, at: [73, 8] }, ik: [['elbow', 'shoulder', 'hand']],
    joint: { at: 'elbow', kind: 'align', dir: 90, phase: 'start' },
    poses: [
      { root: 'ankle', at: [60, 147], a: { neck: -110, upper: 42, fore: -90 } },
      { a: { neck: -90, upper: -88, fore: -91 } },
    ],
    props: [FLOOR(), { k: 'circle', at: 'hand', d: [1, -2], r: 7.5, c: 'plate', z: 'front' }],
  },
  'd1-pullup': {
    view: 'side', box: [0, -48, 120, 199], trace: 'shoulder', zones: ['lats', 'biceps'], spine: 'neutral',
    lin: ['shoulder'], ik: [['elbow', 'hand', 'shoulder']],
    joint: { at: 'elbow', kind: 'align', dir: 100 },
    poses: [
      { root: 'hand', at: [60, -10], a: { fore: -80, upper: -75, lumbar: -95, neck: -96, thigh: 85, shin: 115, foot: 72 } },
      { a: { upper: 80, fore: -63 } },
    ],
    props: [
      { k: 'line', a: [36, -10], b: [84, -10], w: 1.4, c: 'gear' },
      { k: 'circle', at: [60, -10], r: 3.4, c: 'fill' },
      { k: 'line', a: 'hip', b: { mix: ['hip', 'knee', .45] }, w: 1.2, c: 'cable' },
      { k: 'circle', at: { mix: ['hip', 'knee', .5] }, d: [3, 0], r: 5, c: 'plate', z: 'front' },
    ],
  },
  'd1-dip': {
    view: 'side', trace: 'shoulder', zones: ['chest', 'frontDelt', 'triceps'], spine: 'neutral',
    lin: ['shoulder'], ik: [['elbow', 'hand', 'shoulder']],
    joint: { at: 'elbow', kind: 'angle', between: ['shoulder', 'hand'], measure: 'end' },
    poses: [
      { root: 'hand', at: [60, 72], a: { fore: 90, upper: 90, lumbar: -80, neck: -70, thigh: 95, shin: 150, foot: 120 } },
      { a: { fore: 72, upper: 162 } },
    ],
    props: [FLOOR(), { k: 'line', a: [60, 75], b: [60, 151], w: 2.6, c: 'gear' }, { k: 'line', a: [45, 73], b: [75, 73], w: 3.6, c: 'gear' }],
  },
  'd1-lat-raise': {
    view: 'front', trace: 'elbowR', zones: ['sideDelt'], spine: 'supported',
    contact: [[60, 61], [60, 85]], joint: { at: 'elbowR', kind: 'align', dir: 0, phase: 'end' },
    poses: [
      { root: 'hip', at: [60, 100], a: { upperL: 100, foreL: 100, upperR: 80, foreR: 80, thighL: 95, shinL: 92, thighR: 85, shinR: 88 }, s: { foreL: .45, foreR: .45, thighL: .35, thighR: .35 } },
      { a: { upperL: 182, upperR: -2 } },
    ],
    props: [
      FLOOR(), { k: 'rect', x: 40, y: 101, w: 40, h: 6, c: 'fill' }, { k: 'line', a: [60, 107], b: [60, 151], w: 2.6, c: 'gear' },
      { k: 'rect', x: 53, y: 58, w: 14, h: 30, c: 'pad', z: 'front' },
      { k: 'circle', at: 'elbowL', r: 4, c: 'pad', z: 'front' }, { k: 'circle', at: 'elbowR', r: 4, c: 'pad', z: 'front' },
    ],
  },
  'd1-oh-tri': {
    view: 'side', trace: 'hand', zones: ['triceps'], spine: 'neutral',
    joint: { at: 'elbow', kind: 'pin' },
    poses: [
      { root: 'ankle', at: [78, 147], a: { shin: 95, thigh: 75, thigh2: 110, shin2: 120, foot2: 30, lumbar: -72, neck: -68, upper: -62, fore: 150 } },
      { a: { fore: -62 } },
    ],
    props: [
      FLOOR(), { k: 'rect', x: 2, y: 24, w: 8, h: 127, c: 'fill' }, { k: 'circle', at: [10, 88], r: 3, c: 'gear' },
      ...ropeFrom([10, 88]),
    ],
  },
  'd1-preacher': {
    view: 'side', trace: 'hand', zones: ['biceps'], spine: 'neutral',
    joint: { at: 'elbow', kind: 'angle', between: ['shoulder', 'hand'] },
    poses: [
      { root: 'elbow', at: [78, 80], a: { upper: 45, thoracic: -70, lumbar: -80, neck: -65, thigh: 5, shin: 92, foot: 5, fore: 50 } },
      { a: { fore: -70 } },
    ],
    props: [
      FLOOR(), { k: 'line', a: [61, 71], b: [84, 94], w: 7, c: 'pad' }, { k: 'line', a: [76, 96], b: [76, 151], w: 2.6, c: 'gear' },
      { k: 'rect', x: 38, y: 116, w: 26, h: 5, c: 'fill' }, { k: 'line', a: [50, 121], b: [50, 151], w: 2.6, c: 'gear' },
      { k: 'circle', at: 'hand', r: 6, c: 'plate', z: 'front' },
    ],
  },
  'd2-bss': {
    view: 'side', trace: 'hip', zones: ['quads', 'glutes'], spine: 'neutral',
    lin: ['hip', 'ankle2', 'toe2'], ik: [['knee', 'ankle', 'hip'], ['knee2', 'hip', 'ankle2']],
    joint: { at: 'knee', kind: 'angle', between: ['hip', 'ankle'] },
    poses: [
      { root: 'ankle', at: [78, 148], a: { shin: 86.2, thigh: 64.3, thigh2: 99.8, shin2: 185, foot2: 182.6, lumbar: -82, neck: -84, upper: 87, fore: 89, foot: 9.5 } },
      { a: { shin: 105.2, thigh: 5.7, thigh2: 113.8, shin2: 238, lumbar: -78, neck: -83.7, upper: 88.5, fore: 88.5 } },
    ],
    props: [
      FLOOR(151.5), { k: 'rect', x: 6, y: 121, w: 34, h: 5, c: 'fill' },
      { k: 'line', a: [11, 126], b: [11, 151], w: 2.2, c: 'gear' }, { k: 'line', a: [35, 126], b: [35, 151], w: 2.2, c: 'gear' },
      { k: 'dumbbell', at: 'hand', bone: 'fore' },
    ],
  },
  'd2-hyperext': {
    view: 'side', box: [4, 24, 138, 140], trace: 'shoulder', zones: ['glutes', 'hamstrings'], spine: 'neutral',
    joint: { at: 'hip', kind: 'pin' },
    poses: [
      { root: 'ankle', at: [18, 130], a: { shin: 135, thigh: 135, foot: 45, lumbar: -45, neck: -45, upper: 152, fore: 28 } },
      { a: { lumbar: 28, neck: 28, upper: 225, fore: 101 } },
    ],
    props: [
      { k: 'line', a: [30, 159], b: [72, 159], w: 1.5, c: 'floor' },
      { k: 'line', a: { bone: 'thigh', t: .1, off: 7.5 }, b: { bone: 'thigh', t: .55, off: 7.5 }, w: 7, c: 'pad' },
      { k: 'line', a: [58, 100], b: [62, 159], w: 2.6, c: 'gear' }, { k: 'line', a: [21, 133], b: [37, 149], w: 3, c: 'gear' },
      { k: 'line', a: [37, 149], b: [42, 159], w: 2.4, c: 'gear' },
      { k: 'circle', at: 'hand', r: 7, c: 'plate', z: 'front' },
    ],
  },
  'd2-leg-ext': {
    view: 'side', trace: 'ankle', zones: ['quads'], spine: 'supported',
    contact: [[40, 96], [34, 61]], joint: { at: 'knee', kind: 'angle', between: ['hip', 'ankle'], measure: 'start' },
    poses: [
      { root: 'hip', at: [50, 100], a: { lumbar: -100, neck: -92, upper: 100, fore: 55, thigh: 0, shin: 90, foot: -5 } },
      { a: { shin: 3, foot: -85 } },
    ],
    props: [
      FLOOR(), { k: 'rect', x: 28, y: 104, w: 56, h: 6, c: 'fill' }, { k: 'line', a: [54, 110], b: [54, 151], w: 2.6, c: 'gear' },
      { k: 'line', a: [41, 101], b: [33, 55], w: 6, c: 'pad' },
      { k: 'line', a: 'knee', b: { bone: 'shin', t: .88, off: 5 }, w: 2.2, c: 'gear', z: 'front' },
      { k: 'circle', at: { bone: 'shin', t: .88, off: 5 }, r: 4.5, c: 'pad', z: 'front' },
      { k: 'circle', at: 'knee', r: 3, c: 'gear', z: 'front' },
    ],
  },
  'd2-calf': {
    view: 'side', trace: 'ankle', zones: ['calves'], spine: 'neutral',
    joint: { at: 'ankle', kind: 'angle', between: ['knee', 'toe'] },
    poses: [
      { root: 'toe', at: [72, 140], a: { foot: -20, shin: 90, thigh: 90, lumbar: -90, neck: -92, upper: 120, fore: -60 } },
      { a: { foot: 40, shin: 86 } },
    ],
    props: [
      FLOOR(), { k: 'rect', x: 66, y: 142, w: 28, h: 9, c: 'fill' }, { k: 'line', a: [57, -18], b: [57, 151], w: 1.8, c: 'gear' },
      { k: 'circle', at: 'shoulder', d: [-4, -2], r: 3.2, c: 'fill', z: 'front' },
    ],
  },
  'd2-rev-crunch': {
    view: 'side', box: [0, 27, 132, 131], trace: 'hip', zones: ['abs'], spine: 'flexion',
    joint: { at: 'hip', kind: 'angle', between: ['shoulder', 'knee'], measure: 'start' },
    poses: [
      { root: 'shoulder', at: [30, 74], a: { thoracic: 209, lumbar: 209, neck: 209, upper: 225, fore: 250, thigh: -61, shin: 29, foot: 5 } },
      { a: { thoracic: 212, lumbar: 160, thigh: -100, shin: -10, foot: -34 } },
    ],
    props: [
      FLOOR(), { k: 'line', a: [4, 68.7], b: [100, 122], w: 6, c: 'pad' },
      { k: 'line', a: [16, 76], b: [16, 151], w: 2.4, c: 'gear' }, { k: 'line', a: [90, 120], b: [90, 151], w: 2.4, c: 'gear' },
      { k: 'circle', at: 'hand', r: 2.6, c: 'fill', z: 'front' },
    ],
  },
  'd3-lying-raise': {
    view: 'front', box: [16, 30, 146, 124], trace: 'handR', zones: ['sideDelt'], only: 'R', spine: 'supported',
    contact: [[46, 88], [91, 88]], joint: { at: 'elbowR', kind: 'angle', between: ['shR', 'handR'] },
    poses: [
      { root: 'hip', at: [92, 100], a: { lumbar: 180, upperR: 25, foreR: 35, upperL: 15, foreL: 10, thighL: 2, shinL: 0, footL: 0, thighR: -2, shinR: 0, footR: 0 }, s: { footL: .6, footR: .6 } },
      { a: { upperR: -80, foreR: -70 } },
    ],
    props: [
      { k: 'rect', x: 22, y: 86, w: 120, h: 28, c: 'fill' },
      { k: 'circle', at: [70, 150], r: 3, c: 'gear' }, { k: 'line', a: [70, 150], b: 'handR', w: 1.2, c: 'cable', z: 'front' },
      { k: 'circle', at: 'handR', r: 2.4, c: 'fill', z: 'front' },
    ],
  },
  'd3-row': {
    view: 'side', trace: 'elbow', zones: ['lats', 'upperBack'], spine: 'supported',
    contact: [{ bone: 'thoracic', t: .25, off: 9 }, { bone: 'thoracic', t: .95, off: 9 }],
    backInset: true, joint: { at: 'elbow', kind: 'align', dir: 0 },
    via: { joint: 'hand', t: .5, at: [64, 78] }, ik: [['elbow', 'shoulder', 'hand']],
    poses: [
      { root: 'hip', at: [40, 112], a: { lumbar: -85, neck: -85, thigh: 5, shin: 90, foot: 5, upper: 16, fore: 12 } },
      { a: { upper: 140, fore: 3 } },
    ],
    props: [
      FLOOR(), { k: 'rect', x: 24, y: 116, w: 32, h: 5, c: 'fill' }, { k: 'line', a: [40, 121], b: [40, 151], w: 2.6, c: 'gear' },
      { k: 'line', a: { bone: 'thoracic', t: .25, off: 10.5 }, b: { bone: 'thoracic', t: .95, off: 10.5 }, w: 6, c: 'pad' },
      { k: 'line', a: [62, 92], b: [64, 151], w: 2.4, c: 'gear' },
      { k: 'line', a: [58, 20], b: 'hand', w: 2.4, c: 'gear', z: 'front' },
      { k: 'circle', at: { mix: [[58, 20], 'hand', .45] }, r: 7, c: 'plate', z: 'front' },
      { k: 'circle', at: 'hand', r: 2.6, c: 'fill', z: 'front' },
    ],
  },
  'd3-incline': {
    view: 'side', trace: 'hand', zones: ['upperChest', 'frontDelt', 'triceps'], spine: 'supported',
    contact: [[53, 115], [22, 89]], joint: { at: 'elbow', kind: 'align', dir: 90, phase: 'start' },
    lin: ['hand'], ik: [['elbow', 'shoulder', 'hand']],
    poses: [
      { root: 'hip', at: [64, 112], a: { lumbar: -140, neck: -140, thigh: 10, shin: 100, foot: 5, upper: 60, fore: -90 } },
      { a: { upper: -84, fore: -96 } },
    ],
    props: [
      FLOOR(), { k: 'line', a: [58, 119], b: [14, 82], w: 7, c: 'pad' }, { k: 'rect', x: 52, y: 117, w: 30, h: 5, c: 'fill' },
      { k: 'line', a: [62, 122], b: [62, 151], w: 2.4, c: 'gear' }, { k: 'line', a: [34, 100], b: [40, 151], w: 2.4, c: 'gear' },
      { k: 'circle', at: 'hand', r: 5, c: 'plate', z: 'front' },
    ],
  },
  'd3-incline-curl': {
    view: 'side', trace: 'hand', zones: ['biceps'], spine: 'supported', contact: [[50, 110], [28, 72]],
    joint: { at: 'elbow', kind: 'pin' },
    poses: [
      { root: 'hip', at: [62, 112], a: { lumbar: -120, neck: -115, thigh: 10, shin: 100, foot: 5, upper: 90, fore: 90 } },
      { a: { fore: -75 } },
    ],
    props: [
      FLOOR(), { k: 'line', a: [54, 117], b: [24, 64], w: 7, c: 'pad' }, { k: 'rect', x: 50, y: 115, w: 32, h: 5, c: 'fill' },
      { k: 'line', a: [62, 120], b: [62, 151], w: 2.4, c: 'gear' }, { k: 'line', a: [36, 88], b: [42, 151], w: 2.4, c: 'gear' },
      { k: 'dumbbell', at: 'hand', bone: 'fore' },
    ],
  },
  'd3-lying-tri': {
    view: 'side', box: [-12, 45, 134, 111], trace: 'hand', zones: ['triceps'], spine: 'supported', contact: [[30, 115], [76, 115]],
    joint: { at: 'elbow', kind: 'pin' },
    poses: [
      { root: 'hip', at: [76, 107], a: { lumbar: 180, neck: 182, thigh: 15, shin: 95, foot: 0, upper: -120, fore: -120 } },
      { a: { fore: 172 } },
    ],
    props: [
      FLOOR(148.5), { k: 'rect', x: 6, y: 115, w: 84, h: 6, c: 'fill' },
      { k: 'line', a: [16, 121], b: [16, 148.5], w: 2.4, c: 'gear' }, { k: 'line', a: [80, 121], b: [80, 148.5], w: 2.4, c: 'gear' },
      { k: 'circle', at: 'hand', r: 5, c: 'plate', z: 'front' },
    ],
  },
  'd4-pendulum': {
    view: 'side', trace: 'hip', zones: ['quads', 'glutes'], spine: 'supported',
    lin: ['hip'], ik: [['knee', 'ankle', 'hip']],
    contact: [{ bone: 'lumbar', t: .08, off: -8 }, { bone: 'thoracic', t: .98, off: -8 }],
    joint: { at: 'knee', kind: 'angle', between: ['hip', 'ankle'], measure: 'end' },
    poses: [
      { root: 'ankle', at: [96, 146], a: { shin: 55, thigh: 45, foot: -11, lumbar: -135, neck: -132, upper: 60, fore: -80 } },
      { a: { shin: 100, thigh: 5 } },
    ],
    props: [
      FLOOR(156),
      { k: 'line', a: [76.7, 137.7], b: [4.6, 65.6], w: 2.5, c: 'gear' }, { k: 'line', a: [76.7, 137.7], b: [76.7, 156], w: 2.5, c: 'gear' },
      { k: 'line', a: [84, 152.4], b: [114, 146.4], w: 3, c: 'gear' }, { k: 'line', a: [104, 148.4], b: [104, 156], w: 2.5, c: 'gear' },
      { k: 'line', a: { bone: 'lumbar', t: -.12, off: -8 }, b: { bone: 'thoracic', t: 1.15, off: -8 }, w: 6, c: 'pad' },
      { k: 'circle', at: 'hand', r: 2.4, c: 'fill', z: 'front' },
    ],
  },
  'd4-leg-curl': {
    view: 'side', trace: 'ankle', zones: ['hamstrings'], spine: 'supported',
    contact: [{ bone: 'lumbar', t: .12, off: -9 }, { bone: 'thoracic', t: .95, off: -9 }],
    joint: { at: 'knee', kind: 'pin' },
    poses: [
      { root: 'hip', at: [48, 100], a: { lumbar: -105, neck: -95, upper: 95, fore: 30, thigh: 0, shin: 10, foot: -80 } },
      { a: { shin: 105, foot: -10 } },
    ],
    props: [
      FLOOR(), { k: 'rect', x: 26, y: 104, w: 56, h: 6, c: 'fill' }, { k: 'line', a: [52, 110], b: [52, 151], w: 2.6, c: 'gear' },
      { k: 'line', a: { bone: 'lumbar', t: .05, off: -9 }, b: { bone: 'thoracic', t: 1, off: -9 }, w: 6, c: 'pad' },
      { k: 'line', a: { bone: 'thigh', t: .55, off: 7.5 }, b: { bone: 'thigh', t: .92, off: 7.5 }, w: 6, c: 'pad' },
      { k: 'circle', at: 'knee', r: 3.1, c: 'gear', z: 'front' },
      { k: 'line', a: 'knee', b: { bone: 'shin', t: .9, off: -5 }, w: 2.2, c: 'gear', z: 'front' },
      { k: 'circle', at: { bone: 'shin', t: .9, off: -5 }, r: 4.5, c: 'pad', z: 'front' },
    ],
  },
  'd4-pulldown': {
    view: 'side', trace: 'hand', zones: ['lats'], spine: 'neutral',
    joint: { at: 'elbow', kind: 'angle', between: ['shoulder', 'hand'] },
    poses: [
      { root: 'ankle', at: [44, 147], a: { shin: 85, thigh: 100, lumbar: -70, neck: -65, upper: -36, fore: -50 }, s: { upper: 1.23, fore: 1.23 } },
      { a: { upper: 112, fore: 98 } },
    ],
    props: [
      FLOOR(), { k: 'rect', x: 110, y: -18, w: 8, h: 169, c: 'fill' }, { k: 'circle', at: [110, -8], r: 3, c: 'gear' },
      { k: 'line', a: [110, -8], b: 'hand', w: 1.2, c: 'cable' }, { k: 'circle', at: 'hand', r: 2.4, c: 'fill', z: 'front' },
    ],
  },
  'd4-hammer': {
    view: 'side', trace: 'hand', zones: ['biceps', 'forearm'], spine: 'neutral',
    joint: { at: 'elbow', kind: 'pin' },
    poses: [
      { root: 'ankle', at: [60, 147], a: { neck: -90, upper: 92, fore: 90 }, s: { upper: 1.22, fore: 1.22 } },
      { a: { fore: -80 } },
    ],
    props: [FLOOR(), { k: 'dumbbell', at: 'hand', bone: 'fore' }],
  },
  'd4-rope': {
    view: 'side', trace: 'hand', zones: ['triceps'], spine: 'neutral',
    joint: { at: 'elbow', kind: 'pin' },
    poses: [
      { root: 'ankle', at: [48, 147], a: { shin: 88, thigh: 95, lumbar: -80, neck: -78, upper: 95, fore: -30 } },
      { a: { fore: 85 } },
    ],
    props: [
      FLOOR(), { k: 'rect', x: 104, y: -18, w: 8, h: 169, c: 'fill' }, { k: 'circle', at: [104, -8], r: 3, c: 'gear' },
      ...ropeFrom([104, -8]),
    ],
  },
  'd4-cable-crunch': {
    view: 'side', trace: 'shoulder', zones: ['abs'], spine: 'flexion',
    joint: { at: 'hip', kind: 'pin' },
    poses: [
      { root: 'knee', at: [46, 146], a: { thigh: 90, shin: 180, foot: 180, lumbar: -93, ...ropeHold(-70) } },
      { a: { lumbar: -54, ...ropeHold(14) } },
    ],
    props: [
      FLOOR(), { k: 'rect', x: 110, y: -18, w: 8, h: 169, c: 'fill' }, { k: 'circle', at: [110, -8], r: 3, c: 'gear' },
      ...ropeFrom([110, -8]),
    ],
  },
} satisfies Record<string, FigureSpec>

export type FigureId = keyof typeof SPECS
export const FIGURE_IDS = Object.keys(SPECS) as FigureId[]
const cache = new Map<string, Figure>()
export function figureFor(id: string): Figure | null {
  if (!Object.hasOwn(SPECS, id)) return null
  if (!cache.has(id)) cache.set(id, buildFigure(SPECS[id as FigureId] as FigureSpec))
  return cache.get(id)!
}
