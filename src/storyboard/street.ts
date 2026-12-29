import * as THREE from 'three'
import { DARK, bin, boat, box, cart, crane, excavator, factory, gate, house, jet, lamp, mat, mobilePump, palm, person, pick, pipe, pumpHouse, put, rain, ball, rnd, rod, tower, tree, vehicle, water, type CarKind, type Person, type Pose, type Tick } from './kit.ts'

/** The riverside set: river in front, then a promenade, a road, houses and towers. Metres, x along the river. */
export interface StreetOptions {
  level?: number // water height; the ground is 0, the river bed -5
  rain?: number; night?: boolean; storm?: boolean; dusk?: boolean
  traffic?: number; speed?: number; crowd?: number; trash?: number; umbrellas?: boolean; run?: boolean
  actors?: Actor[]
  wave?: boolean
}
export type Actor = 'life' | 'crane' | 'pumps' | 'ghost' | 'dredge' | 'canal' | 'litter' | 'factory' | 'rescue' | 'gate' | 'stranded' | 'cheer' | 'mayor' | 'cleanup' | 'pump'
export interface Stage { scene: THREE.Scene; tick: Tick; anchors: Record<string, THREE.Vector3> }

export function street(o: StreetOptions): Stage {
  const scene = new THREE.Scene(), ticks: Tick[] = [], anchors: Stage['anchors'] = {}
  const actors = new Set(o.actors), level = o.level ?? -3
  const wet = !!o.rain
  const sky = o.night ? 0x18222c : o.dusk ? 0xf2b988 : o.storm ? 0x5d6a72 : wet ? 0x8b9aa2 : 0xa9d5ea
  scene.background = new THREE.Color(sky)
  scene.fog = new THREE.Fog(sky, 70, 230)
  const hemi = new THREE.HemisphereLight(o.night ? 0x5d7894 : 0xe6f2fb, 0x7c7461, o.night ? 1.5 : wet ? 2 : 1.9)
  const sun = new THREE.DirectionalLight(o.dusk ? 0xffc080 : 0xfff2dc, o.night ? 0.5 : wet ? 0.9 : 3)
  sun.position.set(o.dusk ? -60 : -35, o.dusk ? 28 : 60, 45)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.12
  Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 50, bottom: -45, near: 1, far: 200 })
  scene.add(hemi, sun)

  const slab = (x0: number, x1: number, z0: number, z1: number, color: number, top = 0) => box(scene, x1 - x0, 8, z1 - z0, color, (x0 + x1) / 2, top - 8, (z0 + z1) / 2)
  const canal = actors.has('canal')
  slab(-90, 90, -110, -6, 0x8fa06a)
  if (canal) { slab(-90, 6, 10, 60, 0x83a857); slab(16, 90, 10, 60, 0x83a857); slab(6, 16, 34, 60, 0x9a7146, -0.2); box(scene, 10, 1, 24, 0x7a5636, 11, -5.4, 22) }
  else slab(-90, 90, 10, 60, 0x83a857)
  box(scene, 180, 3, 16, 0x5d4a35, 0, -8, 2)
  for (const z of [-6, 10]) if (!(canal && z === 10)) box(scene, 180, 6, 0.5, 0xb7bab2, 0, -5.4, z)
  if (canal) for (const [x, w] of [[-42, 96], [53, 74]]) box(scene, w, 6, 0.5, 0xb7bab2, x, -5.4, 10)
  box(scene, 180, 0.12, 4.4, 0xc9c3b4, 0, 0, -8.4) // promenade
  box(scene, 180, 0.1, 11, 0x4b4f54, 0, 0, -16.2)
  for (let x = -88; x < 90; x += 6) box(scene, 3, 0.02, 0.18, 0xf1eee2, x, 0.1, -16.2)
  for (const z of [-10.9, -21.5]) box(scene, 180, 0.02, 0.16, 0xf1eee2, 0, 0.1, z)
  box(scene, 180, 0.22, 3.4, 0xbdb7a8, 0, 0, -23.6)
  for (let x = -88; x < 90; x += 3) { rod(scene, 0.05, 1, 0xe8e8e0, x, 0, -6.5, 5) }
  box(scene, 180, 0.08, 0.08, 0xe8e8e0, 0, 1, -6.5)

  for (let x = -66; x <= 66; x += 11) {
    const f = actors.has('factory') && x > 6 && x < 34
    if (!f) { put(scene, house(7.5, 7, rnd() < 0.4 ? 2 : 1, rnd() < 0.5), x + rnd() * 1.5, 0, -30.5); put(scene, house(7, 7, rnd() < 0.6 ? 2 : 1), x + 3 + rnd() * 2, 0, -41) }
    put(scene, house(7, 7, 2), x - 2 + rnd() * 3, 0, -52)
    if (rnd() < 0.75) put(scene, tree(4 + rnd() * 3), x + 5.6, 0, -26.4)
  }
  put(scene, tower(23, 30, 12, o.night), -30, 0, -76); put(scene, tower(20, 24, 12, o.night), 14, 0, -84); put(scene, tower(25, 20, 12, o.night), 52, 0, -78)
  for (let x = -62; x < 64; x += 13) if (!(canal && Math.abs(x - 11) < 10) && !((actors.has('mayor') || actors.has('cheer')) && Math.abs(x) < 30)) put(scene, rnd() < 0.4 ? palm() : tree(4.5 + rnd() * 2.5), x + rnd() * 4, 0, 15 + rnd() * 10)
  for (let x = -60; x < 64; x += 20) put(scene, lamp(!!o.night && x < 10), x, 0, -10.4)

  const surface = put(scene, water(180, 170, 2.4, o.level && o.level > -1 ? 0x7d6a4c : actors.has('dredge') ? 0x76694d : 0x5f8b91), 0, level, -25)
  ticks.push((t) => surface.tick(t, o.storm ? 0.15 : 0.07, o.wave ? (x) => { const d = front(t) - x; return 1.9 * THREE.MathUtils.smoothstep(d, 0, 9) + 1.3 * Math.exp(-(((d - 7) / 4) ** 2)) } : undefined))
  if (o.wave) for (let i = 0; i < 46; i++) { const b = ball(scene, 0.35 + rnd() * 0.5, 0xf1f6f5, 0, 0, -5.6 + (i / 46) * 15), off = rnd() * 3; ticks.push((t) => b.position.set(front(t) - 3 - off, level + 1.3 + off * 0.35 + Math.sin(t * 9 + i) * 0.25, b.position.z)) }

  if (o.trash) {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial({ color: 0xffffff }), o.trash), q = new THREE.Matrix4(), c = new THREE.Color()
    const bits = Array.from({ length: o.trash }, (_, i) => { m.setColorAt(i, c.set(pick([0xf2f2f2, 0x3b8ea5, 0xd8574a, 0xf0b03f, 0x2b2f36, 0x6fae6b]))); return [rnd() * 120, -5 + rnd() * 14, 0.25 + rnd() * 0.55, rnd() * 6] })
    m.frustumCulled = false
    scene.add(m)
    ticks.push((t) => { bits.forEach(([x, z, s, r], i) => m.setMatrixAt(i, q.makeRotationY(r + t * 0.1).scale(new THREE.Vector3(s, s * 0.5, s * 0.8)).setPosition(((x + t * 1.1) % 120) - 60, level + 0.12 + Math.sin(t * 2 + r) * 0.07, z))); m.instanceMatrix.needsUpdate = true })
  }

  // Traffic keeps left: the far side drives right (+x), the near side drives left.
  const kinds: CarKind[] = ['motor', 'car', 'motor', 'angkot', 'motor', 'car', 'truck', 'motor', 'bus', 'car']
  const lanes = [-20, -17.6, -14.8, -12.4].map((z, i) => ({ z, way: i < 2 ? 1 : -1, pace: [6.5, 9, 9, 6.5][i] }))
  lanes.forEach(({ z, way, pace }, li) => {
    const n = Math.round((o.traffic ?? 1) * 7)
    for (let i = 0; i < n; i++) {
      const v = put(scene, vehicle(kinds[(i * 3 + li * 4) % kinds.length], o.night || o.storm), 0, 0.1, z)
      v.rotation.y = way > 0 ? 0 : Math.PI
      const start = (i / n) * 150 + li * 9
      ticks.push((t) => {
        const run = (start + t * pace * (o.speed ?? 1)) % 150
        v.position.x = way * (run - 75)
        if (level > 0.2 && !(o.speed ?? 1)) { v.position.y = 0.1 + Math.sin(t * 1.4 + i) * 0.05; v.rotation.z = Math.sin(t + i) * 0.03 }
      })
    }
  })

  const walkers = (n: number, z: number, spread: number) => {
    for (let i = 0; i < n; i++) {
      const p = put(scene, person('citizen', !!o.umbrellas && rnd() < 0.7), 0, z < -20 ? 0.22 : 0.12, z + (rnd() - 0.5) * spread), way = rnd() < 0.5 ? 1 : -1, speed = (o.run ? 4.2 : 1.3) * (0.8 + rnd() * 0.4), start = rnd() * 110
      p.rotation.y = way > 0 ? 0 : Math.PI
      ticks.push((t) => { p.position.x = way * (((start + t * speed) % 110) - 55); p.pose(o.run ? 'run' : 'walk', t + start) })
    }
  }
  walkers(Math.round((o.crowd ?? 1) * 12), -23.6, 2.2)
  walkers(Math.round((o.crowd ?? 1) * 7), -8.6, 2.4)
  const cast = (role: Parameters<typeof person>[0], pose: Pose, x: number, y: number, z: number, turn = 0): Person => {
    const p = put(scene, person(role), x, y, z)
    p.rotation.y = turn
    const off = rnd() * 9
    ticks.push((t) => p.pose(pose, t + off))
    return p
  }

  if (actors.has('life')) {
    put(scene, cart(), -9, 0.12, -8.8); cast('citizen', 'work', -9, 0.12, -9.8, -1.5); cast('citizen', 'stand', -8, 0.12, -7.4, 1.6); cast('citizen', 'stand', -10, 0.12, -7.3, 1.4)
    for (const [x, z] of [[3, 14.5], [6, 15.6], [8.6, 14]]) { const k = cast('citizen', 'run', x, 0, z); k.scale.setScalar(0.68); ticks.push((t) => { const a = t * 1.1 + x; k.position.set(6 + Math.cos(a) * 3, 0, 14.6 + Math.sin(a) * 1.6); k.rotation.y = -a - Math.PI / 2 }) }
    const flag = put(scene, new THREE.Group(), 12, 0.12, -7.6); rod(flag, 0.06, 6, 0xe8e8e0); box(flag, 1.8, 0.55, 0.04, 0xc8201e, 0.95, 5.35, 0); box(flag, 1.8, 0.55, 0.04, 0xf7f7f5, 0.95, 4.8, 0)
    ticks.push((t) => { flag.rotation.y = Math.sin(t * 1.3) * 0.15 })
  }
  if (actors.has('mayor')) { const m = cast('mayor', 'wave', 7, 0, 21, -1.2); m.scale.setScalar(2.2); anchors.mayor = new THREE.Vector3(7, 4.8, 21) }
  if (actors.has('ghost')) {
    const g = put(scene, mobilePump(), 4, 0.1, -8.4); g.scale.setScalar(1.35)
    const see = new THREE.MeshBasicMaterial({ color: 0x5fe08a, transparent: true, opacity: 0.55, depthWrite: false })
    g.traverse((m) => { if (m instanceof THREE.Mesh) { m.material = see; m.castShadow = false } })
    const ring = put(scene, new THREE.Mesh(new THREE.RingGeometry(5.2, 5.8, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5fe08a, transparent: true, opacity: 0.9 })), 4, 0.3, -8.4)
    ticks.push((t) => { see.opacity = 0.45 + Math.sin(t * 4) * 0.15; ring.scale.setScalar(1 + Math.sin(t * 4) * 0.05) })
    anchors.ghost = new THREE.Vector3(4, 4.6, -8.4)
  }
  if (actors.has('crane')) {
    const c = put(scene, crane(), -8, 0.1, -9)
    const load = put(scene, mobilePump(), 0, 0, 0), rope = rod(scene, 0.05, 1, DARK, 0, 0, 0, 5)
    const flowing = jet(scene, new THREE.Vector3(8.5, 1.2, -5.4), new THREE.Vector3(1.2, 2.2, 5.5), level, 0xb9dde6, 130, 0.3)
    pipe(scene, [[6.4, 1.2, -8.6], [7.6, 1.6, -7.8], [8.4, 1.4, -6.2], [8.5, 1.2, -5.2]], 0.32, 0x2f7f9e)
    cast('worker', 'wave', 9.6, 0.12, -9.6, 2.9); cast('worker', 'work', 4.4, 0.12, -6.9, 1.2); cast('worker', 'point', 0.4, 0.12, -7.4, 0)
    ticks.push((t) => { // hoist, swing across, lower, then pump
      const k = (t % 14) / 14, s = THREE.MathUtils.smoothstep, lift = s(k, 0, 0.14) - s(k, 0.36, 0.5), over = s(k, 0.12, 0.38)
      c.arm.rotation.y = -1.25 + over * 1.25 + s(k, 0.6, 0.8) * -0.5
      const a = c.arm.rotation.y, r = 6.4, hx = -9.6 + Math.cos(a) * r + over * 7.4, hz = -9 - Math.sin(a) * r
      load.position.set(THREE.MathUtils.lerp(-7.6, 5, over), 0.12 + lift * 5, THREE.MathUtils.lerp(-3.2 + 0, -8.6, over) - (1 - over) * 5.6)
      rope.visible = k < 0.55
      const top = 13.2, bottom = load.position.y + 2.6
      rope.scale.y = top - bottom
      rope.position.set(load.position.x, (top + bottom) / 2, load.position.z)
      c.position.x = load.position.x - (hx - c.position.x) * 0 - 9 + Math.cos(a) * 0
      flowing.visible = k > 0.56
      flowing.tick(t)
      load.shake(k > 0.56 ? t : 0)
    })
    anchors.pump = new THREE.Vector3(5, 5.2, -8.6)
  }
  if (actors.has('pumps')) {
    put(scene, pumpHouse(), 16, 0.1, -12.6).scale.setScalar(0.85)
    for (const x of [13.5, 16, 18.5]) { const j = jet(scene, new THREE.Vector3(x, 0.4, -6.4), new THREE.Vector3(0, 1.6, 5), level, 0xb9dde6, 90, 0.34); ticks.push((t) => j.tick(t)) }
    anchors.pumps = new THREE.Vector3(16, 6.4, -12)
  }
  if (actors.has('pumps') || actors.has('pump')) {
    const m = put(scene, mobilePump(), -6, 0.12, -8.6), j = jet(scene, new THREE.Vector3(-3, 1.4, -6), new THREE.Vector3(1, 2, 5), level, 0xb9dde6, 90, 0.28)
    pipe(scene, [[-4.6, 1.4, -8.6], [-3.4, 1.8, -7.6], [-3, 1.4, -5.8]], 0.3, 0x2f7f9e)
    ticks.push((t) => { m.shake(t); j.tick(t) })
    cast('worker', 'work', -7.6, 0.12, -7, 1.4)
  }
  if (actors.has('dredge')) {
    const barge = put(scene, new THREE.Group(), 0, level, 3.4)
    box(barge, 13, 1.1, 6.4, 0x3c5a68, 0, -0.35, 0); for (const x of [-5.6, 5.6]) for (const z of [-2.8, 2.8]) rod(barge, 0.16, 5, 0x8b979c, x, -2.6, z, 6)
    const ex = put(barge, excavator(), -2, 0.75, 0); ex.rotation.y = 0.25
    const hopper = put(barge, new THREE.Group(), 0, 0, 0)
    const truck = put(scene, vehicle('truck'), 1, 0.12, -8.6), pile = ball(truck, 1.4, 0x6b4a2c, -1, 1.5, 0); pile.scale.set(1.9, 0.9, 1); box(truck, 4.2, 1.1, 2.2, 0xc7782c, -1, 0.9, 0)
    const drip = jet(scene, new THREE.Vector3(3.4, level + 4, 1.5), new THREE.Vector3(0, 0, 0), level, 0x8a6a45, 26, 0.16)
    ticks.push((t) => {
      const k = (t % 7) / 7
      ex.dig(k, 1.35)
      barge.position.y = level + Math.sin(t * 1.2) * 0.08
      barge.rotation.z = Math.sin(t * 0.9) * 0.012
      pile.scale.y = 0.55 + ((Math.floor(t / 7) % 5) + THREE.MathUtils.smoothstep(k, 0.68, 0.78)) * 0.16
      drip.visible = k > 0.4 && k < 0.62
      drip.tick(t)
    })
    void hopper
    cast('worker', 'point', 4.4, level + 0.76, 4.6, 2.2); cast('worker', 'wave', 5.5, 0.12, -7.4, 1.2); cast('worker', 'work', -4, 0.12, -7.2, -1.2)
    anchors.barge = new THREE.Vector3(-2, level + 8.4, 3.4)
  }
  if (canal) {
    const a = put(scene, excavator(), 2.6, 0, 28), b = put(scene, excavator(), 19.6, 0, 33); a.rotation.y = -0.15; b.rotation.y = 3.4
    ticks.push((t) => { a.dig((t % 7) / 7, 1.9); b.dig(((t + 3.4) % 7) / 7, -1.9) })
    for (const [x, z] of [[2.4, 36], [21, 26], [22.5, 38]]) { const h = ball(scene, 2.4, 0x8a6238, x, 0.4, z); h.scale.set(3, 1.6, 2.4) }
    const truck = put(scene, vehicle('truck'), 25, 0, 22); truck.rotation.y = 1.2; const p = ball(truck, 1.2, 0x6b4a2c, -1, 1.4, 0); p.scale.set(1.8, 0.9, 1)
    for (const z of [14, 20, 26]) for (const x of [5.6, 16.4]) box(scene, 0.7, 1.4, 5.6, 0xb7bab2, x, -0.9, z)
    cast('worker', 'point', 4, 0, 17, 0.4); cast('worker', 'work', 18.6, 0, 18, 3); cast('worker', 'walk', 18, 0, 23, 1.6)
    anchors.canal = new THREE.Vector3(11, 1.5, 20)
  }
  if (actors.has('litter')) {
    const bad = cast('citizen', 'throw', -1, 0.12, -7.4, -1.57), bag = box(scene, 0.5, 0.45, 0.4, 0x2b2f36)
    ticks.push((t) => { const k = (((t + 0) * 0.7) % 1); bag.position.set(-1 + k * 0.4, 1.9 + k * 3.2 - k * k * 8.2, -7 + k * 5.4); bag.rotation.x = t * 5 })
    void bad
    const off = cast('officer', 'point', 2.4, 0.12, -7.6, Math.PI), two = cast('officer', 'stand', 3.7, 0.12, -8.6, Math.PI)
    box(two.hand, 0.05, 0.4, 0.3, 0xfaf7ea, 0.1, -0.1, 0); void off
    for (const [x, c] of [[6.4, 0x2e9e5b], [7.6, YELLOW_BIN], [8.8, 0xc8413a]] as const) put(scene, bin(c), x, 0.12, -9.6)
    cast('citizen', 'point', -4.6, 0.12, -8.8, 0); cast('citizen', 'stand', -5.6, 0.12, -7.8, 0)
    anchors.litter = new THREE.Vector3(2.4, 2.6, -7.6)
  }
  if (actors.has('factory')) {
    put(scene, factory(), 20, 0, -36)
    const smoke = Array.from({ length: 16 }, (_, i) => { const b = ball(scene, 1, 0x7d8488); b.castShadow = false; return { b, i } })
    ticks.push((t) => smoke.forEach(({ b, i }) => { const k = (t * 0.12 + i / 16) % 1; b.position.set((i % 2 ? 14 : 18) + k * 9, 15.5 + k * 13, -39); b.scale.setScalar(0.9 + k * 2.8) }))
    pipe(scene, [[14, -1.6, -8], [14, -1.6, -6], [14, -1.8, -5]], 0.8, 0x59646a)
    const waste = jet(scene, new THREE.Vector3(14, -1.7, -4.6), new THREE.Vector3(0, 0.3, 3), level, 0x51306b, 140, 0.4), stain = put(scene, new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4a2b62, transparent: true, opacity: 0.6, depthWrite: false })), 20, level + 0.28, 0.5)
    stain.scale.set(13, 1, 4.6); stain.renderOrder = 2
    ticks.push((t) => { waste.tick(t); stain.scale.x = 13 + Math.sin(t) * 0.8 })
    cast('officer', 'point', 10.4, 0.12, -7.2, -0.3); cast('worker', 'stand', 8.8, 0.12, -7.6, 0)
    anchors.waste = new THREE.Vector3(14, 1.2, -4.6)
  }
  if (actors.has('gate')) {
    const g = put(scene, gate(), 8, 0, 2), wide = put(scene, water(82, 15.4, 2, 0x4d7484), 49, level + 1.7, 2)
    ticks.push((t) => { g.lift(0.5 - Math.cos(t * 0.5) * 0.5); wide.tick(t, 0.13) })
    for (const z of [-3, 7]) { const j = jet(scene, new THREE.Vector3(9.8, 5.4, z), new THREE.Vector3(6, 3, 0), level + 1.7, 0xb9dde6, 110, 0.32); ticks.push((t) => j.tick(t)) }
    anchors.gate = new THREE.Vector3(8, 12, 2)
  }
  if (actors.has('rescue')) {
    for (const [x, z, way] of [[-6, -2, 1], [9, -14, -1]] as const) {
      const b = put(scene, boat(), x, level, z); b.rotation.y = way > 0 ? 0.2 : Math.PI + 0.15
      const at = [person('rescuer'), person('citizen'), person('citizen')]
      at.forEach((p, i) => { put(b, p, 1 - i * 1.1, 0.25, i ? (i - 1.5) * 0.7 : 0); if (i) p.scale.setScalar(0.85) })
      ticks.push((t) => { b.position.x = x + Math.sin(t * 0.25) * 5 * way; b.position.y = level + 0.05 + Math.sin(t * 1.7 + x) * 0.09; b.rotation.z = Math.sin(t * 1.3 + x) * 0.03; at[0].pose('point', t); at[1].pose('sit', t); at[2].pose('wave', t) })
      if (way > 0) { const tag = (anchors.boat = new THREE.Vector3()); ticks.push(() => tag.copy(b.position).setY(level + 3.2)) }
    }
    for (const [x, y, z] of [[-11, 5.9, -30], [-9.4, 5.6, -29.4], [11.8, 5.8, -30]]) cast('citizen', 'wave', x, y - 1.3, z + 3.4, -1.5)
  }
  if (actors.has('stranded')) for (let i = 0; i < 5; i++) { const p = cast('citizen', i % 2 ? 'wave' : 'walk', -10 + i * 4.6, 0.1, -8.8 - (i % 2), i % 2 ? -1.5 : 0); if (!(i % 2)) ticks.push((t) => { p.position.x = -10 + i * 4.6 + ((t * 0.5) % 8) }) }
  if (actors.has('cheer')) for (let i = 0; i < 16; i++) cast(i % 4 === 0 ? 'worker' : 'citizen', i % 3 ? 'cheer' : 'wave', -11 + i * 1.5, 0, 14 + (i % 3) * 1.5, -1.57)
  if (actors.has('cleanup')) { for (let i = 0; i < 6; i++) { const p = cast('worker', 'work', -16 + i * 6, 0.12, -8.6 + (i % 2), i); rod(p.hand, 0.04, 1.8, 0x8a5a34, 0, -1.4, 0, 5); box(p.hand, 0.5, 0.1, 0.2, 0x6e4428, 0, -1.5, 0) } }

  if (o.rain) { const r = put(scene, rain(110, 46, 90, Math.round(o.rain * 2600)), 0, 0, -8); ticks.push((t) => r.tick(t)) }
  if (o.storm) ticks.push((t) => { const f = t % 7, on = f < 0.09 || (f > 0.2 && f < 0.27); hemi.intensity = (o.night ? 1.5 : 2) + (on ? 4 : 0); (scene.background as THREE.Color).set(on ? 0xc4d3dd : sky) })
  void mat
  return { scene, anchors, tick: (t, dt) => ticks.forEach((f) => f(t, dt)) }
}
const front = (t: number) => ((t * 7 + 40) % 150) - 75 // where the upstream wave has got to
const YELLOW_BIN = 0xf0b03f
