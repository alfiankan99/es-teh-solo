import * as THREE from 'three'
import { controls } from '../flood.ts'
import { toLngLat, toLocal, type XY } from '../geo.ts'
import { channel, greenery, ground, keepTrees } from '../ground.ts'
import { addTowers, go, map, setWeather } from '../map.ts'
import { drawRain } from '../rain.ts'
import { ground as picture } from '../site.ts'
import * as relief from './relief.ts'
import { Ribbons, moveStreets, roadParts, traffic } from '../streets3d.ts'
import { lightScene } from '../sun.ts'
import { scene, shade, skyLight, sunLight } from '../towers3d.ts'
import { LANE, links, setDemand } from '../traffic.ts'
import { waterShader, waterUniforms } from '../water.ts'
import { person, put, type Person, type Tick } from '../storyboard/kit.ts'
import * as shops from './booth3d.ts'
import { loadHouses } from './houses.ts'
import land from './land.json' with { type: 'json' }
import { arrows, far, moveArrows, reservoirs, setRoutes, streams, terrain } from './layers.ts'
import * as M from './model.ts'
import type { Route } from './routes.ts'
import { SPOTS, type Game } from './shop.ts'
import { date } from './weather.ts'

// The real Cengkareng. Scene space is metres: x east, y north, z up, from the Puri Park View towers.
const cells = land.cells as Record<string, number[]>, rivers = land.rivers as unknown as Record<string, XY[][]>
const middle = (i: number): XY => [land.west + ((i % land.nx) + 0.5) * land.cell, land.south + (Math.floor(i / land.nx) + 0.5) * land.cell]

