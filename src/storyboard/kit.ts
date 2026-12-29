import * as THREE from 'three'

// Low-poly building blocks. Everything is y up, stands on y = 0 and faces +x.
export type Tick = (t: number, dt: number) => void
export const ORANGE = 0xf28c28, YELLOW = 0xf4c430, DARK = 0x24323a, STEEL = 0x8b979c, SKIN = [0xc68a5e, 0xa86f48, 0xd49b6c]

const mats = new Map<string, THREE.MeshLambertMaterial>()
export const mat = (color: number, glow = 0) => {
  const key = `${color}/${glow}`
  if (!mats.has(key)) mats.set(key, new THREE.MeshLambertMaterial({ color, flatShading: true, emissive: glow ? color : 0, emissiveIntensity: glow }))
  return mats.get(key)!
}
const geos = new Map<string, THREE.BufferGeometry>()
const geo = (key: string, make: () => THREE.BufferGeometry) => geos.get(key) ?? (geos.set(key, make()), geos.get(key)!)

export function put<T extends THREE.Object3D>(parent: THREE.Object3D, child: T, x = 0, y = 0, z = 0): T {
  child.position.set(x, y, z)
  parent.add(child)
  return child
}
const mesh = (g: THREE.BufferGeometry, color: number, glow = 0) => {
  const m = new THREE.Mesh(g, mat(color, glow))
  m.castShadow = m.receiveShadow = true
  return m
}
export const box = (p: THREE.Object3D, w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0, glow = 0) => {
  const m = mesh(geo('box', () => new THREE.BoxGeometry()), color, glow)
  m.scale.set(w, h, d)
  return put(p, m, x, y + h / 2, z)
}
export const rod = (p: THREE.Object3D, r: number, h: number, color: number, x = 0, y = 0, z = 0, sides = 10) => {
  const m = mesh(geo(`rod${sides}`, () => new THREE.CylinderGeometry(1, 1, 1, sides)), color)
  m.scale.set(r, h, r)
  return put(p, m, x, y + h / 2, z)
}
export const ball = (p: THREE.Object3D, r: number, color: number, x = 0, y = 0, z = 0) => {
  const m = mesh(geo('ball', () => new THREE.IcosahedronGeometry(1, 1)), color)
  m.scale.setScalar(r)
  return put(p, m, x, y, z)
}
const cone = (p: THREE.Object3D, r: number, h: number, color: number, x = 0, y = 0, z = 0, sides = 8) => {
  const m = mesh(geo(`cone${sides}`, () => new THREE.ConeGeometry(1, 1, sides)), color)
  m.scale.set(r, h, r)
  return put(p, m, x, y + h / 2, z)
}
const wheel = (p: THREE.Object3D, r: number, x: number, z: number) => {
  const m = rod(p, r, 0.35, 0x1b1d20, x, 0, z, 12)
  m.rotation.x = Math.PI / 2
  m.position.y = r
  return m
}
/** Pitched roof, ridge along x. */
const roof = (p: THREE.Object3D, w: number, h: number, d: number, color: number, y: number) => {
  const m = mesh(geo('roof', () => {
    const s = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)])
    return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).rotateY(Math.PI / 2)
  }), color)
  m.scale.set(w, h, d)
  return put(p, m, 0, y, 0)
}

/** Free a pipe from its two ends: a tube through the given points. */
export function pipe(p: THREE.Object3D, points: [number, number, number][], r: number, color: number) {
  const curve = new THREE.CatmullRomCurve3(points.map((q) => new THREE.Vector3(...q)))
  return put(p, mesh(new THREE.TubeGeometry(curve, 24, r, 8), color))
}

export interface Person extends THREE.Group { pose: (kind: Pose, t: number) => void; hand: THREE.Object3D }
export type Pose = 'stand' | 'walk' | 'run' | 'wave' | 'work' | 'throw' | 'cheer' | 'point' | 'sit'
export type Role = 'citizen' | 'worker' | 'officer' | 'rescuer' | 'mayor'
let seed = 3
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
export const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)]

