import * as THREE from 'three'
import data from './city.json'
import { ball, box, mat, mobilePump, person, put, rain, rnd, rod, vehicle, type Tick } from './kit.ts'
import type { Stage } from './street.ts'

type P = [number, number]
export const districts = data.districts as { name: string; ring: P[]; at: P }[]
export const rivers = data.rivers as { name: string; lines: P[][] }[]
const roads = data.roads as P[][]
/** West Jakarta as a model on a table. One unit is about 170 m; buildings and vehicles are drawn oversized. */
export interface CityOptions {
  tint?: Record<string, number>; flood?: number; rain?: number; night?: boolean; clouds?: number
  pins?: [string, 'warn' | 'pump' | 'work'][]; labels?: boolean; convoy?: boolean; river?: string; grow?: boolean
}
export interface City extends Stage { flood: THREE.Object3D; setFlood: (width: number) => void }
export const TOP = 1.2

export const inside = (x: number, y: number, ring: P[]) => {
  let hit = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (ring[i][1] > y !== ring[j][1] > y && x < ((ring[j][0] - ring[i][0]) * (y - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) hit = !hit
  return hit
}
const near = (x: number, y: number, lines: P[][], within: number) => lines.some((l) => l.some((b, i) => {
  if (!i) return false
  const a = l[i - 1], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y) < within
}))
function ribbon(lines: P[][], width: number, y: number, ragged = 0) {
  const pos: number[] = [], index: number[] = []
  for (const l of lines) l.forEach((p, i) => {
    const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const n = pos.length / 3
    for (const s of [1, -1]) { const w = (width / 2) * (1 + ragged * Math.sin(i * 2.3 + s + l.length)); pos.push(p[0] - ((b[1] - a[1]) / len) * w * s, y, p[1] + ((b[0] - a[0]) / len) * w * s) }
    if (i) index.push(n - 2, n, n - 1, n, n + 1, n - 1)
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals()
  return g
}

export function city(o: CityOptions): City {
  const scene = new THREE.Scene(), ticks: Tick[] = [], anchors: Stage['anchors'] = {}
  const sky = o.night ? 0x1b2731 : o.rain ? 0x70808a : 0x9fcfe4
  scene.background = new THREE.Color(sky); scene.fog = new THREE.Fog(sky, 110, 260)
  scene.add(new THREE.HemisphereLight(0xe6f2fb, 0x7c7461, o.night ? 1.4 : 1.9))
  const sun = new THREE.DirectionalLight(0xfff0d6, o.night ? 0.5 : o.rain ? 1.1 : 3)
  sun.position.set(-40, 60, 30); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.08
  Object.assign(sun.shadow.camera, { left: -58, right: 58, top: 55, bottom: -55, near: 1, far: 170 })
  scene.add(sun)
  box(scene, 150, 1, 130, o.night ? 0x33484f : 0x7fa3a5, 0, -1.6, 0)
  const all = rivers.flatMap((r) => r.lines)

  for (const d of districts) {
    const shape = new THREE.Shape(d.ring.map(([x, y]) => new THREE.Vector2(x, -y)))
    const tint = o.tint?.[d.name]
    const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: TOP + (tint ? 0.25 : 0), bevelEnabled: false }).rotateX(-Math.PI / 2), [mat(tint ?? 0x9fb377), mat(0x8c6d4c)])
    slab.receiveShadow = true
    scene.add(slab)
    anchors[d.name] = new THREE.Vector3(d.at[0], TOP + 3.4, d.at[1])
  }

  // Homes, blocks and trees fill whatever the rivers and roads leave free.
  const homes: number[][] = [], greens: number[][] = []
  for (let i = 0; i < 15000 && homes.length < 3300; i++) {
    const x = rnd() * 100 - 50, y = rnd() * 92 - 46
    const d = districts.find((q) => inside(x, y, q.ring))
    if (!d || near(x, y, all, 1.0) || near(x, y, roads, 0.62)) continue
    const lift = o.tint?.[d.name] ? 0.25 : 0
    if (rnd() < 0.13) greens.push([x, y, 0.5 + rnd() * 0.5, lift])
    else homes.push([x, y, 0.5 + rnd() * 0.4, rnd() < 0.014 ? 1.5 + rnd() * 1.6 : 0.3 + rnd() * 0.4, rnd() * 0.5 + (Math.floor(rnd() * 2) * Math.PI) / 2, lift])
  }
  const m = new THREE.Matrix4(), c = new THREE.Color(), white = () => new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true })
  const walls = new THREE.InstancedMesh(new THREE.BoxGeometry().translate(0, 0.5, 0), white(), homes.length), roofs = new THREE.InstancedMesh(new THREE.ConeGeometry(0.78, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0), white(), homes.length)
  homes.forEach(([x, y, w, h, a, lift], i) => {
    const high = h > 1
    walls.setColorAt(i, c.set(high ? [0xd9cfbd, 0xc3ccd0, 0xb9c4bd][i % 3] : [0xf0e2c8, 0xe8d5bd, 0xf2f0ea, 0xd9e4d4][i % 4])); roofs.setColorAt(i, c.set(high ? 0x6f7a7f : [0xb4532f, 0xc26a3d, 0xa3472c, 0x8d4a35, 0x7f8a8c][i % 5]))
    walls.setMatrixAt(i, m.makeRotationY(a).scale(new THREE.Vector3(w, h, w * 0.85)).setPosition(x, TOP + lift, y))
    roofs.setMatrixAt(i, m.makeRotationY(a).scale(new THREE.Vector3(w * 1.05, high ? 0.12 : 0.34, w * 0.9)).setPosition(x, TOP + lift + h, y))
  })
  const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.62, 0), white(), greens.length)
  greens.forEach(([x, y, s, lift], i) => { crowns.setMatrixAt(i, m.makeScale(s, s * 1.2, s).setPosition(x, TOP + lift + s * 0.55, y)); crowns.setColorAt(i, c.setHSL(0.27, 0.36, 0.34 + (i % 5) * 0.03)) })
  for (const q of [walls, roofs, crowns]) { q.castShadow = q.receiveShadow = true; q.frustumCulled = false; scene.add(q) }

  const flat = (g: THREE.BufferGeometry, material: THREE.Material, order: number) => { const q = new THREE.Mesh(g, material); q.receiveShadow = true; q.renderOrder = order; scene.add(q); return q }
  flat(ribbon(roads, 0.85, TOP + 0.3), new THREE.MeshLambertMaterial({ color: 0x4b4f54, side: THREE.DoubleSide }), 1)
  flat(ribbon(all, 1.35, TOP + 0.32), new THREE.MeshPhongMaterial({ color: 0x4a93a8, shininess: 80, side: THREE.DoubleSide }), 2)
  if (o.river) {
    const glow = new THREE.MeshBasicMaterial({ color: 0xffe07a, transparent: true, side: THREE.DoubleSide, depthWrite: false })
    flat(ribbon(rivers.find((r) => r.name === o.river)!.lines, 2, TOP + 0.31), glow, 1)
    ticks.push((t) => { glow.opacity = 0.65 + Math.sin(t * 4) * 0.3 })
  }
  const floodMat = new THREE.MeshPhongMaterial({ color: 0x7e6b4b, transparent: true, opacity: 0.86, shininess: 100, specular: 0x9db2b8, side: THREE.DoubleSide, depthWrite: false })
  const flood = flat(new THREE.BufferGeometry(), floodMat, 3)
  const setFlood = (w: number) => { flood.geometry.dispose(); flood.geometry = ribbon(all, w, TOP + 0.36 + w * 0.045, 0.32); flood.visible = w > 0 }
  setFlood(o.flood ?? 0)
  if (o.grow) ticks.push((t) => { const k = 0.6 + 0.4 * Math.min(1, (t % 24) / 16); flood.position.y = (k - 1) * 0.75 })

  // Traffic, following the real roads and keeping left.
  const bodies = new THREE.InstancedMesh(new THREE.BoxGeometry(0.52, 0.24, 0.26).translate(0, 0.14, 0), white(), 420), paths = roads.map((r) => { const at = [0]; for (let i = 1; i < r.length; i++) at.push(at[i - 1] + Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1])); return { r, at, len: at.at(-1)! } })
  const total = paths.reduce((s, q) => s + q.len, 0)
  const cars = Array.from({ length: 420 }, (_, i) => { let k = rnd() * total; const path = paths.find((q) => (k -= q.len) < 0) ?? paths[0]; bodies.setColorAt(i, c.set([0xf4f4f2, 0x2b2f36, 0xd8453a, 0xf4c430, 0x2f6fb0, 0xf4f4f2][i % 6])); return { path, s: rnd() * path.len, way: i % 2 ? 1 : -1, v: (1.1 + rnd() * 0.7) * (o.flood ? 0.4 : 1) } })
  bodies.frustumCulled = false; bodies.castShadow = true; scene.add(bodies)
  ticks.push((_t, dt) => {
    cars.forEach((q, n) => {
      q.s = (q.s + q.v * dt) % q.path.len
      const s = q.way > 0 ? q.s : q.path.len - q.s, { r, at } = q.path
      let i = 1; while (i < r.length - 1 && at[i] < s) i++
      const a = r[i - 1], b = r[i], l = at[i] - at[i - 1] || 1, k = (s - at[i - 1]) / l, dx = ((b[0] - a[0]) / l) * q.way, dy = ((b[1] - a[1]) / l) * q.way
      bodies.setMatrixAt(n, m.makeRotationY(-Math.atan2(dy, dx)).setPosition(a[0] + (b[0] - a[0]) * k + dy * 0.2, TOP + 0.31, a[1] + (b[1] - a[1]) * k - dx * 0.2))
    })
    bodies.instanceMatrix.needsUpdate = true
  })

  for (const [name, kind] of o.pins ?? []) {
    const p = put(scene, new THREE.Group(), 0, 0, 0), at = anchors[name], color = { warn: 0xe0442c, pump: 0x2f8fb4, work: 0xf4c430 }[kind]
    ball(p, 1.25, color, 0, 2.9, 0); const tip = rod(p, 0.9, 1.9, color, 0, 0.3, 0, 8); tip.geometry = new THREE.CylinderGeometry(1, 0.04, 1, 8)
    if (kind === 'warn') { box(p, 0.3, 0.95, 0.3, 0xffffff, 0, 2.75, 1.15, 0.6); box(p, 0.3, 0.28, 0.3, 0xffffff, 0, 2.3, 1.15, 0.6) }
    else { const q = put(p, kind === 'pump' ? mobilePump() : person('worker'), 0, 4, 0); q.scale.setScalar(kind === 'pump' ? 0.75 : 1.2); ticks.push((t) => { q.rotation.y = t }) }
    ticks.push((t) => p.position.set(at.x, TOP + 1.2 + Math.sin(t * 3 + at.x) * 0.35, at.z))
  }
  if (o.convoy) {
    const a = anchors['Kebon Jeruk'], b = anchors.Cengkareng, trucks = [0, 1, 2].map((i) => { const g = put(scene, new THREE.Group()); const v = put(g, vehicle('truck')); const p = put(g, mobilePump(), -5.6, 0, 0); v.scale.setScalar(1); p.scale.setScalar(1); g.scale.setScalar(0.52); return { g, i } })
    for (let i = 0; i < 26; i++) { const dot = ball(scene, 0.3, 0xffe07a, THREE.MathUtils.lerp(a.x, b.x, i / 25), TOP + 1.9, THREE.MathUtils.lerp(a.z, b.z, i / 25)); dot.castShadow = false; ticks.push((t) => dot.scale.setScalar(0.22 + 0.16 * Math.max(0, Math.sin(t * 5 - i * 0.5)))) }
    ticks.push((t) => trucks.forEach(({ g, i }) => { const k = Math.min(1, Math.max(0, ((t * 0.07) % 1.3) - i * 0.11)); g.position.set(THREE.MathUtils.lerp(a.x, b.x, k), TOP + 1.2, THREE.MathUtils.lerp(a.z, b.z, k)); g.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x); g.visible = k < 1 }))
  }
  for (let i = 0; i < (o.clouds ?? 0); i++) {
    const g = put(scene, new THREE.Group()), tone = o.rain ? 0x59666e : 0xf4f7f8, x = rnd() * 110, z = -48 + rnd() * 16
    for (let k = 0; k < 5; k++) { const b = ball(g, 2.2 + rnd() * 2, tone, k * 2.6 - 5, rnd(), rnd() * 3); b.scale.y *= 0.6; b.castShadow = !o.rain }
    ticks.push((t) => g.position.set(((x + t * 1.6) % 110) - 55, 17 + (i % 3) * 2.5, z))
  }
  if (o.rain) { const r = put(scene, rain(100, 18, 80, Math.round(o.rain * 2600)), 0, TOP, 0); ticks.push((t) => r.tick(t)) }
  return { scene, anchors, flood, setFlood, tick: (t, dt) => ticks.forEach((f) => f(t, dt)) }
}
