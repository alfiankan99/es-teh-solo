import * as THREE from 'three'
import { controls, depthAt } from './flood.ts'
import type { XY } from './geo.ts'
import { game, height, relief } from './site.ts'
import { scene } from './towers3d.ts'
import { FLEET, LANE, river, roads, stepTraffic, vehicles } from './traffic.ts'
import { waterShader, waterUniforms } from './water.ts'

type P3 = readonly [number, number, number]

/** Triangles for a flat band along a line, `shift` metres left of it. */
export class Ribbons {
  pos: number[] = []
  uv: number[] = []
  index: number[] = []
  add(path: readonly P3[], width: number, shift = 0) {
    const first = this.pos.length / 3
    let along = 0
    path.forEach((p, i) => {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)]
      if (i) along += Math.hypot(p[0] - a[0], p[1] - a[1])
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const [nx, ny] = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len]
      for (const s of [shift + width / 2, shift - width / 2]) this.pos.push(p[0] + nx * s, p[1] + ny * s, p[2])
      this.uv.push(along, 1, along, 0)
      const n = first + i * 2
      if (i) this.index.push(n - 2, n - 1, n, n, n - 1, n + 1)
    })
  }
  mesh(material: THREE.Material, order: number, z = 0) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.pos.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3))
    g.setIndex(this.index)
    const m = new THREE.Mesh(g, material)
    m.position.z = z
    m.renderOrder = order
    scene.add(m)
    return m
  }
}

// Everything flat on the ground is painted in renderOrder without writing depth, so layers never flicker.
const paint = (color: number, raised: boolean) =>
  new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, transparent: true, depthWrite: raised })

/** The roads themselves, without vehicles, so that they can be hidden. */
export const roadParts: THREE.Object3D[] = []
const wet = (p: P3) => !!relief && relief.edge(p[0], p[1]) < 1.5
for (const raised of [false, true]) {
  const some = roads.filter((r) => r.raised === raised)
  const base = raised ? 0 : -10
  const street = new Ribbons(), main = new Ribbons(), edge = new Ribbons(), dash = new Ribbons()
  for (const { kind, lanes, oneway, path } of some) {
    const across = lanes * (oneway ? 1 : 2)
    const width = across * LANE[kind]
    if (kind === 2) { street.add(path, width); continue }
    main.add(path, width + 1)
    for (const s of [-1, 1]) edge.add(path, 0.18, (s * width) / 2)
    for (let i = 1; i < across; i++) dash.add(path, 0.16, -width / 2 + i * LANE[kind])
  }
  roadParts.push(street.mesh(paint(0x6d6c69, raised), base), main.mesh(paint(0x46484b, raised), base + 1, 0.02), edge.mesh(paint(0xe9e7df, raised), base + 2, 0.06))
  const dashes = paint(0xe9e7df, raised)
  dashes.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAlong;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlong = uv.x;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlong;').replace('void main() {', 'void main() {\nif (mod(vAlong, 8.0) > 3.0) discard;')
  }
  roadParts.push(dash.mesh(dashes, base + 2, 0.06))
  if (raised || relief) {
    // Side walls, so that bridges have thickness. A low ramp stands on solid ground, a street needs them only over water.
    const wall: number[] = []
    for (const { path, lanes, oneway, kind } of some) {
      const half = (lanes * (oneway ? 1 : 2) * LANE[kind] + 1) / 2
      for (let i = 1; i < path.length; i++) {
        const [a, b] = [path[i - 1], path[i]]
        if (!raised && !(wet(a) && wet(b))) continue
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
        for (const s of [-half, half]) {
          const [nx, ny] = [(-(b[1] - a[1]) / len) * s, ((b[0] - a[0]) / len) * s]
          const q = (p: P3, top: boolean) => [p[0] + nx, p[1] + ny, top ? p[2] + 0.8 : p[2] - height(p[0], p[1]) < 3 && !wet(p) ? height(p[0], p[1]) - 0.3 : p[2] - 1.2]
          wall.push(...q(a, false), ...q(b, false), ...q(b, true), ...q(a, false), ...q(b, true), ...q(a, true))
        }
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(wall, 3))
    g.computeVertexNormals()
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xb9b5ac, side: THREE.DoubleSide }))
    m.castShadow = true
    scene.add(m)
    roadParts.push(m)
  }
}