export function person(role: Role = 'citizen', umbrella = false): Person {
  const g = new THREE.Group() as Person
  const skin = pick(SKIN)
  const shirt = { citizen: pick([0xd8574a, 0x3b8ea5, 0xf0b03f, 0x7a5ba8, 0xf2efe6, 0x4f9d69]), worker: ORANGE, officer: 0x5b6b3a, rescuer: 0xe0521f, mayor: 0xf6f4ec }[role]
  const trousers = role === 'citizen' ? pick([0x2b3a55, 0x574a3e, 0x33383c]) : role === 'mayor' ? 0x20262b : 0x2a3338
  const limb = (x: number, y: number, z: number, w: number, h: number, color: number) => {
    const joint = put(g, new THREE.Group(), x, y, z)
    box(joint, w, h, w, color, 0, -h, 0)
    return joint
  }
  const legs = [limb(0, 0.8, -0.13, 0.2, 0.8, trousers), limb(0, 0.8, 0.13, 0.2, 0.8, trousers)]
  box(g, 0.3, 0.66, 0.52, shirt, 0, 0.78, 0)
  if (role === 'worker' || role === 'rescuer') { box(g, 0.32, 0.09, 0.54, 0xf5f0b8, 0, 1.0, 0, 0.4); box(g, 0.32, 0.09, 0.54, 0xf5f0b8, 0, 1.22, 0, 0.4) }
  const arms = [limb(0, 1.4, -0.34, 0.15, 0.62, role === 'citizen' ? skin : shirt), limb(0, 1.4, 0.34, 0.15, 0.62, role === 'citizen' ? skin : shirt)]
  g.hand = put(arms[1], new THREE.Group(), 0, -0.66, 0)
  ball(g, 0.25, skin, 0, 1.7, 0)
  if (role === 'worker' || role === 'rescuer') { const h = ball(g, 0.29, role === 'worker' ? YELLOW : 0xffffff, 0, 1.79, 0); h.scale.y = 0.2; box(g, 0.24, 0.05, 0.4, role === 'worker' ? YELLOW : 0xffffff, 0.22, 1.76, 0) }
  else if (role === 'officer') { rod(g, 0.27, 0.14, 0x3c4a26, 0, 1.82, 0); box(g, 0.2, 0.04, 0.36, 0x222a16, 0.27, 1.81, 0) }
  else if (role === 'mayor') { rod(g, 0.24, 0.24, 0x17191c, 0, 1.8, 0); box(g, 0.02, 0.4, 0.09, 0xb3261e, 0.16, 1.0, 0); box(g, 0.02, 0.07, 0.12, YELLOW, 0.16, 1.24, 0.15) }
  else { const hair = ball(g, 0.27, pick([0x1c1a19, 0x2e2420, 0xc7b8a0, 0x6d3f63]), -0.04, 1.77, 0); hair.scale.y = 0.22 }
  if (umbrella) { rod(g, 0.03, 1.1, 0x333333, 0.12, 1.4, 0.3); cone(g, 0.85, 0.38, pick([0xd8574a, 0x3b8ea5, 0xf0b03f, 0x7a5ba8]), 0.1, 2.3, 0.2) }
  g.pose = (kind, t) => {
    const swing = kind === 'walk' ? Math.sin(t * 7) * 0.6 : kind === 'run' ? Math.sin(t * 13) * 0.95 : 0
    legs[0].rotation.z = kind === 'sit' ? 1.5 : swing; legs[1].rotation.z = kind === 'sit' ? 1.5 : -swing
    arms[0].rotation.set(0, 0, -swing); arms[1].rotation.set(0, 0, swing)
    if (umbrella) arms[1].rotation.z = 1.9
    if (kind === 'wave') arms[1].rotation.set(-0.4 - Math.sin(t * 8) * 0.35, 0, 2.7)
    if (kind === 'work') { arms[0].rotation.z = arms[1].rotation.z = 0.9 + Math.sin(t * 5) * 0.45 }
    if (kind === 'point') arms[1].rotation.z = 1.55 + Math.sin(t * 2) * 0.06
    if (kind === 'throw') arms[1].rotation.z = 2.6 - ((t * 0.7) % 1) * 2.6
    if (kind === 'cheer') { arms[0].rotation.z = arms[1].rotation.z = 2.8 + Math.sin(t * 9) * 0.3; g.children[2].position.y = 0.78 + 0.33 }
  }
  g.pose('stand', 0)
  return g
}

