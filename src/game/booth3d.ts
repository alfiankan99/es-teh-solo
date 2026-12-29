import * as THREE from 'three'
import { box, person, put, rod, type Person } from '../storyboard/kit.ts'
import * as relief from './relief.ts'
import { RESTING, SPOTS, onStep, openHour, problem, queue, staffed, type Booth, type Game } from './shop.ts'
import { carry, cup, serve, setPrice, stand, type Cup, type Stand } from './stand.ts'

// The booths in the street, their sellers and their buyers. Models are y up and face +x, which is the road.
const CREAM = 0xfff3d6, WOOD = 0xa9713f
const BACK = [1.7, 2.4, 1.6] // m from the kerb to the middle of the counter, for each level

function sign(text: string, back: string, front: string, w: number, h: number) {
  const c = document.createElement('canvas'), p = c.getContext('2d')!
  c.width = 512; c.height = Math.round((512 * h) / w)
  p.fillStyle = back; p.fillRect(0, 0, c.width, c.height)
  p.fillStyle = front; p.textAlign = 'center'; p.textBaseline = 'middle'
  let size = c.height * 0.7
  const font = () => { p.font = `900 ${size}px "Arial Rounded MT Bold", system-ui, sans-serif` }
  for (font(); p.measureText(text).width > 470; font()) size *= 0.93
  p.fillText(text, c.width / 2, c.height * 0.54)
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map }))
  m.rotation.y = Math.PI / 2
  return m
}
const plate = (p: THREE.Object3D, text: string, w: number, h: number, x: number, y: number, z = 0, back = '#d9432f') => { box(p, 0.08, h + 0.1, w + 0.1, CREAM, x - 0.06, y - h / 2 - 0.05, z); return put(p, sign(text, back, '#fff3d6', w, h), x, y, z) }
function building() {
  const g = new THREE.Group()
  for (const [x, z] of [[-1.6, -1.6], [-1.6, 1.6], [0.4, -1.6], [0.4, 1.6]]) rod(g, 0.05, 2.6, WOOD, x, 0, z, 6)
  for (const y of [1, 2.4]) for (const z of [-1.6, 1.6]) box(g, 2.2, 0.08, 0.08, WOOD, -0.6, y, z)
  box(g, 1, 0.4, 0.8, 0xc9ae74, -0.6, 0, 0.5); plate(g, 'SEDANG DIBANGUN', 2.6, 0.45, 0.5, 1.6, 0, '#a5651a')
  const o = put(g, person('worker'), -0.6, 0, -0.6)
  return { g, o }
}
const rentSign = () => { const g = new THREE.Group(); for (const z of [-0.55, 0.55]) rod(g, 0.035, 1.5, WOOD, 0, 0, z, 6); plate(g, 'DISEWAKAN', 1.4, 0.45, 0.06, 1.35, 0, '#1d6b4a'); return g }

/** A person in the street. `sold`: when the cup came into the hand, in seconds of this page; `left`: when they gave up. */
interface Visitor { o: Person; cup: Cup; z: number; sold: number; left: number; seat: number; sat: number; n: number }
interface Place { root: THREE.Group; key: string; stand: Stand | null; price: number; worker: Person | null; people: Map<number, Visitor>; away: Visitor[]; cups: number; first: number; quick: number; from: number; shut: THREE.Object3D | null; front: THREE.Vector3 }
const places: Place[] = []
const lamp = new THREE.PointLight(0xffd9a0, 0, 26, 1.4) // one lamp that goes to the booth in view
export let near: number | null = null // the place closest to the middle of the view
const spare: Visitor[] = []
let count = 0
function visitor(): Visitor {
  const v = spare.pop() ?? (() => { const o = person('citizen'), c = cup(); o.add(c); o.traverse((m) => { m.castShadow = false }); return { o, cup: c } as Visitor })()
  v.cup.visible = false; v.cup.fill(1, true, true); v.o.position.set(0, 0, 0); v.o.rotation.y = Math.PI / 2
  return Object.assign(v, { z: 0, sold: 0, left: 0, seat: -1, sat: 0, n: count++ })
}

export function setUp(scene: THREE.Scene) {
  scene.add(lamp)
  for (const q of SPOTS) {
    const root = put(scene, new THREE.Group(), q.at[0], q.at[1], relief.height(q.at[0], q.at[1])), flat = put(root, new THREE.Group())
    root.rotation.z = Math.atan2(-q.out[1], -q.out[0]); flat.rotation.x = Math.PI / 2
    places.push({ root: flat, key: '', stand: null, price: 0, worker: null, people: new Map(), away: [], cups: 0, first: -1, quick: 0, from: 0, shut: null, front: new THREE.Vector3() })
  }
}
export const spotAt = (i: number) => new THREE.Vector3(SPOTS[i].at[0] + SPOTS[i].out[0] * 1.5, SPOTS[i].at[1] + SPOTS[i].out[1] * 1.5, relief.height(SPOTS[i].at[0], SPOTS[i].at[1]) + 3.4)

