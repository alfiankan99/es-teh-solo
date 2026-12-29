import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { house, person, put, tree, type Person } from '../storyboard/kit.ts'
import { STEPS, carry, cup, serve, setPrice, stand, stepAt, type Cup, type Stand } from '../game/stand.ts'
import './style.css'

// A page to judge the look of the booths and the buying animation. It has no business rules.
const $ = (id: string) => document.getElementById(id)!
const NAMES = ['Booth kecil', 'Booth sedang', 'Dine-in'], RATES = [['Pelan', 9], ['Seperti di permainan', 3]] as const, WALK = 1.5
let level = Number(new URLSearchParams(location.search).get('booth') ?? 0), night = false, rate = 0, busy = true, stopped = false, price = 4000, close = false
let now = 0, money = 0, sold = 0 // now: seconds in this preview

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
$('view').append(renderer.domElement)
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, 0.1, 300), turn = new OrbitControls(camera, renderer.domElement)
Object.assign(turn, { enableDamping: true, maxPolarAngle: 1.5, minDistance: 2, maxDistance: 32, enablePan: false })
const sun = new THREE.DirectionalLight(0xffffff, 3), sky = new THREE.HemisphereLight(0xdfeaf5, 0xa09684, 1.5)
sun.position.set(14, 20, 9); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.normalBias = 0.02; sun.shadow.bias = -0.0004
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 60 })
scene.add(sun, sky)
const lamps = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffd9a0, 0, 16, 1.6); scene.add(l); return l })

function paving(w: number, h: number, draw: (c: CanvasRenderingContext2D, s: number) => void, x: number, z: number, wide: number, long: number, y = 0) {
  const c = document.createElement('canvas'); c.width = c.height = 256
  draw(c.getContext('2d')!, 256)
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(wide / w, long / h); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  const o = put(scene, new THREE.Mesh(new THREE.PlaneGeometry(wide, long), new THREE.MeshLambertMaterial({ map: t })), x, y, z)
  o.rotation.x = -Math.PI / 2; o.receiveShadow = true
}
const speckle = (c: CanvasRenderingContext2D, s: number, base: string, n: number, dark: string) => { c.fillStyle = base; c.fillRect(0, 0, s, s); for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? dark : 'rgba(255,255,255,.07)'; c.fillRect(Math.random() * s, Math.random() * s, 3, 3) } }
paving(4, 4, (c, s) => speckle(c, s, '#6f8a45', 1500, 'rgba(30,60,10,.2)'), -30, 0, 70, 120, -0.03)
paving(1.6, 1.6, (c, s) => { speckle(c, s, '#a8a299', 500, 'rgba(60,50,40,.12)'); c.strokeStyle = 'rgba(70,62,55,.55)'; c.lineWidth = 3; for (let r = 0; r < 4; r++) for (let i = -1; i < 3; i++) c.strokeRect(i * 128 + (r % 2) * 64, r * 64, 128, 64) }, -3.9, 0, 13.4, 120, -0.01)
paving(3, 3, (c, s) => speckle(c, s, '#4a4d51', 1600, 'rgba(0,0,0,.2)'), 6.9, 0, 7.6, 120, -0.1)
paving(1.6, 1.6, (c, s) => speckle(c, s, '#a8a299', 500, 'rgba(60,50,40,.12)'), 14.7, 0, 8, 120, -0.01)
const flat = (w: number, h: number, d: number, color: number, x: number, y: number, z: number) => { const o = put(scene, new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color })), x, y, z); o.receiveShadow = true }
flat(0.25, 0.16, 120, 0xcfcac0, 2.95, -0.05, 0); flat(0.25, 0.16, 120, 0xcfcac0, 10.8, -0.05, 0)
for (let i = -10; i < 11; i++) flat(0.14, 0.01, 2.4, 0xf2f2ea, 6.9, -0.094, i * 5.5)
for (const [x, z, f, s] of [[-18, -13, 2, 1], [-19, -3, 1, 0], [-18, 7, 2, 0], [-19, 16, 1, 1], [-18, -23, 1, 0]]) put(scene, house(8, 7, f, !!s), x, 0, z)
for (const [x, z, h] of [[-12, 9.5, 5], [-11.5, -9.5, 6], [-13, 18, 5], [-12, -18, 5]]) put(scene, tree(h), x, 0, z)