// ---------- where things stand ----------
/** The spot on a river nearest to a point: position, unit vector downstream. */
function nearest(lines: XY[][], [x, y]: XY) {
  let best = Infinity, at: XY = [0, 0], way: XY = [1, 0]
  for (const l of lines) for (let i = 1; i < l.length; i++) {
    const a = l[i - 1], dx = l[i][0] - a[0], dy = l[i][1] - a[1], len = Math.hypot(dx, dy) || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (len * len))), p: XY = [a[0] + dx * t, a[1] + dy * t], d = Math.hypot(p[0] - x, p[1] - y)
    if (d < best) { best = d; at = p; way = [dx / len, dy / len] }
  }
  return { at, way, far: best }
}
const centre: Record<string, XY> = {} // of the low streets of each district
for (const k in M.DISTRICTS) { const low = cells[k].slice(0, Math.ceil(cells[k].length / 5)).map(middle); centre[k] = [low.reduce((s, p) => s + p[0], 0) / low.length, low.reduce((s, p) => s + p[1], 0) / low.length] }
// ---------- rivers ----------
const clear = { value: 0 } // 1 without the base map: rivers are then drawn in one clear blue
const stream = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...waterUniforms, clear },
  vertexShader: 'varying vec2 vUv; varying vec3 vAt; void main() { vUv = uv; vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec2 vUv; varying vec3 vAt; uniform float clear; ${waterShader}
    void main() {
      vec2 p = vec2(vUv.x - time * 1.2, vUv.y * 24.0);
      vec3 base = mix(vec3(0.075, 0.075, 0.04), vec3(0.14, 0.12, 0.07), noise(p * vec2(0.08, 0.3)));
      gl_FragColor = vec4(mix(shade(base, p, vAt), vec3(0.03, 0.33, 0.62), clear * 0.85), 0.96 * (1.0 - smoothstep(0.88, 1.0, abs(vUv.y - 0.5) * 2.0)));
      #include <colorspace_fragment>
    }`,
})
/** One water surface a river, so that each rises and falls on its own. */
const surface: Record<string, THREE.Mesh> = {}, river = put(scene, new THREE.Group())
for (const k in rivers) {
  const water = new Ribbons()
  for (const line of rivers[k]) water.add(relief.drape(line), M.RIVERS[k]?.width ?? 24)
  river.add((surface[k] = water.mesh(stream, -20)))
}
{ const water = new Ribbons(); for (const c of streams) water.add(relief.drape(c.path, -1), c.width); river.add(water.mesh(stream, -20)) }

// ---------- flood ----------
const N = land.nx * land.ny, depths = new Float32Array(N).fill(-0.1), half = new Uint16Array(N).fill(THREE.DataUtils.toHalfFloat(-0.1))
const field = new THREE.DataTexture(half, land.nx, land.ny, THREE.RedFormat, THREE.HalfFloatType)
field.minFilter = field.magFilter = THREE.LinearFilter
const sheet = new THREE.Mesh(new THREE.PlaneGeometry((land.nx - 1) * land.cell, (land.ny - 1) * land.cell, land.nx - 1, land.ny - 1), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...waterUniforms, field: { value: field }, far },
  vertexShader: `uniform sampler2D field; varying vec2 vUv; varying vec3 vAt;
    void main() {
      vUv = uv; vAt = (modelMatrix * vec4(position.xy, 0.0, 1.0)).xyz; vAt.z = position.z + max(0.0, texture2D(field, uv).r) + 0.25;
      gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
    }`,
  fragmentShader: `uniform sampler2D field; uniform float far; varying vec2 vUv; varying vec3 vAt; ${waterShader}
    void main() {
      float d = texture2D(field, vUv).r; vec2 p = vAt.xy;
      float cover = smoothstep(0.0, 0.05, d + (noise(p * 0.06) - 0.5) * 0.07 + (noise(p * 0.4) - 0.5) * 0.03); // ragged shoreline
      if (cover < 0.01) discard;
      vec3 real = shade(mix(vec3(0.21, 0.165, 0.10), vec3(0.115, 0.09, 0.055), smoothstep(0.05, 0.6, d)), p - vec2(0.3, 0.2) * time, vAt);
      real = mix(real, vec3(0.015, 0.13, 0.3), far); // from far away: one clear colour, drawn over the roofs
      gl_FragColor = vec4(real, cover * mix(0.6, 0.95, smoothstep(0.02, 0.3, d)));
      #include <colorspace_fragment>
    }`,
}))
{ // Vertices sit on cell centres, so they must read the texture there too.
  const uv = sheet.geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (land.nx - 1) + 0.5) / land.nx, (uv.getY(i) * (land.ny - 1) + 0.5) / land.ny)
}
sheet.position.set(land.west + (land.nx * land.cell) / 2, land.south + (land.ny * land.cell) / 2, 0)
relief.lay(sheet.geometry, sheet.position.x, sheet.position.y, 0)
sheet.frustumCulled = false; sheet.renderOrder = 5
scene.add(sheet)

/** Spread each district's water over its low ground, lowest cell first. This is the same slope the water engine uses. */
export function flood(s: M.State) {
  for (const k in cells) {
    const d = M.depth(s, k), list = cells[k], rise = M.DISTRICTS[k].relief / list.length
    list.forEach((c, i) => { depths[c] = d < 0.02 ? -0.1 : Math.max(-0.1, d - i * rise); half[c] = THREE.DataUtils.toHalfFloat(depths[c]) })
  }
  field.needsUpdate = true
}
const waterAt = (x: number, y: number) => {
  const i = Math.floor((x - land.west) / land.cell), j = Math.floor((y - land.south) / land.cell)
  return i < 0 || j < 0 || i >= land.nx || j >= land.ny ? 0 : Math.max(0, depths[j * land.nx + i])
}

// ---------- people ----------
/** Stand a y-up model on the map, facing `heading` (radians from east). */
function stand<T extends THREE.Object3D>(parent: THREE.Object3D, model: T, [x, y]: XY, heading: number, z = 0): T {
  const g = put(parent, new THREE.Group(), x, y, z + relief.height(x, y))
  g.rotation.z = heading; model.rotation.x = Math.PI / 2
  g.add(model)
  return model
}
// People on the pavements around the place the player visits. Half carry umbrellas and come out when it rains.
const crowd = put(scene, new THREE.Group()), pavements = links.filter((l) => l.kind > 0 && l.length > 40 && l.path.every((p) => p[2] - relief.height(p[0], p[1]) < 0.3))
let streets = pavements.slice(0, 1)
const around = (i: number) => { streets = pavements.filter((l) => l.path.some((p) => Math.hypot(p[0] - SPOTS[i].at[0], p[1] - SPOTS[i].at[1]) < 150)); if (!streets.length) streets = pavements.slice(0, 1) }
const walkers: { o: Person; wet: boolean; tick: Tick }[] = Array.from({ length: 48 }, (_, i) => {
  const wet = i % 2 === 1, o = stand(crowd, person('citizen', wet), [0, 0], 0), g = o.parent!, pace = 1 + (i % 5) * 0.12
  return { o, wet, tick: (t) => {
    const l = streets[(i * 7) % streets.length], side = l.lanes * LANE[l.kind] * (l.oneway ? 0.5 : 1) + 1.4, s = (i * 37 + t * pace) % l.length
    let n = 1
    while (n < l.path.length - 1 && l.at[n] < s) n++
    const a = l.path[n - 1], b = l.path[n], len = l.at[n] - l.at[n - 1] || 1, k = (s - l.at[n - 1]) / len, dx = (b[0] - a[0]) / len, dy = (b[1] - a[1]) / len
    g.position.set(a[0] + (b[0] - a[0]) * k - dy * side, a[1] + (b[1] - a[1]) * k + dx * side, a[2] + (b[2] - a[2]) * k)
    g.rotation.z = Math.atan2(dy, dx)
    o.pose('walk', t * pace + i)
    g.visible = waterAt(g.position.x, g.position.y) < 0.3
  } }
})
crowd.traverse((o) => { o.castShadow = false }) // shadows are only redrawn when the sun moves

// ---------- layers the player can hide ----------
export type Layer = 'buildings' | 'roads' | 'terrain' | 'rivers' | 'reservoirs' | 'flow' | 'flood' | 'ground'
/** Ground height and arrows start hidden, to keep the first screen calm. */
export const shown: Record<Layer, boolean> = { buildings: true, roads: true, terrain: false, rivers: true, reservoirs: true, flow: false, flood: true, ground: true }
const houses = put(scene, new THREE.Group())
let follow: Awaited<ReturnType<typeof loadHouses>>['follow'] | null = null
const PARTS: Record<Layer, THREE.Object3D[]> = { buildings: [houses], roads: roadParts, terrain: [terrain], rivers: [river], reservoirs: [reservoirs], flow: [arrows], flood: [sheet], ground: [ground, ...(channel ? [channel] : [])] }
export function show(layer: Layer, on: boolean) {
  shown[layer] = on
  for (const o of PARTS[layer]) o.visible = on
  const plain = (id: string, yes: boolean) => map.setLayoutProperty(id, 'visibility', yes ? 'visible' : 'none') // the flat map outside Cengkareng
  if (layer === 'roads') plain('roads', on)
  if (layer === 'rivers') plain('water', on)
  if (layer === 'ground') {
    clear.value = on ? 0 : 1
    for (const id of ['built-up', 'green', 'park']) plain(id, on)
    map.setPaintProperty('grass', 'background-color', on ? '#66743a' : '#1b2a30')
    map.setPaintProperty('water', 'fill-color', on ? '#5a5c48' : '#2b8fc4')
    map.setFilter('water', on ? null : ['!=', ['get', 'class'], 'lake']) // lakes belong to the reservoir layer
  }
  sunLight.shadow.needsUpdate = true
}
/** Arrows: rivers downstream, each place to the river its water goes to, and back again where that river overflows. */
export function guide(s: M.State) {
  const routes: Route[] = Object.values(rivers).flat().map((path) => ({ kind: 'river', path }))
  for (const k in M.DISTRICTS) routes.push({ kind: 'drain', path: [centre[k], nearest(rivers[M.DISTRICTS[k].to[0]], centre[k]).at] })
  for (const r in M.RIVERS) if (s.level[r] > M.RIVERS[r].bank) for (const k of M.RIVERS[r].sides) {
    const a = nearest(rivers[r], centre[k]).at, c = centre[k], len = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, x = (-(c[1] - a[1]) / len) * 90, y = ((c[0] - a[0]) / len) * 90 // beside the drain arrows, not on them
    routes.push({ kind: 'spill', path: [[a[0] + x, a[1] + y], [c[0] + x, c[1] + y]] })
  }
  setRoutes(routes)
}

const named: Record<string, XY[][]> = { ...rivers }
for (const c of streams) if (c.name) (named[c.name] ??= []).push(c.path as XY[])
/** The river under a point on the map, or null. A thin river far away can still be hit: it counts as at least 9 pixels to each side. */
export function riverAt(p: XY): string | null {
  if (!shown.rivers) return null
  let best: string | null = null, close = Infinity
  for (const k in named) {
    const d = nearest(named[k], p).far
    if (d < close && d < Math.max((M.RIVERS[k]?.width ?? 24) / 2 + 2, 9 * perPixel())) { best = k; close = d }
  }
  return best
}

// ---------- every frame ----------
let cloud = -1
const perPixel = () => (78271.5 * Math.cos((map.getCenter().lat * Math.PI) / 180)) / 2 ** map.getZoom()
let night = 0, shone = -1
/** Light, sky and rain for the moment in the game. Nights are dim, never black, so the player can always see. */
export function weather(s: M.State, rain: number) {
  const minutes = (s.t / 60) % 1440, next = Math.min(1, rain / 14)
  controls.rain = rain
  if (Math.abs(next - cloud) < 0.02 && Math.abs(minutes - shone) < 4) return
  cloud = next; shone = minutes
  const { azimuth, altitude } = lightScene(date(Math.floor(s.t / 86400)).toISOString().slice(0, 10), minutes, cloud)
  night = THREE.MathUtils.clamp(-altitude / 8 + 0.35, 0, 1)
  skyLight.intensity *= 1 - 0.25 * night; skyLight.color.set(0xdfeaf5).lerp(new THREE.Color(0x8fa8e0), night)
  setWeather(cloud, night)
  if (map.getZoom() <= NEAR) sunLight.shadow.needsUpdate = false // nothing stands up, so nothing casts a shadow
  map.setLight({ anchor: 'map', position: [1.5, azimuth, 90 - Math.max(altitude, 5)], intensity: 0.35 * (1 - 0.6 * cloud) })
  setDemand(minutes < 300 || minutes > 1320 ? 0 : minutes)
}
const NEAR = 15.5 // zoom from which things stand up in 3D
const REACH = 1000 // m around the middle of the view that is drawn in 3D
export const calm = () => map.getZoom() <= NEAR && !shown.flow
let treesAt: XY | null = null, lit: XY | null = null
const SHADE = 880
shade.geometry = new THREE.PlaneGeometry(SHADE, SHADE, SHADE / relief.C, SHADE / relief.C)
shade.frustumCulled = false
/** Shadows are drawn only around one spot, so that spot follows the view. */
function shine([x, y]: XY) {
  sunLight.target.position.set(x, y, relief.height(x, y)); sunLight.target.updateMatrixWorld()
  shade.position.set(Math.round(x / relief.C) * relief.C, Math.round(y / relief.C) * relief.C, 0)
  relief.lay(shade.geometry, shade.position.x, shade.position.y, 0.2)
}
/** Trees between the camera and a place to sell would hide it. */
const inFront = ({ at, out }: { at: number[]; out: number[] }, a: number, b: number) => { const x = a - at[0], y = b - at[1], deep = x * out[0] + y * out[1]; return deep > -26 && deep < 13 && Math.abs(x * out[1] - y * out[0]) < 17 }
/** Things in 3D exist only around the place the player looks at, and not at all from far away. */
function detail(near: boolean) {
  const [x, y] = toLocal(map.getCenter().toArray()), turn = (map.getBearing() * Math.PI) / 180, at: XY = [x + Math.sin(turn) * 350, y + Math.cos(turn) * 350] // a tilted view shows more ahead than behind
  if (follow?.(near && shown.buildings ? at : null, REACH)) sunLight.shadow.needsUpdate = true
  for (const o of greenery) o.visible = near && shown.buildings
  for (const o of traffic) o.visible = near && shown.roads
  if (near && (!lit || Math.hypot(x - lit[0], y - lit[1]) > 90)) { lit = [x, y]; shine(lit) }
  if (near && (!treesAt || Math.hypot(at[0] - treesAt[0], at[1] - treesAt[1]) > 150)) { treesAt = at; keepTrees((a, b) => Math.hypot(a - at[0], b - at[1]) < REACH + 200 && !SPOTS.some((q) => inFront(q, a, b))) }
  return (a: number, b: number) => Math.hypot(a - at[0], b - at[1]) < REACH + 200
}
shops.setUp(scene)
export { spotAt } from './booth3d.ts'
export function move(t: number, dt: number, s: M.State, g: Game, clock: shops.Clock) {
  waterUniforms.time.value += dt
  for (const k in M.RIVERS) surface[k].position.z = Math.min(0.3, s.level[k] - M.RIVERS[k].bank) // the banks are height 0
  surface['Kali Angke Hilir'].position.z = surface['Kali Mookervart'].position.z
  frontiers.visible = map.getZoom() <= NEAR
  waterUniforms.light.value = 0.45 + 0.55 * Math.min(1, sunLight.intensity / 3 + waterUniforms.cloud.value * 0.6)
  waterUniforms.rain.value = Math.min(1, controls.rain / 25)
  const near = map.getZoom() > NEAR, seen = detail(near)
  far.value = THREE.MathUtils.smoothstep(16 - map.getZoom(), 0, 1)
  for (const o of [sheet, terrain, ...reservoirs.children as THREE.Mesh[]]) (o.material as THREE.Material).depthTest = near
  moveArrows(dt, perPixel(), toLocal(map.getCenter().toArray()))
  crowd.visible = near && shown.roads
  if (near) {
    for (const w of walkers) { w.tick(t, dt); if (w.wet !== controls.rain > 1) w.o.parent!.visible = false }
  }
  if (shops.update(g, t, dt, near, seen, toLocal(map.getCenter().toArray()), night, clock)) sunLight.shadow.needsUpdate = true
  if (near && shown.roads) moveStreets(dt, waterAt, seen)
  drawRain(dt)
}

// Border of Cengkareng and of the three places, for the view from far away.
const frontiers = put(scene, new THREE.Group())
for (const [rings, color, wide] of [[Object.values(land.districts), 0xffffff, 7], [[land.outline], 0xffcb3d, 16]] as [[number, number][][], number, number][]) {
  const line = new Ribbons()
  for (const r of rings) line.add(relief.drape([...r, r[0]].map(toLocal), 1), wide)
  frontiers.add(line.mesh(new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, depthWrite: false }), 4))
}

const VIEW = { center: toLngLat([-900, 3650]), zoom: 14.02, pitch: 58, bearing: 0 }
export const overview = () => go(VIEW)
export const isNear = () => map.getZoom() > NEAR
/** Fly down to a place and look at it from across the road. */
export function visit(i: number) {
  const { at, out } = SPOTS[i], p: XY = [at[0] + out[0] * 1.2, at[1] + out[1] * 1.2]
  around(i)
  go({ center: toLngLat(p), zoom: 22, elevation: relief.height(...p) + 1.2, pitch: 74, bearing: (Math.atan2(out[0], out[1]) * 180) / Math.PI + 28 })
}

export function open(beforeFrame: () => void, onFrame: Parameters<typeof addTowers>[1]) {
  map.setMinZoom(12.5)
  map.setLayoutProperty('buildings', 'visibility', 'none') // Cengkareng has its own houses; its neighbours stay flat
  addTowers(beforeFrame, onFrame)
  loadHouses(picture.cover, picture.middle, relief).then((h) => { houses.add(h.all); follow = h.follow }, console.error)
  map.jumpTo(VIEW)
}