function clear(q: Place) {
  for (const v of [...q.people.values(), ...q.away]) { q.root.remove(v.o); spare.push(v) }
  q.people.clear(); q.away = []; q.first = -1; q.from = 0
}
function rebuild(q: Place, b: Booth | undefined, building_: boolean) {
  clear(q)
  q.root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose() }) // materials are shared by all booths
  q.root.clear(); Object.assign(q, { stand: null, worker: null, shut: null, price: 0 })
  if (!b) { put(q.root, rentSign(), -1, 0, 0); return }
  if (building_) { const m = building(); put(q.root, m.g, -2, 0, 0); q.worker = m.o; return }
  const s = q.stand = stand(b.level), at = s.counter.root
  put(q.root, s.root, -BACK[b.level], 0, 0)
  for (const o of [s.seller, s.cup, s.note]) o.traverse((m) => { m.castShadow = false }) // shadows are drawn once, so what moves casts none
  q.root.updateWorldMatrix(true, true)
  q.front = q.root.worldToLocal(at.localToWorld(new THREE.Vector3(0.75, 0, 0.2))); q.front.y = b.level === 1 ? 0.12 : 0
  q.shut = plate(q.root, 'TUTUP', 1, 0.4, q.front.x - 0.3, 1.45, q.front.z - 0.2, '#4b4b4b')
}
const GAP = 0.8, SHOWN = 9, QUICK = 1.1 // m between people · people drawn in a line · seconds for a cup when the clock is too fast to show them all
const turnTo = (o: Person, a: number, dt: number) => { const d = Math.atan2(Math.sin(a - o.rotation.y), Math.cos(a - o.rotation.y)); o.rotation.y += d * Math.min(1, dt * 10) }
const [A, B] = [new THREE.Vector3(), new THREE.Vector3()]
/** Put somebody `far` metres along a path. True at the end. */
function follow(o: Person, path: THREE.Vector3[], far: number, dt: number) {
  for (let i = 1; i < path.length; i++) { A.copy(path[i - 1]); B.copy(path[i]); const l = A.distanceTo(B); if (far < l) { o.position.lerpVectors(A, B, far / l); turnTo(o, Math.atan2(A.z - B.z, B.x - A.x), dt); return false } far -= l }
  o.position.copy(path[path.length - 1]); return true
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** What the clock says: game seconds now, also between two steps, and how many pass in a second of the player. */
export interface Clock { now: number; speed: number }
/** Everybody at one booth. Who stands where follows from the rules, so a cup changes hands when it is sold. */
function people(q: Place, b: Booth, t: number, dt: number, { now, speed }: Clock, open: boolean) {
  const s = q.stand!, f = q.front, fast = speed > 600, walk = speed > 1 ? 3 : 1.4
  let list: { id: number; far: number }[], p: number | null = null
  const more = b.cups - q.cups; q.cups = b.cups
  if (!fast) {
    if (q.quick) { clear(q); q.quick = 0 }
    list = b.line.map((v) => ({ id: v.id, far: Math.max(0, v.at - now) / speed * walk })).filter((v) => v.far < 14)
    if (b.cup) { const from = onStep(b.cup.from), to = onStep(b.cup.to); p = Math.min(1, Math.max(0, (now - from) / (to - from))) }
  } else {
    // shortcut: at 1 hour a second only one buyer in many is drawn; every sale still counts, only the picture is a sample
    if (!q.quick) { clear(q); q.quick = 1e6 }
    if (q.from && t - q.from >= QUICK) { q.quick++; q.from = 0 }
    if (!q.from && more > 0) q.from = t
    p = q.from ? (t - q.from) / QUICK : null
    list = open ? Array.from({ length: Math.min(6, Math.max(q.from ? 1 : 0, queue(b))) }, (_, n) => ({ id: q.quick + n, far: 0 })) : []
  }
  const ids = new Set(list.map((v) => v.id))
  for (const [id, v] of q.people) if (!ids.has(id)) { // got the cup, or gave up
    q.people.delete(id)
    if (id === q.first && (fast || more > 0)) {
      v.sold = t; v.cup.visible = true; carry(s, v.o, v.cup, 0)
      if (s.seats.length && v.n % 3) { const free = s.seats.map((_, k) => k).filter((k) => !q.away.some((x) => x.seat === k)); if (free.length) v.seat = free[(v.n * 7) % free.length] }
    } else v.left = t
    v.z = v.o.position.z; q.away.push(v)
  }
  q.first = p === null ? -1 : list[0]?.id ?? -1
  list.slice(0, SHOWN).forEach(({ id, far }, n) => {
    const goal = n * GAP
    let v = q.people.get(id)
    if (!v) { v = visitor(); v.z = goal + (far || (fast ? 4 : 0)); q.root.add(v.o); q.people.set(id, v) }
    const was = v.z
    v.z = far > 0 ? goal + far : Math.max(goal, v.z - walk * 1.3 * dt)
    if (!n && p !== null) v.z = Math.min(v.z, GAP * Math.max(0, 1 - p / 0.1)) // at the counter before the order is over
    const walks = was - v.z > 0.001, aside = Math.min(1, v.z / GAP) * 0.45
    v.o.position.set(f.x + aside + (n ? 0.1 * Math.sin(v.n * 3) : 0), v.z > 1.6 ? 0 : f.y, f.z + v.z)
    turnTo(v.o, v.z < 0.3 ? Math.PI : Math.PI / 2, dt); v.o.pose(walks ? 'walk' : 'stand', t + v.n)
  })
  const first = q.people.get(q.first)
  s.seller.visible = open
  serve(s, open && first ? p : null, t, first?.o)
  for (const v of [...q.away]) {
    let gone = false
    if (v.left) gone = follow(v.o, [V(f.x + 0.45, 0, v.z), V(f.x + 1.15, 0, v.z + 0.8), V(f.x + 1.15, 0, v.z + 13)], (t - v.left) * 1.7, dt), v.o.pose('walk', t + v.n)
    else {
      const age = t - v.sold, far = Math.max(0, age - 0.35) * 1.7
      if (v.seat < 0) { gone = follow(v.o, [f, V(f.x + 0.85, f.y, f.z + 0.1), V(f.x + 1, 0, f.z - 13)], far, dt); v.o.pose(far ? 'walk' : 'stand', t + v.n) }
      else {
        const at = s.seats[v.seat], x = at.x + s.root.position.x, side = at.z + (at.z < 2 ? -1.15 : 1.15), way = [f, V(f.x + 0.8, 0, f.z + 0.3), V(f.x + 0.8, 0, side), V(x, 0.14, side), V(x, 0.14, at.z)]
        if (!v.sat) { if (follow(v.o, way, far, dt)) v.sat = t; v.o.pose(far ? 'walk' : 'stand', t) }
        else if (t - v.sat < 18) { v.o.position.set(x, at.y, at.z); turnTo(v.o, at.turn, dt); v.o.pose('sit', t) }
        else { gone = follow(v.o, [...way.reverse().slice(0, 3), V(f.x + 1, 0, f.z + 15)], (t - v.sat - 18) * 1.7, dt); v.o.pose('walk', t) }
      }
      carry(s, v.o, v.cup, age); v.cup.fill(Math.max(0.12, 1 - age * 0.035), true, true)
    }
    if (gone) { q.root.remove(v.o); q.away.splice(q.away.indexOf(v), 1); spare.push(v) }
  }
}
/** Draw the booths around the view. */
export function update(g: Game, t: number, dt: number, close: boolean, seen: (x: number, y: number) => boolean, [x, y]: number[], night: number, time: Clock) {
  let best = 120, changed = false
  near = null
  SPOTS.forEach((spot, i) => {
    const q = places[i], b = g.booths.find((v) => v.spot === i), far = Math.hypot(spot.at[0] - x, spot.at[1] - y)
    q.root.visible = close && seen(spot.at[0], spot.at[1])
    if (!q.root.visible) { if (q.people.size || q.away.length) clear(q); q.cups = b?.cups ?? 0; return }
    if (far < best) { best = far; near = i }
    const work = !!b && b.until > g.t, key = b ? `${b.level}${work}` : 'none'
    if (key !== q.key) { q.key = key; rebuild(q, b, work); q.cups = b?.cups ?? 0; changed = true }
    q.worker?.pose('work', t)
    if (!b || work) return
    const idle = problem(g, b), open = openHour(g.t) && staffed(g, b) && !b.flooded && !b.closed && idle !== RESTING
    if (q.price !== b.price) setPrice(q.stand!, (q.price = b.price))
    q.shut!.visible = !openHour(g.t) || !!idle
    if (far < 120) people(q, b, t, dt, time, open); else { if (q.people.size || q.away.length) clear(q); q.cups = b.cups; q.stand!.seller.visible = open }
  })
  lamp.intensity = near === null || !g.booths.some((b) => b.spot === near) ? 0 : night * 60
  if (near !== null) { const p = spotAt(near); lamp.position.set(p.x - SPOTS[near].out[0] * 2, p.y - SPOTS[near].out[1] * 2, p.z - 0.4) }
  return changed
}