// ---------- buyers. Where a buyer is depends only on the time, so the sale and the picture always agree ----------
interface Buyer { o: Person; cup: Cup; came: number; spot: number; start: number | null; done: number | null; seat: number; sat: number; hair: number }
let booth: Stand, line: Buyer[] = [], gone: Buyer[] = [], next = 0, count = 0, floor = 0
const taken = new Set<number>()
const front = () => new THREE.Vector3(booth.counter.root.parent!.position.x + 0.75, floor, (level === 2 ? -3.7 : 0) + 0.2)
function build() {
  if (booth) { scene.remove(booth.root); for (const b of [...line, ...gone]) scene.remove(b.o) }
  line = []; gone = []; taken.clear(); next = now + 0.5; floor = level === 1 ? 0.12 : 0
  booth = stand(level); scene.add(booth.root); setPrice(booth, price)
  look(); light(); buttons()
}
/** The whole booth, or the counter from the side where nobody waits. */
function look() {
  const f = front(), at = close ? [f.x + 0.75, f.y + 1.95, f.z - 1.75] : [[5.4, 2.5, 3.6], [8.4, 3.4, 5.2], [15, 5.6, 10]][level]
  camera.position.set(at[0], at[1], at[2])
  if (close) turn.target.set(f.x - 0.7, f.y + 1.15, f.z - 0.1); else turn.target.set(level ? -0.8 : 0, [1.25, 1.45, 1.5][level], 0)
  turn.minDistance = close ? 0.8 : 2; turn.update()
}
function light() {
  scene.background = new THREE.Color(night ? 0x141e33 : 0xa9cde8); scene.fog = new THREE.Fog(scene.background as THREE.Color, 35, 95)
  sun.intensity = night ? 0.25 : 3; sun.color.set(night ? 0x8fa8e0 : 0xfff4e2); sky.intensity = night ? 0.55 : 1.5; sky.color.set(night ? 0x8fa8e0 : 0xdfeaf5)
  lamps.forEach((l, i) => { const p = booth.lamps[i]; l.intensity = night && p ? 22 : 0; if (p) l.position.copy(p) })
}
const service = () => RATES[rate][1]
function arrive() {
  const o = person('citizen'), c = cup(), way = 12
  c.visible = false; o.add(c)
  o.traverse((m) => { if (m instanceof THREE.Mesh && !m.material.transparent) m.castShadow = true })
  scene.add(o)
  line.push({ o, cup: c, came: now, spot: way + line.length * 0.8, start: null, done: null, seat: -1, sat: 0, hair: count++ })
}
const time = (t: number) => { const s = 12 * 3600 + Math.floor(t * 60); return [s / 3600, (s / 60) % 60, s % 60].map((v) => String(Math.floor(v)).padStart(2, '0')).join('.') } // one hour is one minute
function note(text: string, sale = false) { const li = document.createElement('li'); if (sale) li.className = 'sale'; const t = document.createElement('time'); t.textContent = time(now); li.append(t, text); const list = $('log').querySelector('ol')!; list.prepend(li); while (list.children.length > 6) list.lastChild!.remove() }
/** The cup is in the buyer's hand: the only place where money and the number of cups change. */
function sell(b: Buyer) {
  b.done = now; b.cup.visible = true; booth.cup.visible = false; carry(booth, b.o, b.cup, 0); sold++; money += price
  note(`Cup diserahkan, +Rp${price.toLocaleString('id-ID')}`, true)
  const e = document.createElement('div'), p = front().setX(front().x - 0.6).setY(floor + 1.35).project(camera); e.innerHTML = `<span>+Rp${price.toLocaleString('id-ID')}</span>`
  e.style.translate = `${((p.x + 1) / 2) * innerWidth}px ${((1 - p.y) / 2) * innerHeight}px`
  e.addEventListener('animationend', () => e.remove()); $('pops').append(e)
  line.shift(); gone.push(b)
  if (level === 2 && b.hair % 3) { const free = booth.seats.map((_, i) => i).filter((i) => !taken.has(i)); if (free.length) { b.seat = free[(b.hair * 7) % free.length]; taken.add(b.seat) } }
}
const [A, B] = [new THREE.Vector3(), new THREE.Vector3()]
/** Walk along corners. Returns true at the end. */
function follow(o: Person, points: THREE.Vector3[], far: number) {
  for (let i = 1; i < points.length; i++) { A.copy(points[i - 1]); B.copy(points[i]); const l = A.distanceTo(B); if (far < l) { o.position.lerpVectors(A, B, far / l); face(o, Math.atan2(-(B.z - A.z), B.x - A.x)); return false } far -= l }
  o.position.copy(points[points.length - 1]); return true
}
const face = (o: Person, a: number) => { const d = Math.atan2(Math.sin(a - o.rotation.y), Math.cos(a - o.rotation.y)); o.rotation.y += d * Math.min(1, dt * 9) }
let dt = 0
function step() {
  if (!stopped && now >= next && line.length < 7) { arrive(); next = now + (busy ? service() * (0.55 + Math.random() * 0.8) : service() * (1.6 + Math.random())) }
  const f = front()
  line.forEach((b, i) => {
    const goal = i * 0.78, was = b.spot
    b.spot = Math.max(goal, b.spot - WALK * dt)
    b.o.position.set(f.x + (i ? 0.12 * Math.sin(b.hair) : 0), b.spot > 3 && level === 1 ? 0 : floor, f.z + b.spot)
    const walks = was > goal + 0.001
    face(b.o, walks || i ? Math.PI / 2 : Math.PI); b.o.pose(walks ? 'walk' : 'stand', now + b.hair)
    if (!i && !walks && b.start === null) { b.start = now; note('Pembeli memesan') }
  })
  const b = line[0], p = b?.start == null ? null : Math.min(1, (now - b.start) / service())
  serve(booth, p, now, p === null ? undefined : b.o)
  if (p === 1) sell(b)
  for (const b of [...gone]) {
    const age = now - b.done!
    if (b.seat < 0) { // walks on along the pavement
      if (follow(b.o, [f, new THREE.Vector3(f.x + 0.9, floor, f.z + 0.1), new THREE.Vector3(f.x + 1.3, 0, f.z - 14)], Math.max(0, age - 0.35) * WALK)) { scene.remove(b.o); gone.splice(gone.indexOf(b), 1); continue }
      b.o.pose(age > 0.35 ? 'walk' : 'stand', now + b.hair)
    } else { // takes a table, drinks and leaves
      const s = booth.seats[b.seat], side = s.z + (s.z < 2 ? -1.15 : 1.15), way = [f, new THREE.Vector3(f.x + 0.45, 0, f.z + 0.3), new THREE.Vector3(f.x + 0.45, 0, side), new THREE.Vector3(s.x, 0.14, side), new THREE.Vector3(s.x, 0.14, s.z)]
      if (b.sat === 0) { if (follow(b.o, way, Math.max(0, age - 0.35) * WALK)) b.sat = now; b.o.pose(age > 0.35 ? 'walk' : 'stand', now) }
      else if (now - b.sat < 16) { b.o.position.set(s.x, s.y, s.z); face(b.o, s.turn); b.o.pose('sit', now) }
      else { taken.delete(b.seat); if (follow(b.o, [...way].reverse().slice(0, 3).concat(new THREE.Vector3(f.x + 0.6, 0, f.z + 16)), (now - b.sat - 16) * WALK)) { scene.remove(b.o); gone.splice(gone.indexOf(b), 1); continue } b.o.pose('walk', now) }
    }
    carry(booth, b.o, b.cup, age); b.cup.fill(Math.max(0.12, 1 - age * 0.035), true, true)
  }
}

