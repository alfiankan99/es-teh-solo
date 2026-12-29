import * as THREE from 'three'
import { FLOORS, FOOTPRINT, NEIGHBOURS, WINGS, type LngLat, type Wing } from './data/towers.ts'
import { heightOf, toLocal, unitsOn, type Unit } from './geo.ts'

// Scene space is metres: x east, y north, z up.
const CREAM = 0xd9cfbd, TAUPE = 0x8d8172, CROWN = 0x5b4a3e, GLASS = 0x8fa9b8, WHITE = 0xf4f2ec, RAIL = 0x24262a, SLAB = 0xc8c2b6

const lambert = (color: number) => new THREE.MeshLambertMaterial({ color })

function block(ring: LngLat[], height: number, color: number) {
  const shape = new THREE.Shape(ring.map((p) => new THREE.Vector2(...toLocal(p))))
  const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false }), lambert(color))
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

/** Local frame of a unit's wall: x along it, y out of it, z up from the unit's floor. */
const frame = (u: Unit) =>
  new THREE.Matrix4()
    .makeBasis(new THREE.Vector3(...u.along, 0), new THREE.Vector3(...u.out, 0), new THREE.Vector3(0, 0, 1))
    .setPosition(u.at[0], u.at[1], u.z)

export const scene = new THREE.Scene()
export const sunLight = new THREE.DirectionalLight(0xffffff, 3)
export const skyLight = new THREE.HemisphereLight(0xdfeaf5, 0xa09684, 1.6)
skyLight.position.set(0, 0, 1)
sunLight.castShadow = true
sunLight.shadow.autoUpdate = false // only the sun moves shadows; vehicles cast none
sunLight.shadow.mapSize.set(4096, 4096)
sunLight.shadow.normalBias = 0.4
Object.assign(sunLight.shadow.camera, { left: -260, right: 260, top: 260, bottom: -260, near: 10, far: 1600 })
scene.add(sunLight, sunLight.target, skyLight)

const height = heightOf(FLOORS)
const tower = block(FOOTPRINT, height, CREAM)
const neighbours = NEIGHBOURS.map((n) => block(n.ring, heightOf(n.levels), 0xc4bfb6))
/** Everything that can stand between a unit and the sun. */
export const blockers: THREE.Mesh[] = [tower, ...neighbours]
scene.add(...blockers)

const units = (Object.keys(WINGS) as Wing[]).flatMap((w) =>
  Array.from({ length: FLOORS - 1 }, (_, i) => unitsOn(w, i + 2)).flat())

/** The same box on every unit: position and size are in the unit's own wall frame. */
function onEveryUnit(color: number, place: (u: Unit) => { at: [number, number, number]; size: [number, number, number] }) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), lambert(color), units.length)
  units.forEach((u, i) => {
    const { at, size } = place(u)
    mesh.setMatrixAt(i, frame(u).multiply(new THREE.Matrix4().makeTranslation(...at)).scale(new THREE.Vector3(...size)))
  })
  mesh.castShadow = mesh.receiveShadow = true
  scene.add(mesh)
}

// Balconies pair up between neighbours, as in the photos: odd units mirror even ones.
const side = (u: Unit) => (u.no % 2 ? 1 : -1)
const balconyX = (u: Unit) => side(u) * (u.width / 2 - 1.25)
const windowX = (u: Unit) => side(u) * -(u.width / 2 - 1.6)

onEveryUnit(WHITE, (u) => ({ at: [windowX(u), 0.03, 1.6], size: [1.5, 0.1, 1.4] }))
onEveryUnit(GLASS, (u) => ({ at: [windowX(u) - 0.35, 0.06, 1.6], size: [0.6, 0.1, 1.2] }))
onEveryUnit(GLASS, (u) => ({ at: [windowX(u) + 0.35, 0.06, 1.6], size: [0.6, 0.1, 1.2] }))
onEveryUnit(GLASS, (u) => ({ at: [balconyX(u), 0.05, 1.15], size: [1.5, 0.1, 2.1] }))
onEveryUnit(SLAB, (u) => ({ at: [balconyX(u), 0.5, 0], size: [2.1, 1, 0.16] }))
onEveryUnit(RAIL, (u) => ({ at: [balconyX(u), 0.97, 1.05], size: [2.1, 0.06, 0.08] }))
for (let i = 0; i < 9; i++) onEveryUnit(RAIL, (u) => ({ at: [balconyX(u) - 1.02 + i * 0.255, 0.97, 0.55], size: [0.04, 0.04, 1] }))
for (const s of [-1, 1]) onEveryUnit(RAIL, (u) => ({ at: [balconyX(u) + s * 1.02, 0.5, 1.05], size: [0.05, 0.95, 0.08] }))

const box = (at: [number, number, number], size: [number, number, number], angle: number, color: number) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), lambert(color))
  mesh.position.set(...at)
  mesh.rotation.z = angle
  mesh.castShadow = mesh.receiveShadow = true
  scene.add(mesh)
}

const ring = FOOTPRINT.map(toLocal)
ring.forEach((a, i) => {
  const b = ring[(i + 1) % ring.length]
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const len = Math.hypot(dx, dy)
  const mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const angle = Math.atan2(dy, dx)
  // Brown parapet round the roof, pale canopy over the lobby.
  box([...mid, height + 0.4], [len + 0.4, 0.4, 2], angle, CROWN)
  box([...mid, 3.7], [len + 1.6, 1.8, 0.3], angle, SLAB)
  // The windowless short ends of the wings are the darker taupe.
  if (i === 4 || i === 9) box([...mid, height / 2], [len, 0.3, height - 0.6], angle, TAUPE)
})
// Rooftop lift and tank rooms, one per wing.
for (const w of Object.keys(WINGS) as Wing[]) {
  const [p, q] = [WINGS[w][0], WINGS[w][1]].map((f) => {
    const [a, b] = [ring[f.edge], ring[(f.edge + 1) % ring.length]]
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  })
  const { along } = unitsOn(w, 2)[0]
  box([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, height + 2], [9, 6, 4], Math.atan2(along[1], along[0]), TAUPE)
}

/** Shows the shadows. It moves with the sun's target. */
export const shade = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.ShadowMaterial({ opacity: 0.45, depthWrite: false }))
shade.position.z = 0.1
shade.receiveShadow = true
scene.add(shade)

const marker = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ color: 0xe4572e, transparent: true, opacity: 0.7 }))
marker.matrixAutoUpdate = false
marker.visible = false
scene.add(marker)

export function highlight(u: Unit | null) {
  marker.visible = !!u
  if (u) marker.matrix.copy(frame(u).multiply(new THREE.Matrix4().makeTranslation(0, 0.6, 1.5)).scale(new THREE.Vector3(u.width, 1.4, 3)))
}

scene.updateMatrixWorld(true)