export type CarKind = 'car' | 'angkot' | 'motor' | 'bus' | 'truck'
export function vehicle(kind: CarKind, lights = false) {
  const g = new THREE.Group()
  const lamp = (x: number, y: number, z: number, color = 0xfff3c4) => box(g, 0.08, 0.2, 0.3, color, x, y, z, lights ? 1.2 : 0.25)
  if (kind === 'motor') {
    for (const x of [-0.62, 0.62]) { const w = wheel(g, 0.3, x, 0); w.scale.y = 0.14 }
    box(g, 1.1, 0.3, 0.26, pick([0xc62f2f, 0x222831, 0x2f6fb0, 0xf2f2f2]), 0, 0.42, 0)
    rod(g, 0.03, 0.5, STEEL, 0.5, 0.6, 0)
    lamp(0.7, 0.72, 0)
    const rider = put(g, person(), -0.12, 0.05, 0)
    rider.pose('sit', 0)
    ball(rider, 0.29, pick([0x20252b, 0xf2f2f2, 0xc62f2f, 0x2e9e5b]), 0, 1.76, 0)
    return g
  }
  const [l, h, w, color] = ({ car: [4.2, 0.75, 1.8, pick([0xf4f4f2, 0x2b2f36, 0x9aa1a6, 0xb23a35, 0x2f6fb0])], angkot: [4.2, 1.7, 1.8, 0x2c7fb8], bus: [10, 2.6, 2.4, 0x2b62a8], truck: [6.4, 0.5, 2.2, 0x46525a] } as const)[kind]
  box(g, l, h, w, color, 0, 0.38, 0)
  if (kind === 'car') { box(g, 2.3, 0.62, 1.6, 0x26343d, -0.2, 1.13, 0); box(g, 1.9, 0.08, 1.5, color, -0.2, 1.72, 0) }
  else if (kind === 'truck') { box(g, 1.5, 1.7, 2.1, YELLOW, 2.3, 0.85, 0); box(g, 0.08, 0.7, 1.8, 0x26343d, 3.06, 1.6, 0) }
  else { box(g, l * 0.86, h * 0.34, w + 0.04, 0x26343d, -0.05, 0.38 + h * 0.52, 0); box(g, 0.06, h * 0.4, w * 0.85, 0x26343d, l / 2, 0.38 + h * 0.5, 0); box(g, l, 0.2, w + 0.02, kind === 'bus' ? 0xf2f2f2 : YELLOW, 0, 0.62, 0) }
  const reach = kind === 'bus' ? 3.4 : kind === 'truck' ? 2.2 : 1.35
  for (const x of [-reach, reach]) for (const z of [-w / 2 + 0.1, w / 2 - 0.1]) wheel(g, 0.42, x, z)
  for (const z of [-w / 2 + 0.3, w / 2 - 0.3]) { lamp(l / 2 + 0.02, 0.75, z); lamp(-l / 2 - 0.02, 0.75, z, 0xd22f22) }
  return g
}

export function excavator() {
  const g = new THREE.Group()
  for (const z of [-1.1, 1.1]) { box(g, 4, 0.9, 0.7, 0x2b2f33, 0, 0, z); box(g, 3.2, 0.3, 0.74, 0x4b5257, 0, 0.3, z) }
  const top = put(g, new THREE.Group(), 0, 1, 0)
  box(top, 3.2, 1.1, 2.4, YELLOW, -0.4, 0, 0)
  box(top, 1.3, 1.6, 1.1, 0x2a3a44, 0.4, 1.0, 0.6); box(top, 1.4, 0.14, 1.2, YELLOW, 0.4, 2.6, 0.6)
  box(top, 0.9, 0.9, 2.3, DARK, -1.7, 0.4, 0)
  const boom = put(top, new THREE.Group(), 1.1, 0.8, -0.4); box(boom, 4.6, 0.5, 0.45, YELLOW, 2.3, -0.25, 0)
  const stick = put(boom, new THREE.Group(), 4.5, 0, 0); box(stick, 3.4, 0.4, 0.38, YELLOW, 1.7, -0.2, 0)
  const bucket = put(stick, new THREE.Group(), 3.4, 0, 0)
  box(bucket, 1.1, 0.9, 1.3, 0x3a4348, 0.4, -0.8, 0)
  const mud = box(bucket, 0.95, 0.45, 1.15, 0x6b4a2c, 0.4, -0.05, 0)
  /** One dig cycle, `k` from 0 to 1: reach down, scoop, swing round, drop. */
  const dig = (k: number, swing = 1.7) => {
    const s = (a: number, b: number) => THREE.MathUtils.smoothstep(k, a, b)
    const down = s(0, 0.2) - s(0.32, 0.5), round = s(0.45, 0.65) - s(0.82, 1), drop = s(0.66, 0.72)
    boom.rotation.z = 0.75 - down * 0.72
    stick.rotation.z = -1.35 - s(0.2, 0.34) * 0.5 + s(0.5, 0.65) * 0.3 + s(0.82, 1) * 0.2
    bucket.rotation.z = -0.1 - s(0.2, 0.34) * 0.5 + (drop - s(0.82, 1)) * 1.5 + s(0.82, 1) * 0.5
    top.rotation.y = round * swing
    mud.visible = k > 0.25 && k < 0.7
  }
  dig(0)
  return Object.assign(g, { dig })
}

