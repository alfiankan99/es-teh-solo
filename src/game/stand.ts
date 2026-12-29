import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { person, type Person } from '../storyboard/kit.ts'

// The three booths in detail, and the work of making one cup. Models are y up, in metres, and face +x, the road.
const GREEN = '#17563d', CREAM = '#fff3d6', RED = '#d63a26', GOLD = '#ffc933'

// ---------- printed and natural surfaces ----------
const prints = new Map<string, THREE.CanvasTexture>()
function print(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, repeat?: [number, number]) {
  let t = prints.get(key)
  if (!t) {
    const c = document.createElement('canvas'); c.width = w; c.height = h
    draw(c.getContext('2d')!, w, h)
    t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat) }
    prints.set(key, t)
  }
  return t
}
let seed = 5
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const wood = (base: string, rows: number, repeat: [number, number] = [1, 1]) => print(`wood${base}${rows}${repeat}`, 512, 512, (c, w, h) => {
  c.fillStyle = base; c.fillRect(0, 0, w, h)
  for (let r = 0; r < rows; r++) {
    const y = (r * h) / rows, d = h / rows
    c.fillStyle = `rgba(${rnd() < 0.5 ? '40,20,5' : '255,220,170'},${0.05 + rnd() * 0.12})`; c.fillRect(0, y, w, d)
    for (let i = 0; i < 26; i++) { c.strokeStyle = `rgba(60,30,10,${0.06 + rnd() * 0.12})`; c.lineWidth = 0.6 + rnd() * 1.4; const yy = y + rnd() * d; c.beginPath(); c.moveTo(0, yy); c.bezierCurveTo(w * 0.3, yy + rnd() * 8 - 4, w * 0.6, yy + rnd() * 8 - 4, w, yy); c.stroke() }
    c.fillStyle = 'rgba(25,12,4,.65)'; c.fillRect(0, y, w, 3); c.fillStyle = 'rgba(255,235,200,.18)'; c.fillRect(0, y + 3, w, 2)
  }
}, repeat)
const brushed = () => print('steel', 256, 64, (c, w, h) => { // light bands stand in for reflections
  const g = c.createLinearGradient(0, 0, w, 0)
  for (const [at, v] of [[0, 150], [0.12, 235], [0.2, 190], [0.38, 120], [0.5, 175], [0.62, 250], [0.7, 200], [0.86, 125], [1, 150]]) g.addColorStop(at, `rgb(${v},${v + 4},${v + 8})`)
  c.fillStyle = g; c.fillRect(0, 0, w, h)
  for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(255,255,255,${rnd() * 0.12})`; c.fillRect(0, rnd() * h, w, 1) }
})
const text = (c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, fill: string, wide = 1e9, edge = '', width = 0, weight = 900) => {
  c.textAlign = 'center'; c.textBaseline = 'middle'
  do { c.font = `${weight} ${size}px "Arial Rounded MT Bold", "Arial Black", system-ui, sans-serif`; size *= 0.96 } while (c.measureText(s).width > wide)
  if (edge) { c.lineJoin = 'round'; c.lineWidth = width; c.strokeStyle = edge; c.strokeText(s, x, y) }
  c.fillStyle = fill; c.fillText(s, x, y)
}
/** A tall cup of iced tea, as printed on the banners. */
function drawCup(c: CanvasRenderingContext2D, x: number, y: number, h: number) {
  const top = h * 0.27, low = h * 0.19, shape = () => { c.beginPath(); c.moveTo(x - top, y); c.lineTo(x + top, y); c.lineTo(x + low, y + h); c.lineTo(x - low, y + h); c.closePath() }
  c.save(); c.translate(x, y); c.rotate(0.12); c.fillStyle = RED; c.fillRect(-h * 0.01, -h * 0.33, h * 0.055, h * 0.4); c.restore()
  shape(); const g = c.createLinearGradient(x - top, 0, x + top, 0); g.addColorStop(0, '#6e2b06'); g.addColorStop(0.3, '#c9660f'); g.addColorStop(0.7, '#a84a0a'); g.addColorStop(1, '#5a2205'); c.fillStyle = g; c.fill()
  c.save(); shape(); c.clip()
  for (const [a, b, r] of [[-0.1, 0.1, 0.3], [0.09, 0.14, -0.4], [-0.02, 0.27, 0.8], [0.12, 0.33, 0.2], [-0.13, 0.38, -0.2]]) { c.save(); c.translate(x + a * h, y + b * h); c.rotate(r); c.fillStyle = 'rgba(255,240,215,.5)'; c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = h * 0.008; c.fillRect(-h * 0.05, -h * 0.05, h * 0.1, h * 0.1); c.strokeRect(-h * 0.05, -h * 0.05, h * 0.1, h * 0.1); c.restore() }
  c.fillStyle = 'rgba(255,255,255,.28)'; c.fillRect(x - top * 0.75, y, h * 0.05, h); c.restore()
  c.fillStyle = CREAM; c.beginPath(); c.ellipse(x, y, top * 1.06, h * 0.035, 0, 0, 7); c.fill()
}
function leaf(c: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number, fill: string) { c.save(); c.translate(x, y); c.rotate(turn); c.fillStyle = fill; c.beginPath(); c.moveTo(0, -r); c.quadraticCurveTo(r * 0.8, 0, 0, r); c.quadraticCurveTo(-r * 0.8, 0, 0, -r); c.fill(); c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = r * 0.06; c.beginPath(); c.moveTo(0, -r * 0.8); c.lineTo(0, r * 0.8); c.stroke(); c.restore() }
const banner = (w: number, h: number) => print(`banner${w}x${h}`, w, h, (c) => {
  const g = c.createRadialGradient(w * 0.42, h * 0.5, 10, w * 0.42, h * 0.5, w * 0.7); g.addColorStop(0, '#2c8a5e'); g.addColorStop(1, '#0d3a29'); c.fillStyle = g; c.fillRect(0, 0, w, h)
  c.save(); c.translate(w * 0.42, h * 0.5); for (let i = 0; i < 18; i++) { c.rotate(Math.PI / 9); c.fillStyle = 'rgba(255,255,255,.045)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(w, -w * 0.09); c.lineTo(w, w * 0.09); c.fill() } c.restore()
  for (const [x, y, r, t] of [[0.05, 0.2, 0.13, 0.8], [0.1, 0.85, 0.12, -0.9], [0.7, 0.12, 0.1, 1.2], [0.72, 0.9, 0.11, 2]]) leaf(c, x * w, y * h, r * h, t, '#5fb35a')
  text(c, 'ES TEH', w * 0.4, h * 0.27, h * 0.33, CREAM, w * 0.56, '#0a2a1e', h * 0.07); text(c, 'SOLO', w * 0.4, h * 0.6, h * 0.42, GOLD, w * 0.56, '#7c1a0c', h * 0.08)
  text(c, 'Wangi melati, segar, porsi jumbo', w * 0.4, h * 0.89, h * 0.09, CREAM, w * 0.6, '', 0, 700)
  drawCup(c, w * 0.85, h * 0.27, h * 0.66)
})
const signText = (w: number, h: number) => print(`sign${w}x${h}`, w, h, (c) => {
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#e8472f'); g.addColorStop(1, '#b32a18'); c.fillStyle = g; c.fillRect(0, 0, w, h)
  c.strokeStyle = GOLD; c.lineWidth = h * 0.05; c.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14)
  text(c, 'ES TEH SOLO', w * 0.54, h * 0.54, h * 0.62, CREAM, w * 0.72, '#6b1508', h * 0.1); drawCup(c, h * 0.62, h * 0.3, h * 0.52)
})
const menu = (price: number) => print(`menu${price}`, 384, 512, (c, w, h) => {
  c.fillStyle = '#20302a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(255,255,255,${rnd() * 0.03})`; c.fillRect(rnd() * w, rnd() * h, 40, 2) }
  text(c, 'MENU', w / 2, 52, 56, GOLD); drawCup(c, w / 2, 118, 175); text(c, 'Es Teh Jumbo', w / 2, 335, 42, CREAM, w * 0.9); text(c, `Rp${price.toLocaleString('id-ID')}`, w / 2, 400, 68, '#fff', w * 0.9); text(c, 'Buka 07.00 sampai 21.00', w / 2, 468, 26, '#bcd6c8', w * 0.9, '', 0, 700)
})
const stripes = (a: string, b: string, n: number) => print(`stripe${a}${b}${n}`, 1024, 256, (c, w, h) => { // the lower part is the scalloped edge
  for (let i = 0; i < n; i++) { const x = (i * w) / n, d = w / n; c.fillStyle = i % 2 ? b : a; c.fillRect(x, 0, d + 1, h * 0.72); c.beginPath(); c.arc(x + d / 2, h * 0.72, d / 2, 0, Math.PI); c.fill(); c.fillStyle = 'rgba(0,0,0,.08)'; c.fillRect(x, 0, d * 0.1, h * 0.8) }
  const g = c.createLinearGradient(0, h * 0.5, 0, h * 0.6); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(0,0,0,.25)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.globalCompositeOperation = 'source-atop'; c.fillStyle = g; c.fillRect(0, 0, w, h)
})
const wave = (color: string, repeat: [number, number]) => print(`wave${color}${repeat}`, 64, 8, (c, w, h) => { c.fillStyle = color; c.fillRect(0, 0, w, h); const g = c.createLinearGradient(0, 0, w, 0); for (const [at, v] of [[0, 'rgba(0,0,0,.35)'], [0.2, 'rgba(255,255,255,.18)'], [0.45, 'rgba(255,255,255,.1)'], [0.65, 'rgba(0,0,0,.35)'], [1, 'rgba(0,0,0,.35)']] as const) g.addColorStop(at, v); c.fillStyle = g; c.fillRect(0, 0, w, h) }, repeat)
const tiles = (a: string, b: string, repeat: [number, number]) => print(`tile${a}${repeat}`, 256, 256, (c) => { for (let i = 0; i < 4; i++) { c.fillStyle = (i + (i >> 1)) % 2 ? a : b; c.fillRect((i % 2) * 128, (i >> 1) * 128, 128, 128); c.strokeStyle = 'rgba(70,60,50,.55)'; c.lineWidth = 4; c.strokeRect((i % 2) * 128, (i >> 1) * 128, 128, 128) } for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(60,40,20,${rnd() * 0.07})`; c.fillRect(rnd() * 256, rnd() * 256, 8, 5) } }, repeat)
const roofTiles = (repeat: [number, number]) => print(`roof${repeat}`, 256, 256, (c, w, h) => { c.fillStyle = '#7a3019'; c.fillRect(0, 0, w, h); for (let r = 0; r < 4; r++) for (let i = -1; i < 5; i++) { const x = i * 64 + (r % 2) * 32, y = r * 64, v = rnd() * 26; const g = c.createLinearGradient(x, 0, x + 60, 0); g.addColorStop(0, `rgb(${128 + v},${52 + v},30)`); g.addColorStop(0.45, `rgb(${196 + v},${98 + v},62)`); g.addColorStop(1, `rgb(${120 + v},${46 + v},26)`); c.fillStyle = g; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 61, y); c.lineTo(x + 61, y + 48); c.quadraticCurveTo(x + 30, y + 72, x, y + 48); c.fill() } }, repeat)
const brick = (repeat: [number, number]) => print(`brick${repeat}`, 256, 256, (c) => { c.fillStyle = '#b9ab98'; c.fillRect(0, 0, 256, 256); for (let r = 0; r < 8; r++) for (let i = -1; i < 5; i++) { const v = rnd() * 40; c.fillStyle = `rgb(${150 + v},${72 + v * 0.6},${50 + v * 0.5})`; c.fillRect(i * 64 + (r % 2) * 32 + 2, r * 32 + 2, 59, 27) } }, repeat)

// ---------- materials and shapes ----------
const mats = new Map<string, THREE.Material>()
const mat = (key: string, make: () => THREE.Material) => mats.get(key) ?? (mats.set(key, make()), mats.get(key)!)
const paint = (color: THREE.ColorRepresentation, shine = 12) => mat(`p${color}${shine}`, () => new THREE.MeshPhongMaterial({ color, shininess: shine, specular: shine > 30 ? 0x666666 : 0x1c1c1c }))
const skin = (map: THREE.Texture, shine = 10, extra: THREE.MeshPhongMaterialParameters = {}) => mat(`s${map.uuid}${shine}`, () => new THREE.MeshPhongMaterial({ map, shininess: shine, specular: shine > 30 ? 0x888888 : 0x161616, ...extra }))
const steel = () => skin(brushed(), 80)
const lit = (map: THREE.Texture) => mat(`l${map.uuid}`, () => new THREE.MeshBasicMaterial({ map })) // backlit prints
const glass = (color = 0xdff2ff, opacity = 0.25) => mat(`g${color}${opacity}`, () => new THREE.MeshPhongMaterial({ color, transparent: true, opacity, shininess: 140, specular: 0xffffff, depthWrite: false }))
const tea = () => mat('tea', () => new THREE.MeshPhongMaterial({ color: 0x9c4208, emissive: 0x3a1400, shininess: 90, specular: 0xffc080, transparent: true, opacity: 0.93 }))
const glow = (color = 0xffe2a8) => mat(`o${color}`, () => new THREE.MeshBasicMaterial({ color }))

function add(p: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z)
  o.castShadow = o.receiveShadow = !Array.isArray(m) && m.transparent ? false : true
  p.add(o); return o
}
/** A box that stands on `y`, with soft edges. */
const slab = (p: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0, r = 0.012) => add(p, r ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)) : new THREE.BoxGeometry(w, h, d), m, x, y + h / 2, z)
const can = (p: THREE.Object3D, top: number, low: number, h: number, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0, open = false) => add(p, new THREE.CylinderGeometry(top, low, h, 24, 1, open), m, x, y + h / 2, z)
const lathe = (p: THREE.Object3D, points: [number, number][], m: THREE.Material, x = 0, y = 0, z = 0) => add(p, new THREE.LatheGeometry(points.map((v) => new THREE.Vector2(...v)), 28), m, x, y, z)
const tube = (p: THREE.Object3D, points: [number, number, number][], r: number, m: THREE.Material) => add(p, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((v) => new THREE.Vector3(...v))), 20, r, 8), m)
/** A flat print. It looks towards +x, or along `turn` radians from there. */
const poster = (p: THREE.Object3D, w: number, h: number, m: THREE.Material, x: number, y: number, z: number, turn = 0) => { const o = add(p, new THREE.PlaneGeometry(w, h), m, x, y, z); o.rotation.y = Math.PI / 2 + turn; o.castShadow = false; return o }
const group = (p: THREE.Object3D, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g }

// ---------- small things ----------
export interface Cup extends THREE.Group { fill(tea: number, ice: boolean, sealed: boolean): void }
/** A jumbo cup. It is a little larger than life, so it can be followed from the street. */
export function cup(): Cup {
  const g = new THREE.Group() as Cup, low = 0.043, top = 0.06, H = 0.2
  const drink = can(g, 1, 1, 1, tea(), 0, 0, 0), cubes = group(g)
  drink.position.y = 0
  for (const [x, y, z, r] of [[0.015, 0.05, 0.012, 0.4], [-0.018, 0.09, -0.01, 1.1], [0.012, 0.125, -0.016, 0.7], [-0.01, 0.15, 0.016, 0.2]]) { const c = slab(cubes, 0.034, 0.034, 0.034, glass(0xffffff, 0.6), x, y, z, 0.006); c.rotation.set(r, r * 2, r) }
  can(g, top, low, H, glass(0xf2fbff, 0.3), 0, 0, 0, true); can(g, low, low, 0.004, glass(0xffffff, 0.5))
  const band = can(g, 0.0545, 0.0495, 0.075, skin(print('band', 512, 128, (c, w, h) => { c.fillStyle = GREEN; c.fillRect(0, 0, w, h); for (const x of [0.25, 0.75]) text(c, 'ES TEH SOLO', x * w, h / 2, 44, GOLD, w * 0.4) })), 0, 0.06, 0, true)
  band.castShadow = false
  const lid = group(g), film = can(lid, top + 0.003, top + 0.003, 0.004, paint(CREAM, 60), 0, H, 0); film.castShadow = false
  can(lid, 0.008, 0.008, 0.2, paint(RED, 50), 0.012, H - 0.06, 0).rotation.z = -0.12
  g.fill = (v, ice, sealed) => { const h = H * 0.9 * v; drink.visible = v > 0.01; drink.scale.set(low + (top - low) * 0.45 * v + 0.002, Math.max(0.001, h), low + (top - low) * 0.45 * v + 0.002); drink.position.y = h / 2 + 0.004; cubes.visible = ice; lid.visible = sealed }
  g.fill(1, true, true)
  return g
}
/** Empty cups pushed into each other. */
function stack(p: THREE.Object3D, n: number, x: number, y: number, z: number) { for (let i = 0; i < n; i++) can(p, 0.045, 0.061, 0.05, glass(0xf4fbff, 0.42), x, y + i * 0.021, z, true); can(p, 0.045, 0.045, 0.003, glass(0xffffff, 0.6), x, y + n * 0.021 + 0.028, z) }
function dispenser(p: THREE.Object3D, x: number, y: number, z: number) {
  const g = group(p, x, y, z); g.rotation.y = Math.PI / 2 // the tap looks along the counter, so buyer and seller both see it
  for (const a of [0.8, 2.4, 4, 5.5]) can(g, 0.012, 0.012, 0.24, steel(), Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1)
  can(g, 0.135, 0.135, 0.02, steel(), 0, 0.24, 0); can(g, 0.122, 0.122, 0.27, tea(), 0, 0.27, 0); can(g, 0.13, 0.13, 0.36, glass(0xeaf6ff, 0.28), 0, 0.26, 0, true)
  can(g, 0.138, 0.138, 0.03, steel(), 0, 0.62, 0); lathe(g, [[0.12, 0], [0.09, 0.03], [0.03, 0.045], [0.025, 0.07], [0, 0.075]], steel(), 0, 0.65, 0)
  const tap = can(g, 0.016, 0.016, 0.07, steel(), 0.155, 0.262, 0); tap.rotation.z = Math.PI / 2; tap.position.y = 0.29; can(g, 0.013, 0.01, 0.045, steel(), 0.185, 0.245, 0); slab(g, 0.012, 0.05, 0.02, paint(RED, 60), 0.17, 0.3, 0)
  return new THREE.Vector3(x, y, z - 0.185)
}
/** The machine that closes a cup with film. Returns its handle, which moves. */
function sealer(p: THREE.Object3D, x: number, y: number, z: number) {
  const g = group(p, x, y, z), body = paint('#eef1f2', 70); g.rotation.y = -Math.PI / 2
  slab(g, 0.34, 0.06, 0.27, body, 0, 0.02, 0, 0.02); slab(g, 0.12, 0.44, 0.25, body, -0.11, 0.05, 0, 0.03); slab(g, 0.3, 0.13, 0.25, body, 0.01, 0.36, 0, 0.03)
  for (const a of [-0.1, 0.1]) for (const b of [-0.13, 0.13]) can(g, 0.014, 0.016, 0.02, paint('#222222'), b, 0, a)
  can(g, 0.07, 0.07, 0.015, steel(), 0.07, 0.08, 0); can(g, 0.066, 0.066, 0.03, steel(), 0.07, 0.33, 0)
  slab(g, 0.006, 0.07, 0.12, paint('#1c2a33', 80), 0.163, 0.39, -0.03, 0.002); poster(g, 0.03, 0.03, glow(0x58ff8a), 0.167, 0.44, 0.06)
  const roll = can(g, 0.05, 0.05, 0.19, paint(RED, 60), -0.06, 0.56, 0); roll.rotation.x = Math.PI / 2
  const arm = group(g, 0, 0.44, 0.14); const bar = can(arm, 0.011, 0.011, 0.26, steel(), 0.12, 0, 0); bar.rotation.z = Math.PI / 2; bar.position.set(0.12, 0, 0); const knob = add(arm, new THREE.SphereGeometry(0.028, 14, 10), paint('#1a1a1a', 60), 0.25, 0, 0)
  return { arm, knob, spot: new THREE.Vector3(x, y + 0.095, z + 0.07) }
}
const cooler = (p: THREE.Object3D, x: number, z: number) => { const g = group(p, x, 0, z); slab(g, 0.42, 0.36, 0.66, paint('#1f74b8', 40), 0, 0, 0, 0.05); slab(g, 0.45, 0.09, 0.69, paint('#f4f7f8', 40), 0, 0.36, 0, 0.035); slab(g, 0.02, 0.05, 0.22, paint('#f4f7f8', 40), 0.215, 0.24, 0); return g }
const gallon = (p: THREE.Object3D, x: number, y: number, z: number) => { lathe(p, [[0, 0], [0.13, 0.005], [0.14, 0.05], [0.132, 0.12], [0.14, 0.17], [0.132, 0.24], [0.14, 0.3], [0.1, 0.38], [0.035, 0.42], [0.035, 0.46], [0, 0.46]], glass(0x6fb7e8, 0.55), x, y, z); can(p, 0.04, 0.04, 0.04, paint('#2b6fb0', 40), x, y + 0.45, z) }
const stool = (p: THREE.Object3D, x: number, z: number, color = '#c92f22') => { const g = group(p, x, 0, z), m = paint(color, 40); slab(g, 0.29, 0.035, 0.29, m, 0, 0.42, 0, 0.03); for (const a of [-1, 1]) for (const b of [-1, 1]) { const l = can(g, 0.018, 0.025, 0.43, m, a * 0.125, 0, b * 0.125); l.rotation.set(-b * 0.07, 0, a * 0.07) } for (const a of [-1, 1]) { slab(g, 0.27, 0.025, 0.012, m, 0, 0.17, a * 0.135, 0); slab(g, 0.012, 0.025, 0.27, m, a * 0.135, 0.17, 0, 0) } return g }
const trash = (p: THREE.Object3D, x: number, z: number) => { can(p, 0.17, 0.13, 0.48, paint('#2f7d4d', 30), x, 0, z); lathe(p, [[0.18, 0], [0.18, 0.03], [0.1, 0.1], [0, 0.11]], paint('#24613c', 30), x, 0.48, z) }
function plant(p: THREE.Object3D, x: number, z: number, size = 1) {
  const g = group(p, x, 0, z); g.scale.setScalar(size); lathe(g, [[0, 0], [0.13, 0], [0.18, 0.3], [0.2, 0.31], [0.2, 0.35], [0.16, 0.35], [0.15, 0.3], [0, 0.29]], paint('#c06a42'))
  for (let i = 0; i < 18; i++) { const a = i * 2.4, l = 0.35 + (i % 5) * 0.08, s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.07, l * 0.5, 0, l); s.quadraticCurveTo(-0.07, l * 0.5, 0, 0); const o = add(g, new THREE.ShapeGeometry(s, 5), mat(`leaf${i % 3}`, () => new THREE.MeshPhongMaterial({ color: [0x3f8a3a, 0x57a448, 0x2f7034][i % 3], side: THREE.DoubleSide, shininess: 30 })), 0, 0.3, 0); o.rotation.set(0.25 + (i % 4) * 0.22, a, 0, 'YXZ') }
}
const bulb = (p: THREE.Object3D, x: number, y: number, z: number, drop = 0.25) => { can(p, 0.005, 0.005, drop, paint('#161616'), x, y - drop, z); can(p, 0.02, 0.025, 0.05, paint('#161616'), x, y - drop - 0.03, z); const b = add(p, new THREE.SphereGeometry(0.045, 16, 12), glow(), x, y - drop - 0.07, z); b.castShadow = false }
const frame = (p: THREE.Object3D, w: number, h: number, m: THREE.Material, x: number, y: number, z: number, edge: THREE.Material = paint('#3a2413'), turn = 0) => { const g = group(p, x, y, z); g.rotation.y = turn; slab(g, 0.03, h + 0.07, w + 0.07, edge, -0.018, -h / 2 - 0.035, 0); poster(g, w, h, m, 0.02, 0, 0); return g }
/** Cloth over the front: a slope of `deep` metres and a hanging edge. */
function awning(p: THREE.Object3D, w: number, deep: number, x: number, y: number, z: number, a: string, b: string, n: number, fall = 0.28) {
  const g = new THREE.PlaneGeometry(w, 1, 1, 8), q = g.attributes.position, u = g.attributes.uv
  for (let i = 0; i < q.count; i++) { const v = 1 - u.getY(i), s = Math.min(1, v / 0.6), e = Math.max(0, (v - 0.6) / 0.4); q.setXYZ(i, s * deep + e * 0.03, -s * fall - e * 0.2 + Math.sin(s * Math.PI) * -0.02, (u.getX(i) - 0.5) * w) }
  g.computeVertexNormals()
  add(p, g, skin(stripes(a, b, n), 6, { side: THREE.DoubleSide, alphaTest: 0.5 }), x, y, z).receiveShadow = false // thin cloth would shade itself in dots
}

// ---------- the working table ----------
export interface Counter { root: THREE.Group; arm: THREE.Object3D; knob: THREE.Object3D; stream: THREE.Mesh; at: Record<'stack' | 'ice' | 'tap' | 'seal' | 'give', THREE.Vector3> }
/** Everything that makes a cup of tea, from left to right as the buyer sees it: tea, ice, sealer, cups. `w` is the width along the road. */
function counter(p: THREE.Object3D, w: number, front: THREE.Material, side: THREE.Material): Counter {
  const root = group(p), top = 0.95, s = Math.min(1.35, w / 1.7)
  slab(root, 0.6, 0.8, w - 0.06, side, -0.02, 0.1, 0, 0.01); poster(root, w - 0.1, 0.74, front, 0.31, 0.51, 0); slab(root, 0.62, 0.1, w - 0.1, paint('#23282b'), -0.02, 0, 0, 0)
  slab(root, 0.74, 0.045, w + 0.06, steel(), 0, top - 0.045, 0, 0.01); slab(root, 0.012, 0.05, w + 0.06, paint(GOLD, 40), 0.375, top - 0.05, 0, 0.004)
  const z = (v: number) => v * s
  const tap = dispenser(root, 0.1, top, z(0.68)); dispenser(root, -0.2, top, z(0.68))
  const machine = sealer(root, 0.1, top, z(-0.3))
  // ice in a steel tub, with a scoop
  can(root, 0.15, 0.13, 0.13, steel(), 0, top, z(0.22), true); can(root, 0.135, 0.135, 0.01, glass(0xeaf8ff, 0.9), 0, top + 0.08, z(0.22))
  for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.03 + (i % 4) * 0.028, c = slab(root, 0.045, 0.045, 0.045, glass(0xf3fbff, 0.7), 0 + Math.cos(a) * r, top + 0.08 + (i % 3) * 0.012, z(0.22) + Math.sin(a) * r, 0.008); c.rotation.set(a, a * 2, 0) }
  const scoop = can(root, 0.012, 0.012, 0.2, steel(), -0.1, top + 0.12, z(0.22) - 0.06); scoop.rotation.z = 0.7
  for (const [i, n] of [16, 20, 12].entries()) stack(root, n, -0.2 + (i % 2) * 0.13, top, z(-0.58) - i * 0.11)
  can(root, 0.045, 0.04, 0.14, paint('#f0ead8', 30), 0.2, top, z(-0.72)); for (let i = 0; i < 7; i++) { const q = can(root, 0.006, 0.006, 0.22, paint(i % 2 ? RED : GOLD, 40), 0.2 + Math.cos(i) * 0.02, top + 0.03, z(-0.72) + Math.sin(i) * 0.02); q.rotation.set(Math.sin(i) * 0.12, 0, Math.cos(i) * 0.12) }
  for (const i of [0, 1]) { const c = cup(); c.position.set(0.28, top, z(-0.66) + i * 0.13); root.add(c) } // cups for show
  frame(root, 0.13, 0.18, lit(print('pay', 128, 176, (c, a, b) => { c.fillStyle = '#fff'; c.fillRect(0, 0, a, b); text(c, 'QRIS', a / 2, 24, 30, '#c4252a'); c.fillStyle = '#111'; for (let i = 0; i < 169; i++) if (rnd() < 0.5 || [0, 1, 12, 13].includes(i)) c.fillRect(12 + (i % 13) * 8, 48 + Math.floor(i / 13) * 8, 8, 8); text(c, 'Bayar di sini', a / 2, 164, 15, '#333', a, '', 0, 700) })), 0.31, top + 0.13, z(0.68), paint('#dddddd', 40))
  const stream = can(root, 0.006, 0.005, 1, tea(), tap.x, top, tap.z); stream.visible = false
  return { root, arm: machine.arm, knob: machine.knob, stream, at: { stack: new THREE.Vector3(-0.07, top + 0.02, z(-0.58) - 0.11), ice: new THREE.Vector3(0, top, z(0.22) - 0.22), tap: new THREE.Vector3(tap.x, top, tap.z), seal: machine.spot, give: new THREE.Vector3(0.13, top + 0.2, 0) } }
}
function staff() { // the seller: apron, cap and a towel
  const o = person('citizen'), apron = paint(GREEN)
  slab(o, 0.03, 0.62, 0.46, apron, 0.165, 0.62, 0); slab(o, 0.012, 0.14, 0.2, paint(CREAM), 0.186, 1.12, 0); for (const z of [-0.16, 0.16]) slab(o, 0.34, 0.03, 0.05, apron, 0, 1.44, z)
  lathe(o, [[0.262, 0], [0.265, 0.1], [0.2, 0.19], [0, 0.22]], paint(RED), -0.01, 1.76, 0); slab(o, 0.2, 0.025, 0.34, paint(RED), 0.27, 1.77, 0)
  return o
}

// ---------- the three booths ----------
export interface Seat { x: number; y: number; z: number; turn: number }
export interface Stand { root: THREE.Group; counter: Counter; seller: Person; cup: Cup; note: THREE.Object3D; seats: Seat[]; board: THREE.Mesh[]; lamps: THREE.Vector3[]; /** top of the sign */ top: number }

function cart(g: THREE.Group, board: THREE.Mesh[]) {
  const plank = skin(wood('#a8703c', 7)), k = counter(g, 1.7, skin(banner(1024, 474)), plank)
  for (const x of [-0.31, 0.31]) for (const z of [-0.86, 0.86]) can(g, 0.017, 0.017, 2.25, steel(), x, 0.1, z)
  for (const z of [-0.8, 0.8]) { const w = add(g, new THREE.TorusGeometry(0.17, 0.035, 10, 28), paint('#1b1b1b'), -0.12, 0.2, z * 1.13); w.castShadow = true; for (let i = 0; i < 4; i++) { const s = can(g, 0.006, 0.006, 0.33, steel(), -0.12, 0.035, z * 1.13); s.rotation.z = (i * Math.PI) / 4 } }
  // roof: a light steel frame with cloth on both sides and a lit sign
  for (const z of [-0.86, 0.86]) { const b = can(g, 0.013, 0.013, 0.66, steel(), 0, 2.03, z); b.rotation.z = Math.PI / 2 }
  slab(g, 0.72, 0.03, 1.86, paint(CREAM), 0, 2.36, 0); awning(g, 1.95, 0.5, 0.34, 2.36, 0, GREEN, CREAM, 11, 0.16); awning(g, 1.95, -0.32, -0.34, 2.36, 0, GREEN, CREAM, 11, 0.12)
  slab(g, 0.07, 0.44, 1.9, paint('#33120b'), 0.36, 2.4, 0, 0.02); poster(g, 1.84, 0.38, lit(signText(1024, 212)), 0.425, 2.62, 0); poster(g, 1.84, 0.38, paint(GREEN), 0.32, 2.62, 0, Math.PI)
  board.push(poster(frame(g, 0.36, 0.48, paint('#20302a'), 0.33, 1.62, -1.1), 0.36, 0.48, lit(menu(4000)), 0.04, 0, 0))
  slab(g, 0.5, 0.025, 1.6, plank, -0.08, 2.02, 0); stack(g, 22, -0.1, 2.045, 0.3); stack(g, 18, -0.1, 2.045, 0.44); slab(g, 0.26, 0.2, 0.36, paint('#c69a62'), -0.12, 2.045, -0.35, 0.01)
  for (const z of [-0.2, 0.55]) bulb(g, 0.1, 2.02, z, 0.12)
  for (let i = 0; i < 5; i++) { const bag = add(g, new THREE.SphereGeometry(0.05, 10, 8), glass(0xffffff, 0.5), -0.33, 1.55 - i * 0.012, 0.75 - i * 0.03); bag.scale.set(0.35, 2, 1) }
  cooler(g, -0.95, 0.95); gallon(g, -0.75, 0, -1.2); stool(g, -1.15, -0.3); trash(g, 0.05, -1.35)
  const flag = group(g, 0.35, 0, 1.55); flag.rotation.y = -0.25; can(flag, 0.014, 0.014, 1.75, steel(), -0.03, 0, 0); slab(flag, 0.4, 0.03, 0.5, paint('#2b2f32'), -0.03, 0, 0)
  poster(flag, 0.6, 1.5, skin(print('flag', 410, 1024, (c, w, h) => { const q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#e8472f'); q.addColorStop(0.5, '#f0b429'); q.addColorStop(1, '#1d6b4a'); c.fillStyle = q; c.fillRect(0, 0, w, h); text(c, 'ES TEH', w / 2, 110, 100, CREAM, w * 0.85, '#6b1508', 16); text(c, 'SOLO', w / 2, 215, 130, GOLD, w * 0.85, '#6b1508', 18); drawCup(c, w / 2, 400, 430); text(c, 'JUMBO!', w / 2, 925, 90, CREAM, w * 0.85, '#0a2a1e', 14) }), 8, { side: THREE.DoubleSide }), 0, 1, 0)
  return { k, x: 0, z: 0, top: 2.85, lamps: [new THREE.Vector3(0.6, 1.95, 0)] }
}
function shelf(g: THREE.Object3D, x: number, y: number, z: number, w: number) {
  slab(g, 0.24, 0.03, w, skin(wood('#c08a52', 3)), x, y, z)
  for (let i = 0; i < w / 0.17 - 1; i++) { const at = z - w / 2 + 0.13 + i * 0.17; if (i % 4 === 3) slab(g, 0.13, 0.19, 0.12, paint(i % 8 === 3 ? RED : GREEN, 30), x, y + 0.03, at, 0.015); else if (i % 4 === 2) can(g, 0.055, 0.055, 0.17, paint(GOLD, 40), x, y + 0.03, at); else stack(g, 7 + (i % 3) * 3, x, y + 0.03, at) }
}
function fridge(g: THREE.Object3D, x: number, z: number, turn = 0) {
  const f = group(g, x, 0, z); f.rotation.y = turn; slab(f, 0.58, 1.85, 0.68, paint('#e8edef', 50), 0, 0, 0, 0.03); slab(f, 0.01, 1.3, 0.54, glow(0xd8f1ff), 0.286, 0.3, 0, 0)
  for (let r = 0; r < 4; r++) for (let i = 0; i < 5; i++) { const b = lathe(f, [[0.035, 0], [0.037, 0.13], [0.015, 0.19], [0.015, 0.22], [0, 0.22]], paint(['#b4581a', '#d9a21b', '#2f7d4d', '#c92f22'][(r + i) % 4], 60), 0.3, 0.34 + r * 0.32, -0.21 + i * 0.105); b.scale.x = 0.5 } 
  slab(f, 0.02, 1.34, 0.58, glass(0xcfeaff, 0.2), 0.325, 0.28, 0, 0); slab(f, 0.03, 0.5, 0.03, steel(), 0.345, 0.8, 0.26); poster(f, 0.6, 0.16, lit(signText(640, 170)), 0.296, 1.74, 0)
}
function kiosk(g: THREE.Group, board: THREE.Mesh[]) {
  const W = 3.4, D = 2.1, H = 2.65, wall = skin(wave('#1d6b4a', [22, 1]), 30), short = skin(wave('#1d6b4a', [14, 1]), 30), edge = paint('#10402d', 40)
  const deck = slab(g, D + 1.1, 0.12, W + 0.3, skin(wood('#8d6238', 9)), -D / 2 + 0.7, 0, 0, 0.01); deck.receiveShadow = true
  const b = group(g, 0, 0.12, 0), k = counter(b, 2.7, skin(banner(1536, 420)), skin(wood('#a8703c', 7)))
  k.root.position.x = 0
  slab(b, 0.06, H, W, wall, -D + 0.2, 0, 0, 0); for (const z of [-W / 2, W / 2]) slab(b, D, H, 0.06, short, -D / 2 + 0.2, 0, z, 0)
  for (const x of [-D + 0.2, 0.2]) for (const z of [-W / 2, W / 2]) slab(b, 0.11, H + 0.05, 0.11, edge, x, 0, z)
  slab(b, D + 0.15, 0.1, W + 0.15, edge, -D / 2 + 0.2, H, 0); slab(b, 0.09, 0.34, W, wall, 0.2, H - 0.34, 0, 0); for (const z of [-1.5, 1.5]) slab(b, 0.07, 2.35, 0.36, wall, 0.2, 0, z, 0)
  // inside: light walls, shelves, menu boards and a fridge
  poster(b, W - 0.1, H - 0.05, paint('#efe3c8'), -D + 0.24, H / 2, 0); shelf(b, -D + 0.38, 1.35, 0.35, 1.9); shelf(b, -D + 0.38, 1.75, 0.35, 1.9); fridge(b, -D + 0.6, -1.15)
  for (const z of [-0.1, 0.45, 1]) { if (z === 0.45) board.push(poster(frame(b, 0.42, 0.34, paint('#20302a'), -D + 0.3, 2.28, z), 0.42, 0.34, lit(menu(4000)), 0.04, 0, 0)); else frame(b, 0.42, 0.34, lit(banner(640, 480)), -D + 0.3, 2.28, z) }
  slab(b, 0.05, 0.04, 2.5, glow(0xfff1cf), -0.1, H - 0.1, 0, 0)
  // the front flap, held up by two struts, with cloth under it
  const flap = group(b, 0.24, H - 0.34, 0); flap.rotation.z = -0.1; slab(flap, 0.95, 0.05, 2.75, wall, 0.48, 0, 0, 0); for (const z of [-1.3, 1.3]) tube(b, [[0.25, 1.75, z], [0.6, 2, z], [0.98, 2.2, z]], 0.014, steel())
  awning(b, 2.8, 0.16, 1.14, H - 0.41, 0, RED, CREAM, 15, 0.03)
  slab(b, 0.12, 0.62, 3.1, paint('#33120b'), 0.3, H + 0.06, 0, 0.03); poster(b, 3, 0.52, lit(signText(1400, 243)), 0.39, H + 0.37, 0); for (const z of [-1.1, 0, 1.1]) { tube(b, [[0.3, H + 0.68, z], [0.5, H + 0.86, z], [0.66, H + 0.8, z]], 0.012, paint('#1c1c1c')); const q = lathe(b, [[0.02, 0.06], [0.08, 0]], mat('shade', () => new THREE.MeshPhongMaterial({ color: 0x1c1c1c, side: THREE.DoubleSide })), 0.68, H + 0.73, z); q.rotation.z = 0.5 }
  poster(b, 1.5, 1.7, skin(print('mural', 900, 1020, (c, w, h) => { const q = c.createRadialGradient(w / 2, h * 0.55, 30, w / 2, h * 0.55, h * 0.7); q.addColorStop(0, '#f5c33b'); q.addColorStop(1, '#d65a22'); c.fillStyle = q; c.fillRect(0, 0, w, h); for (let i = 0; i < 9; i++) leaf(c, w * (0.1 + ((i * 0.37) % 0.85)), h * (0.2 + ((i * 0.53) % 0.75)), 70, i, i % 2 ? '#2f8a4f' : '#1d6b4a'); drawCup(c, w / 2, h * 0.36, h * 0.52); text(c, 'SEGARNYA SOLO', w / 2, h * 0.12, 96, CREAM, w * 0.9, '#7c1a0c', 18) })), -D / 2 + 0.2, 1.35, -W / 2 - 0.035, Math.PI / 2)
  plant(b, 0.75, 1.72); plant(b, 0.72, -1.72, 1.15); stool(b, 1.05, 1.25, '#e0a21b'); trash(b, 0.72, -1.28)
  return { k, x: 0, z: 0, top: 3.7, lamps: [new THREE.Vector3(0.9, 2.15, 0), new THREE.Vector3(-0.9, 2.3, 0)] }
}
function table(g: THREE.Object3D, x: number, z: number, seats: Seat[]) {
  const top = skin(wood('#b07a45', 5)), iron = paint('#22262a', 50)
  slab(g, 0.8, 0.045, 1.25, top, x, 0.72, z, 0.015); for (const a of [-0.32, 0.32]) for (const b of [-0.52, 0.52]) { const l = can(g, 0.016, 0.016, 0.73, iron, x + a, 0, z + b); l.rotation.z = a * 0.15 }
  can(g, 0.04, 0.035, 0.1, steel(), x, 0.765, z); slab(g, 0.09, 0.09, 0.13, paint('#ffffff', 30), x, 0.765, z + 0.2, 0.015)
  for (const way of [-1, 1]) for (const b of [-0.32, 0.32]) {
    const c = group(g, x + way * 0.68, 0, z + b); can(c, 0.17, 0.17, 0.04, top, 0, 0.43, 0); for (let i = 0; i < 4; i++) { const l = can(c, 0.012, 0.014, 0.44, iron, Math.cos(i * 1.57 + 0.78) * 0.12, 0, Math.sin(i * 1.57 + 0.78) * 0.12); l.rotation.set(Math.sin(i * 1.57 + 0.78) * -0.1, 0, Math.cos(i * 1.57 + 0.78) * 0.1) }
    seats.push({ x: x + way * 0.68, y: -0.33, z: z + b, turn: way > 0 ? Math.PI : 0 })
  }
}
function hall(g: THREE.Group, board: THREE.Mesh[], seats: Seat[]) {
  const L = 9, W = 12, H = 3, X = -L / 2 + 0.75, beam = skin(wood('#6d4526', 3)), stone = paint('#8d8a83')
  slab(g, L + 0.4, 0.14, W + 0.4, stone, X, 0, 0, 0); const b = group(g, 0, 0.14, 0); const floor = add(b, new THREE.PlaneGeometry(L, W), skin(tiles('#e6d6b8', '#c9764a', [5, 7]), 45), X, 0.004, 0); floor.rotation.x = -Math.PI / 2
  slab(b, 0.14, H, W, skin(brick([7, 2.2])), X - L / 2 + 0.07, 0, 0, 0); for (const z of [-W / 2 + 0.07, W / 2 - 0.07]) { slab(b, L * 0.55, 1, 0.14, skin(brick([4, 1])), X - L * 0.22, 0, z, 0); slab(b, L * 0.55 + 0.06, 0.05, 0.2, beam, X - L * 0.22, 1, z) }
  poster(b, 4.6, 1.7, skin(banner(1536, 568)), X - L / 2 + 0.16, 1.75, 1.9); for (const z of [-0.95, 4.75]) { const w = frame(b, 0.9, 1.2, glass(0xbfe0ee, 0.8), X - L / 2 + 0.17, 1.7, z, beam); slab(w, 0.03, 1.2, 0.04, beam, 0.01, -0.6, 0); slab(w, 0.03, 0.04, 0.9, beam, 0.01, 0, 0) }
  for (const x of [X + L / 2 - 0.25, X, X - L / 2 + 0.3]) for (const z of [-W / 2 + 0.2, -W / 6 - 0.2, W / 6, W / 2 - 0.2]) { if (x === X && Math.abs(z) < W / 3) continue; slab(b, 0.3, 0.35, 0.3, stone, x, 0, z, 0.03); slab(b, 0.16, H - 0.3, 0.16, beam, x, 0.33, z) }
  for (const x of [X + L / 2 - 0.25, X, X - L / 2 + 0.3]) slab(b, 0.16, 0.2, W, beam, x, H - 0.05, 0)
  // a tiled roof with its ridge along the road
  const rise = 1.55, half = L / 2 + 0.55, slope = Math.hypot(half, rise), tilt = Math.atan2(rise, half)
  for (const way of [1, -1]) { const r = group(b, X, H + 0.12 + rise, 0); r.rotation.z = -way * tilt; const under = slab(r, slope, 0.08, W + 0.9, beam, (way * slope) / 2, -0.1, 0, 0); under.receiveShadow = true; const t = add(r, new THREE.PlaneGeometry(W + 0.9, slope), skin(roofTiles([9, 3.6]), 14), (way * slope) / 2, 0.0, 0); t.rotation.set(-Math.PI / 2, 0, (way * Math.PI) / 2) }
  for (let i = 0; i < 27; i++) { const r = can(b, 0.11, 0.13, 0.5, paint('#a9512f'), X, H + 0.02 + rise, -W / 2 - 0.4 + i * 0.49); r.rotation.x = Math.PI / 2; r.position.y = H + 0.12 + rise }
  for (const z of [-W / 2 - 0.05, W / 2 + 0.05]) { const s = new THREE.Shape([new THREE.Vector2(-half + 0.3, 0), new THREE.Vector2(half - 0.3, 0), new THREE.Vector2(0, rise - 0.08)]); add(b, new THREE.ShapeGeometry(s), mat('gable', () => new THREE.MeshPhongMaterial({ map: wood('#8a5a32', 8, [0.4, 0.4]), side: THREE.DoubleSide })), X, H + 0.1, z) }
  slab(b, 0.12, 0.95, 5.2, paint('#33120b'), X + L / 2 + 0.35, H - 0.02, 1.2, 0.03); poster(b, 5.05, 0.84, lit(signText(1536, 256)), X + L / 2 + 0.44, H + 0.455, 1.2)
  const place = group(b, 0.35, 0, -3.7), k = counter(place, 2.9, skin(banner(1536, 390)), skin(wood('#a8703c', 7)))
  slab(place, 0.12, 2.5, 3.6, paint('#1d6b4a'), -1.75, 0, 0, 0.01); shelf(place, -1.56, 1.35, 0.4, 2.2); shelf(place, -1.56, 1.8, 0.4, 2.2); fridge(place, -1.38, -1.35)
  for (const z of [-0.55, 0.25, 1.05]) { if (z === 0.25) board.push(poster(frame(place, 0.7, 0.34, paint('#20302a'), -1.66, 2.28, z), 0.42, 0.34, lit(menu(4000)), 0.04, 0, 0)); else frame(place, 0.6, 0.34, lit(banner(640, 360)), -1.66, 2.28, z) }
  for (const z of [-0.9, 0, 0.9]) bulb(place, 0.05, H - 0.05, z, 0.55)
  for (const [x, z] of [[-1, 0.4], [-1, 3.7], [-4.2, 0.4], [-4.2, 3.7], [-4.2, -2.8]]) {
    table(b, x, z, seats); can(b, 0.006, 0.006, 0.85, paint('#161616'), x, H - 0.8, z); const shade = lathe(b, [[0.05, 0.24], [0.2, 0.14], [0.24, 0], [0.22, 0]], mat('rattan', () => new THREE.MeshPhongMaterial({ map: wood('#c99a5b', 14, [4, 1]), side: THREE.DoubleSide, emissive: 0x5a3a10 })), x, H - 1, z); shade.castShadow = false; add(b, new THREE.SphereGeometry(0.07, 14, 10), glow(), x, H - 0.92, z).castShadow = false
  }
  for (const z of [-5.6, -1.4, 5.6]) plant(b, 1, z, 1.5); trash(b, 0.95, -1.95)
  const cords: [number, number, number][] = []; for (let i = 0; i <= 12; i++) cords.push([X + L / 2 + 0.3, H - 0.18 - (i % 2 ? 0.16 : 0), -W / 2 + i]); tube(b, cords, 0.008, paint('#161616')); for (let i = 0; i < 12; i++) add(b, new THREE.SphereGeometry(0.04, 10, 8), glow(i % 3 ? 0xffe2a8 : 0xffb04a), X + L / 2 + 0.3, H - 0.32 + (i % 2 ? 0.03 : 0), -W / 2 + 0.5 + i).castShadow = false
  for (const s of seats) s.y += 0.14
  return { k, x: 0.35, z: -3.7, top: 5, lamps: [new THREE.Vector3(0.5, 2.5, -3.7), new THREE.Vector3(-2.5, 2.5, 2), new THREE.Vector3(1.6, 2.6, 2)] }
}

/** Join everything that never moves into one mesh for each material: hundreds of parts become a few dozen. */
function bake(root: THREE.Object3D, moves: THREE.Object3D[]) {
  root.updateMatrixWorld(true)
  const piles = new Map<string, { m: THREE.Material; cast: boolean; receive: boolean; parts: THREE.BufferGeometry[] }>(), done: THREE.Mesh[] = []
  const visit = (part: THREE.Object3D) => {
    if (moves.includes(part)) return
    if ((part as THREE.Mesh).isMesh) {
      const o = part as THREE.Mesh<THREE.BufferGeometry, THREE.Material>
      const key = `${o.material.uuid}${o.castShadow}${o.receiveShadow}`, pile = piles.get(key) ?? { m: o.material, cast: o.castShadow, receive: o.receiveShadow, parts: [] }
      pile.parts.push((o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld)); piles.set(key, pile); done.push(o)
    }
    part.children.forEach(visit)
  }
  visit(root)
  for (const o of done) { o.geometry.dispose(); o.removeFromParent() }
  for (const { m, cast, receive, parts } of piles.values()) { const o = new THREE.Mesh(mergeGeometries(parts), m); o.castShadow = cast; o.receiveShadow = receive; root.add(o); parts.forEach((p) => p.dispose()) }
}
export function stand(level: number): Stand {
  const root = new THREE.Group(), board: THREE.Mesh[] = [], seats: Seat[] = []
  const { k, top, lamps } = level === 0 ? cart(root, board) : level === 1 ? kiosk(root, board) : hall(root, board, seats)
  const seller = staff(), c = cup(), note = slab(k.root, 0.12, 0.004, 0.06, paint('#7fae7a'), 0, 0, 0, 0)
  bake(root, [k.arm, k.stream, note, ...board])
  k.root.add(seller, c); c.visible = note.visible = false
  return { root, counter: k, seller, cup: c, note, seats, board, lamps, top }
}
export const setPrice = (s: Stand, price: number) => { for (const b of s.board) b.material = lit(menu(price)) }

// ---------- making one cup ----------
export const STEPS = ['Pesan', 'Ambil cup', 'Isi es', 'Tuang teh', 'Segel', 'Serahkan dan bayar']
/** Where each step starts, as a part of the whole service. The cup changes hands at exactly 1. */
const STARTS = [0, 0.12, 0.24, 0.42, 0.66, 0.84]
export const stepAt = (p: number) => STARTS.filter((v) => p >= v).length - 1
const ease = (v: number) => { const x = Math.min(1, Math.max(0, v)); return x * x * (3 - 2 * x) }
const arms = (o: Person) => { const right = o.hand.parent!, i = o.children.indexOf(right); return [o.children[i - 1], right] }
const REST = -0.56, ARM = 0.66, DOWN = new THREE.Vector3(0, -1, 0), GRIP = new THREE.Vector3(0.06, -0.1, 0) // from the hand to the foot of the cup
const [V, W] = [new THREE.Vector3(), new THREE.Vector3()], Q = new THREE.Quaternion()
/** Turn an arm so the hand is at a world point. `w` mixes with the pose it had. */
function reach(o: Person, arm: THREE.Object3D, point: THREE.Vector3, w = 1) {
  o.updateWorldMatrix(true, false)
  const d = o.worldToLocal(W.copy(point)).sub(arm.position), l = d.length()
  arm.quaternion.slerp(Q.setFromUnitVectors(DOWN, d.normalize()), w); arm.scale.y = THREE.MathUtils.lerp(1, Math.min(1.25, Math.max(0.6, l / ARM)), w)
}
/** Put a cup, a child of the person, in the right hand. It stays upright unless it is tipped to drink. */
export function hold(o: Person, c: Cup, tip = 0) { const arm = arms(o)[1]; c.position.copy(DOWN).multiplyScalar(ARM * arm.scale.y).applyQuaternion(arm.quaternion).add(arm.position).add(GRIP); c.rotation.z = tip }
/** After the sale: the hand comes back from the counter, where it took the cup, and the buyer drinks. */
export function carry(s: Stand, o: Person, c: Cup, age: number) {
  const arm = arms(o)[1], drink = Math.max(0, Math.sin(age * 1.4 - 1.2))
  arm.rotation.set(0, 0, 0.6 + drink * 1.5); arm.scale.y = 1
  if (age < 0.4) take(s, o, 1 - ease(age / 0.4))
  hold(o, c, drink * 0.5)
}
/** The buyer's hand on the cup at the counter. */
function take(s: Stand, o: Person, w: number) {
  o.updateWorldMatrix(true, false)
  const at = s.counter.root.localToWorld(V.copy(s.counter.at.give))
  reach(o, arms(o)[1], o.localToWorld(o.worldToLocal(at).sub(GRIP)), w)
}
/** Show the seller at part `p` of a service, or waiting when `p` is null. `buyer` is the person at the counter. */
export function serve(s: Stand, p: number | null, t: number, buyer?: Person) {
  const { at, stream, arm, knob, root } = s.counter, o = s.seller, [left, right] = arms(o)
  o.pose('stand', t); left.scale.y = right.scale.y = 1; s.cup.visible = s.note.visible = stream.visible = false; arm.rotation.z = 0.5
  const home = at.give.z - 0.3
  if (p === null) { o.position.set(REST, 0, home); left.rotation.z = 0.35 + Math.sin(t * 1.3) * 0.05; right.rotation.z = 0.4; return }
  // time, place and how high the cup is lifted on the way there
  const behind = new THREE.Vector3(-0.22, at.ice.y + 0.05, at.seal.z)
  const path: [number, THREE.Vector3, number][] = [[0.12, at.stack, 0], [0.17, at.stack, 0], [0.22, behind, 0], [0.27, at.ice, 0], [0.4, at.ice, 0], [0.46, at.tap, 0.24], [0.65, at.tap, 0], [0.71, at.seal, 0.24], [0.83, at.seal, 0], [0.94, at.give, 0.03], [1, at.give, 0]]
  let i = 0
  while (i < path.length - 2 && p > path[i + 1][0]) i++
  const k = ease((p - path[i][0]) / (path[i + 1][0] - path[i][0])), c = s.cup.position.lerpVectors(path[i][1], path[i + 1][1], k)
  c.y += Math.sin(k * Math.PI) * path[i + 1][2]
  s.cup.visible = p >= 0.12
  s.cup.fill(ease((p - 0.47) / 0.17), p > 0.32, p > 0.77)
  // the tea runs only while the cup is under the tap
  if (p > 0.47 && p < 0.645) { const low = at.tap.y + 0.02 + 0.17 * ease((p - 0.47) / 0.17), high = at.tap.y + 0.25; stream.visible = true; stream.scale.y = high - low; stream.position.y = (high + low) / 2 }
  const press = Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (p - 0.71) / 0.12))))
  arm.rotation.z = 0.5 - 0.9 * press
  o.position.set(REST, 0, THREE.MathUtils.lerp(home, c.z - 0.3, ease((p - 0.02) / 0.1)))
  left.rotation.z = p > 0.27 && p < 0.4 ? 1.1 + Math.sin(p * 160) * 0.18 : 0.6
  right.rotation.z = 0.4
  root.updateWorldMatrix(true, true)
  // the right hand stays on the cup, except to pull the handle of the sealer
  reach(o, right, root.localToWorld(V.copy(c).sub(GRIP)), ease((p - 0.05) / 0.07))
  if (press) reach(o, right, knob.getWorldPosition(V), ease(press * 1.6))
  if (!buyer) return
  const [other, hand] = arms(buyer)
  hand.scale.y = 1
  if (p < 0.12) hand.rotation.z = 1.2 * Math.sin((p / 0.12) * Math.PI) // points at the menu
  if (p > 0.84) {
    const v = ease((p - 0.87) / 0.1); take(s, buyer, ease((p - 0.84) / 0.12)); other.rotation.z = 1.2 * Math.sin(Math.PI * Math.min(1, (p - 0.84) / 0.16))
    s.note.visible = p > 0.86; s.note.position.set(0.42 - v * 0.4, at.give.y - 0.05 + Math.sin(v * 3) * 0.03, 0.3)
  }
}