// Pillars under flyovers, about every 28 m, but never on a road below.
if (relief) {
  const below = new Set<string>(), key = (x: number, y: number) => `${Math.round(x / 7)},${Math.round(y / 7)}`, at: [number, number, number, number, number][] = []
  for (const { path } of roads) path.forEach((p, i) => {
    const a = path[i - 1] ?? p, n = Math.ceil(Math.hypot(p[0] - a[0], p[1] - a[1]) / 5) || 1
    for (let k = 0; k <= n; k++) { const x = a[0] + ((p[0] - a[0]) * k) / n, y = a[1] + ((p[1] - a[1]) * k) / n; if (a[2] + ((p[2] - a[2]) * k) / n - height(x, y) < 3) below.add(key(x, y)) }
  })
  for (const { path, lanes, oneway, kind, raised } of roads) if (raised) {
    let since = 14
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1])
      for (let d = 0; d < len; d += 4) {
        since += 4
        const x = a[0] + ((b[0] - a[0]) * d) / len, y = a[1] + ((b[1] - a[1]) * d) / len, z = a[2] + ((b[2] - a[2]) * d) / len, low = height(x, y) - 5
        if (since < 28 || z - low < 9.5 || below.has(key(x, y))) continue
        since = 0
        at.push([x, y, z - 1, Math.atan2(b[1] - a[1], b[0] - a[0]), Math.max(2, lanes * (oneway ? 1 : 2) * LANE[kind] * 0.45)])
      }
    }
  }
  const pillars = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 1, 1).translate(0, 0, -0.5), new THREE.MeshLambertMaterial({ color: 0xaaa69d }), at.length), m = new THREE.Matrix4()
  at.forEach(([x, y, top, turn, wide], i) => pillars.setMatrixAt(i, m.makeRotationZ(turn).scale(new THREE.Vector3(1, wide, top - height(x, y) + 5)).setPosition(x, y, top)))
  pillars.castShadow = true; pillars.frustumCulled = false
  scene.add(pillars); roadParts.push(pillars)
}

/** OSM only has the river's centre line, and near the towers it runs along the west bank. Both read off the satellite image. */
const RIVER_WIDTH = 27
const RIVER_SHIFT = -4
const water = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { ...waterUniforms, drift: { value: 0 } },
  vertexShader: 'varying vec2 vUv; varying vec3 vAt; void main() { vUv = uv; vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    varying vec2 vUv; varying vec3 vAt; uniform float drift;
    ${waterShader}
    void main() {
      float side = abs(vUv.y - 0.5) * 2.0;
      vec2 p = vec2(vUv.x - drift * (1.0 - 0.5 * side * side), vUv.y * ${RIVER_WIDTH}.0); // slower along the banks
      vec3 base = mix(vec3(0.075, 0.075, 0.04), vec3(0.14, 0.12, 0.07), noise(p * vec2(0.08, 0.3)));
      gl_FragColor = vec4(shade(base, p, vAt), 0.96 * (1.0 - smoothstep(0.86, 1.0, side)));
      #include <colorspace_fragment>
    }`,
})

/** Rounds the corners of the mapped line. */
const smooth = (line: XY[]): P3[] => {
  const curve = new THREE.CatmullRomCurve3(line.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'centripetal')
  return curve.getSpacedPoints(Math.ceil(curve.getLength() / 6)).map((p) => [p.x, p.y, 0] as const)
}
if (!game) { // the game draws its own rivers
  const flow = new Ribbons()
  for (const line of river) flow.add(smooth(line), RIVER_WIDTH, RIVER_SHIFT)
  flow.mesh(water, -20)
}

// Vehicles: x forward, y left, z up.
const PAINTS = [0xf2f2f0, 0xf2f2f0, 0x1c1d20, 0x1c1d20, 0x9a9da1, 0x6f7276, 0x8c1f1f, 0x1d5fa8].map((c) => new THREE.Color(c))
const parts = (n: number, size: P3, at: P3, material: THREE.Material) => {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(...size).translate(...at), material, n)
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  scene.add(mesh)
  return mesh
}
const plain = (color: number) => new THREE.MeshLambertMaterial({ color })
const car = [parts(FLEET, [4.3, 1.75, 0.8], [0, 0, 0.7], plain(0xffffff)), parts(FLEET, [2.5, 1.55, 0.65], [-0.25, 0, 1.4], plain(0x2b3238))]
const bike = [parts(FLEET, [1.9, 0.45, 0.7], [0, 0, 0.55], plain(0xffffff)), parts(FLEET, [0.55, 0.5, 0.85], [-0.15, 0, 1.25], plain(0x3a4a5c))]
export const traffic: THREE.Object3D[] = [...car, ...bike]
for (const [mesh] of [car, bike]) for (let i = 0; i < FLEET; i++) mesh.setColorAt(i, PAINTS[(i * 7) % PAINTS.length])

const matrix = new THREE.Matrix4()

/** `seen` says which vehicles are close enough to draw. */
export function moveStreets(dt: number, waterAt = depthAt, seen?: (x: number, y: number) => boolean) {
  // Kept as a running total, so changing the flow does not make the pattern jump.
  water.uniforms.drift.value += dt * (0.8 + Math.min(3, controls.debit / 90))
  stepTraffic(dt, waterAt)
  let cars = 0, bikes = 0
  for (const v of vehicles) {
    if (seen && !seen(v.x, v.y)) continue
    matrix.makeRotationZ(v.heading).setPosition(v.x, v.y, v.z)
    const i = v.bike ? bikes++ : cars++
    for (const mesh of v.bike ? bike : car) mesh.setMatrixAt(i, matrix)
  }
  for (const [set, n] of [[car, cars], [bike, bikes]] as const) for (const mesh of set) { mesh.count = n; mesh.instanceMatrix.needsUpdate = true }
}