/** Mobile pump: diesel engine on a trailer. */
export function mobilePump() {
  const g = new THREE.Group()
  box(g, 4.4, 0.3, 2, DARK, 0, 0.6, 0)
  for (const z of [-0.95, 0.95]) wheel(g, 0.5, -0.4, z)
  const engine = box(g, 2.4, 1.5, 1.6, ORANGE, -0.7, 0.9, 0)
  box(g, 1.6, 0.8, 1.64, 0x3b454b, -0.7, 1.2, 0)
  rod(g, 0.1, 0.9, STEEL, -1.5, 2.3, 0.4)
  const drum = rod(g, 0.65, 1.2, 0x2f7f9e, 1.3, 0, 0, 14); drum.rotation.x = Math.PI / 2; drum.position.y = 1.5
  box(g, 1.4, 0.1, 0.1, STEEL, 2.8, 0.6, 0)
  return Object.assign(g, { shake: (t: number) => { engine.position.y = 1.65 + Math.sin(t * 60) * 0.02 } })
}

export function pumpHouse() {
  const g = new THREE.Group()
  box(g, 11, 0.8, 7, 0xb9bdb6, 0, 0, 0); box(g, 9, 4, 5.4, 0xe9e5d8, 0, 0.8, 0); box(g, 9.8, 0.5, 6.2, 0x2f7f9e, 0, 4.8, 0)
  for (const x of [-2.9, 0, 2.9]) { box(g, 1.7, 1.6, 0.1, 0x26343d, x, 2.3, 2.75); pipe(g, [[x, 1.6, 2.6], [x, 2.0, 4.6], [x, 1.2, 6.2], [x, -0.2, 7]], 0.5, 0x2f7f9e) }
  return g
}

export function crane() {
  const g = new THREE.Group()
  box(g, 8, 0.7, 2.4, DARK, 0, 0.7, 0); box(g, 1.9, 2, 2.4, YELLOW, 3.4, 1.2, 0); box(g, 0.1, 0.8, 2, 0x26343d, 4.36, 2.1, 0)
  for (const x of [-2.9, -1.6, 2.9]) for (const z of [-1.1, 1.1]) wheel(g, 0.6, x, z)
  const arm = put(g, new THREE.Group(), -1.6, 1.6, 0)
  box(arm, 2, 1.4, 1.8, YELLOW, 0, 0, 0)
  const boom = put(arm, new THREE.Group(), 0, 1.2, 0); boom.rotation.z = 1.05
  box(boom, 12, 0.6, 0.6, YELLOW, 6, -0.3, 0); box(boom, 11, 0.62, 0.2, ORANGE, 6, -0.3, 0.25)
  return Object.assign(g, { arm })
}

export function boat() {
  const g = new THREE.Group()
  for (const z of [-0.85, 0.85]) { const t = rod(g, 0.36, 4, ORANGE, 0, 0, z, 10); t.rotation.z = Math.PI / 2; t.position.y = 0.35 }
  const bow = rod(g, 0.36, 1.7, ORANGE, 0, 0, 0, 10); bow.rotation.x = Math.PI / 2; bow.position.set(2, 0.45, 0)
  box(g, 3.8, 0.12, 1.5, DARK, 0, 0.15, 0); box(g, 0.5, 0.9, 0.5, 0x33383c, -2.1, 0.2, 0)
  return g
}