// ---------- page ----------
const press = (act: string, name: string, on?: boolean) => `<button data-act="${act}" ${on === undefined ? '' : `aria-pressed="${on}"`}>${name}</button>`
function buttons() {
  $('levels').innerHTML = NAMES.map((n, i) => press(`level:${i}`, n, i === level)).join('')
  $('tools').innerHTML = `${press('close', 'Lihat dekat', close)}${press('night', 'Malam', night)}${press('busy', 'Ramai', busy)}<span>Kecepatan melayani</span>${RATES.map(([n], i) => press(`rate:${i}`, n, i === rate)).join('')}<span>Harga Rp${price.toLocaleString('id-ID')}</span>${press('price:-500', '−')}${press('price:500', '+')}${press('stop', stopped ? 'Lanjut' : 'Jeda')}`
}
document.addEventListener('click', (e) => {
  const [act, v] = ((e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act ?? '').split(':')
  if (act === 'level') { level = Number(v); build() }
  if (act === 'night') { night = !night; light() }
  if (act === 'close') { close = !close; look() }
  if (act === 'busy') { busy = !busy; next = Math.min(next, now + 3) }
  if (act === 'rate') { const b = line[0]; if (b?.start != null) b.start = now - ((now - b.start) / service()) * RATES[Number(v)][1]; rate = Number(v) } // the cup in hand goes on from the same point
  if (act === 'price') { price = Math.min(9000, Math.max(2000, price + Number(v))); setPrice(booth, price) }
  if (act === 'stop') stopped = !stopped
  if (act) buttons()
})
$('steps').innerHTML = STEPS.map((s) => `<div>${s}<i></i></div>`).join('')
const size = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix() }
addEventListener('resize', size); size(); build()
let last = performance.now()
renderer.setAnimationLoop(() => {
  const t = performance.now(); dt = stopped ? 0 : Math.min((t - last) / 1000, 0.05); last = t; now += dt
  step(); turn.update(); renderer.render(scene, camera)
  $('money').innerHTML = `<b>Rp${money.toLocaleString('id-ID')}</b><small>${sold} cup terjual</small>`; $('clock').innerHTML = `<b>${time(now)}</b><small>1 jam = 1 menit</small>`
  const b = line[0], p = b?.start == null ? -1 : (now - b.start) / service(), on = p < 0 ? -1 : stepAt(p)
  ;[...$('steps').children].forEach((e, i) => { e.className = i === on ? 'on' : ''; (e.lastElementChild as HTMLElement).style.width = i < on ? '100%' : '0' })
})