const WALLS = [0xf0e2c8, 0xd9e4d4, 0xf3cfa9, 0xc9dde6, 0xf2f0ea, 0xe8bfae], ROOFS = [0xb4532f, 0xa3472c, 0x8d4a35, 0xc26a3d, 0x6f7a7f]
export function house(w = 7, d = 7, floors = 1, shop = false) {
  const g = new THREE.Group(), h = floors * 3.1, wall = pick(WALLS)
  box(g, w, h, d, wall)
  roof(g, w + 1, 1.9, d + 1.2, pick(ROOFS), h)
  for (let f = 0; f < floors; f++) for (const x of [-w * 0.28, w * 0.28]) box(g, 1.3, 1.2, 0.1, 0x38505c, x, f * 3.1 + 1.2, d / 2)
  box(g, 1.2, 2.2, 0.12, pick([0x6e4428, 0x2f6b5c, 0x37566e]), 0, 0, d / 2)
  if (shop) {
    const a = box(g, w, 0.12, 2.2, pick([0xd8574a, 0x3b8ea5, 0xf0b03f]), 0, 2.6, d / 2 + 1); a.rotation.x = 0.22
    box(g, 3, 1, 0.9, 0x8a5a34, -w * 0.18, 0, d / 2 + 1.1)
    for (let i = 0; i < 5; i++) ball(g, 0.2, pick([0xe05c3a, 0xf0b03f, 0x4f9d69]), -w * 0.18 - 1.1 + i * 0.55, 1.15, d / 2 + 1.1)
  }
  return g
}
export function tower(floors: number, w: number, d: number, dark = false) {
  const g = new THREE.Group(), h = floors * 3
  box(g, w, h, d, 0xd9cfbd); box(g, w + 0.6, 1.4, d + 0.6, 0x5b4a3e, 0, h, 0)
  const glass = new THREE.InstancedMesh(geo('box', () => new THREE.BoxGeometry()), mat(dark ? 0x23303a : 0x7f9dad), floors * Math.floor(w / 3))
  const m = new THREE.Matrix4(); let i = 0
  for (let f = 0; f < floors; f++) for (let c = 0; c < Math.floor(w / 3); c++) glass.setMatrixAt(i++, m.makeScale(1.5, 1.5, 0.2).setPosition(-w / 2 + 1.8 + c * 3, f * 3 + 1.8, d / 2))
  g.add(glass)
  return g
}
export function tree(tall = 5) {
  const g = new THREE.Group(), c = pick([0x4c8a3f, 0x5f9a45, 0x3f7a42])
  rod(g, tall * 0.045, tall * 0.55, 0x6d5138, 0, 0, 0, 6)
  ball(g, tall * 0.3, c, 0, tall * 0.68, 0); ball(g, tall * 0.21, c, tall * 0.2, tall * 0.54, tall * 0.08); ball(g, tall * 0.2, c, -tall * 0.17, tall * 0.57, -tall * 0.1)
  return g
}
export function palm(tall = 7) {
  const g = new THREE.Group()
  rod(g, 0.18, tall, 0x8a7355, 0, 0, 0, 6)
  for (let i = 0; i < 7; i++) { const a = put(g, new THREE.Group(), 0, tall, 0); a.rotation.y = (i / 7) * 6.28; const leaf = box(a, 2.6, 0.08, 0.6, 0x4c8a3f, 1.2, 0, 0); leaf.rotation.z = -0.4 }
  return g
}
export function bin(color = 0x2e9e5b) { const g = new THREE.Group(); box(g, 0.8, 1, 0.8, color); box(g, 0.9, 0.14, 0.9, DARK, 0, 1, 0); return g }
export function lamp(on: boolean) { const g = new THREE.Group(); rod(g, 0.09, 6, 0x59646a, 0, 0, 0, 6); box(g, 0.12, 0.12, 2, 0x59646a, 0, 5.9, 0.9); box(g, 0.4, 0.14, 0.9, 0xffe9a8, 0, 5.78, 1.6, on ? 1.5 : 0); return g }
export function cart() { const g = new THREE.Group(); box(g, 2, 0.9, 1, 0x3b8ea5, 0, 0.5, 0); box(g, 2, 0.7, 0.06, 0xdfe9ec, 0, 1.4, 0.4); box(g, 2.3, 0.12, 1.4, 0xd8574a, 0, 2.2, 0); for (const x of [-0.9, 0.9]) rod(g, 0.04, 0.9, 0x6e4428, x, 1.4, -0.4, 5); wheel(g, 0.45, 0, 0.55); wheel(g, 0.45, 0, -0.55); return g }
export function factory() {
  const g = new THREE.Group()
  box(g, 20, 7, 12, 0xa9b3b5)
  for (let i = 0; i < 4; i++) { const r = roof(g, 12.4, 2.4, 5, 0x6f7a7f, 7); r.rotation.y = Math.PI / 2; r.position.x = -7.5 + i * 5 }
  for (const x of [-6, -2]) { rod(g, 1, 9, 0xc9c2b4, x, 7, -3); rod(g, 1.04, 1.4, 0xb23a35, x, 14, -3) }
  for (let i = 0; i < 5; i++) box(g, 2.4, 1.6, 0.1, 0x38505c, -8 + i * 4, 3.4, 6)
  return g
}
export function gate() {
  const g = new THREE.Group(), doors: THREE.Object3D[] = []
  for (const z of [-7.5, -2.5, 2.5, 7.5]) box(g, 3, 13, 1.1, 0xb9bdb6, 0, -5, z)
  box(g, 3.6, 1, 17, 0x9aa1a0, 0, 7.4, 0); box(g, 2.4, 2.2, 15, 0x2f7f9e, 0, 8.4, 0)
  for (const z of [-5, 0, 5]) { doors.push(box(g, 0.5, 6.4, 4, 0xd19a2a, 0, -5, z)); rod(g, 0.16, 3, STEEL, 0, 5, z) }
  return Object.assign(g, { lift: (k: number) => doors.forEach((d) => { d.position.y = -1.8 + k * 5.6 }) })
}

/** A stream of droplets from a nozzle, falling to `floor`. */
export function jet(p: THREE.Object3D, from: THREE.Vector3, speed: THREE.Vector3, floor: number, color = 0xb9dde6, n = 90, size = 0.24) {
  const m = new THREE.InstancedMesh(geo('ball', () => new THREE.IcosahedronGeometry(1, 1)), mat(color, 0.15), n)
  m.frustumCulled = false
  p.add(m)
  const o = new THREE.Matrix4()
  const life = (speed.y + Math.sqrt(speed.y ** 2 + 2 * 9.8 * Math.max(0.1, from.y - floor))) / 9.8
  const tick = (t: number) => {
    for (let i = 0; i < n; i++) {
      const a = ((t / life + i / n) % 1) * life, j = Math.sin(i * 78.2) * 0.12, q = Math.cos(i * 41.7) * 0.12
      o.makeScale(size, size, size).setPosition(from.x + (speed.x + j * 4) * a, from.y + speed.y * a - 4.9 * a * a, from.z + (speed.z + q * 4) * a)
      m.setMatrixAt(i, o)
    }
    m.instanceMatrix.needsUpdate = true
  }
  return Object.assign(m, { tick })
}

/** Choppy low-poly water. Height comes from `wave`, called for every point. */
export function water(w: number, d: number, step: number, color: number) {
  const g = new THREE.PlaneGeometry(w, d, Math.round(w / step), Math.round(d / step)).rotateX(-Math.PI / 2)
  const m = new THREE.Mesh(g, new THREE.MeshPhongMaterial({ color, flatShading: true, transparent: true, opacity: 0.9, shininess: 90, specular: 0x8fa6ad, depthWrite: false }))
  m.receiveShadow = true
  const p = g.attributes.position as THREE.BufferAttribute
  const tick = (t: number, rough = 0.1, extra?: (x: number, z: number) => number) => {
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i)
      p.setY(i, (Math.sin(x * 0.7 + t * 1.7) + Math.sin(z * 0.9 - t * 1.3 + x * 0.3) + Math.sin(x * 1.9 - t * 2.6 + z)) * rough + (extra?.(x, z) ?? 0))
    }
    p.needsUpdate = true
  }
  return Object.assign(m, { tick })
}

export function rain(w: number, h: number, d: number, n = 1400) {
  const pos = new Float32Array(n * 6), g = new THREE.BufferGeometry()
  const at = Array.from({ length: n }, () => [(rnd() - 0.5) * w, rnd() * h, (rnd() - 0.5) * d])
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xc9d8e0, transparent: true, opacity: 0.5 }))
  m.frustumCulled = false
  const len = h * 0.035
  return Object.assign(m, { tick: (t: number) => {
    at.forEach(([x, y, z], i) => { const v = h - ((h - y + t * h * 0.9) % h); pos.set([x, v, z, x + len * 0.12, v + len, z], i * 6) })
    g.attributes.position.needsUpdate = true
  } })
}
