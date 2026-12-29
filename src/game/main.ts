import * as THREE from 'three'
import { toLocal } from '../geo.ts'
import { drag, map } from '../map.ts'
import { drawIcons } from '../storyboard/icons.ts'
import { btn, hide, num, row } from './html.ts'
import { TOP, lakes } from './layers.ts'
import * as M from './model.ts'
import { bar, clock, lasts, pad, rush, stars, type Look, type Tab } from './pad.ts'
import * as G from './shop.ts'
import * as sound from './sound.ts'
import { SPEEDS, dayName, heat, season, strength, type Day } from './weather.ts'
import * as world from './world.ts'
import '../storyboard/storyboard.css'
import './game.css'

const $ = (id: string) => document.getElementById(id)!
const painter = new THREE.WebGLRenderer({ antialias: true, alpha: true })
const icons = drawIcons(painter)
painter.dispose(); painter.forceContextLoss()

// ---------- game state ----------
const KEY = 'es-teh-solo', VERSION = 1
let seed = 0, days: Day[] = [], g: G.Game, s: M.State
function fresh() { seed = Date.now() | 0; days = season(seed); g = G.begin(seed); s = M.run(M.start(), days, G.START) }
function save() { try { if (!intro && !g.over) localStorage.setItem(KEY, JSON.stringify({ v: VERSION, seed, g, s, pace })) } catch { /* no storage: only the next visit starts new */ } }
function load() {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (o?.v !== VERSION) return false
    ;({ seed, g, s } = o); G.mend(g); pace = o.pace ?? 1; days = season(seed)
    return true
  } catch { return false }
}
let intro = true, pace = 1
const old = load()
if (!old) fresh()
let running = false, choosing = false, chosen: number | null = null, close = false
const look: Look = { tab: 'news', spot: 0, cart: { supplier: 1, items: { teh: 0, gula: 0, es: 0, cup: 0 } }, sure: '' }
let ahead: M.Outlook[] = [], aheadAt = -1, message = '', messageUntil = 0
const sold = new Map<number, number>(), lost = new Map<number, number>() // sales, and people who gave up, that were already shown
const tablet = $('pad') as HTMLDialogElement
const tell = (text: string, seconds = 4) => { message = text; messageUntil = performance.now() + seconds * 1000 }
const depth = (k: string) => M.depth(s, k)
function step() { G.tick(g, days, depth); if (g.t % M.DT === 0) M.step(s, days) }

// ---------- interface ----------
/** Update a part in place, so a button never vanishes under the pointer. */
function sync(a: Node, b: Node) {
  if (a instanceof Element && b instanceof Element) {
    for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name)
    for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value)
  }
  if (a.childNodes.length !== b.childNodes.length || [...a.childNodes].some((c, i) => c.nodeName !== b.childNodes[i].nodeName)) (a as Element).replaceChildren(...b.childNodes)
  else a.childNodes.forEach((c, i) => { if (c.nodeType === 3) { if (c.nodeValue !== b.childNodes[i].nodeValue) c.nodeValue = b.childNodes[i].nodeValue } else sync(c, b.childNodes[i]) })
}
function fill(id: string, html: string) { const t = $(id).cloneNode() as HTMLElement; t.innerHTML = html; sync($(id), t) }

const LAYERS: [world.Layer, string, string][] = [['buildings', 'Bangunan', '#c8714f'], ['roads', 'Jalan', '#8b8f94'], ['terrain', 'Tinggi tanah', 'linear-gradient(90deg,#2b529e,#409e94,#edd97a,#a85c33)'], ['rivers', 'Sungai', '#7f9fb0'], ['reservoirs', 'Waduk dan kanal', '#00adad'], ['flow', 'Arah aliran air', '#9fe8ff'], ['flood', 'Area banjir', '#2f7de0'], ['ground', 'Dasar peta', '#66743a']]
function layers() {
  if (!choosing) return btn('layers', 'Lapisan peta', 'key blue')
  const key = (color: string, text: string) => `<span><i style="background:${color}"></i>${text}</span>`
  return `<div class="list"><h2>Lapisan peta</h2>${hide('layers', 'lapisan peta')}${LAYERS.map(([id, name, color]) => `<button class="layer" aria-pressed="${world.shown[id]}" data-act="layer:${id}"><i style="background:${color}"></i><span>${name}</span><b>${world.shown[id] ? 'Tampil' : 'Sembunyi'}</b></button>`).join('')}${world.shown.terrain ? `<small class="keys"><span>0 m</span><i class="ramp"></i><span>${TOP} m ke atas</span></small>` : ''}${world.shown.flow ? `<small class="keys">${key('#9fe8ff', 'Sungai')}${key('#ffd23d', 'Dibuang')}${key('#ff4a30', 'Meluap')}</small>` : ''}</div>`
}
const few = (v: number) => (Math.abs(v) >= 1e6 ? `Rp${num(v / 1e6, 1)} jt` : `Rp${num(v / 1000)} rb`)
/** The card of the chosen place: what it offers, or how the booth there is doing. */
function card() {
  if (chosen === null || intro) return ''
  const q = G.SPOTS[chosen], b = G.boothAt(g, chosen), hour = Math.floor(g.t / 3600) % 24, top = `<h2>${q.name}</h2>${b ? btn(`shut:${chosen}`, b.closed ? 'Buka toko' : 'Tutup toko', `mini shop${b.closed ? ' open' : ''}`) : ''}${hide('close', 'kartu')}`
  const crowd = `<small>Jam ramai</small>${rush(q.kind, hour)}`
  if (!b) return `${top}${row('Jenis tempat', q.kind[0].toUpperCase() + q.kind.slice(1))}${row('Sewa per bulan', G.rp(q.rent))}${row('Tanah', q.low ? 'Rendah, bisa banjir' : 'Aman dari banjir', q.low ? 'bad' : '')}${row('Untuk dine-in', q.dine ? 'Cukup luas' : 'Terlalu kecil')}${crowd}
    ${row('Paket booth kecil', G.rp(G.LEVELS[0].price))}${row('Bayar sekarang', G.rp(G.LEVELS[0].price + q.rent))}<small>Paket berisi booth, alat, dan bahan untuk 100 cup.${g.booths.length ? ' Booth ini butuh karyawan.' : ''}</small>${btn(`open:${chosen}`, 'Buka booth di sini', 'key')}`
  const why = G.problem(g, b), waiting = G.queue(b), each = G.serving(g, b), room = G.LEVELS[b.level].room
  return `${top}${row(G.LEVELS[b.level].name, why || (G.openHour(g.t) ? (waiting ? `${waiting} orang antre` : 'Menunggu pembeli') : `Buka pukul ${G.opens(b)}`), why && why !== G.RESTING ? 'bad' : '')}${row('Hari ini', `${num(b.today.cups)} cup, ${few(b.today.sales)}`)}${row('Penilaian', stars(b.rating))}${row('Waktu melayani', `${lasts(each)} per cup`)}${row('Pergi karena antre', `${num(b.today.left)} orang`, b.today.left > Math.max(4, b.today.cups * 0.08) ? 'bad' : '')}
    ${G.ITEMS.map((k) => `<div class="have"><span>${k}</span>${bar(b.stock[k] / Math.min(room, 200), b.stock[k] < 25 ? 'low' : 'water')}<b>${num(Math.floor(b.stock[k]))}</b></div>`).join('')}
    <div class="step"><span>Harga</span>${btn(`price:${b.spot}:-500`, '−', 'mini')}<b>${G.rp(b.price)}</b>${btn(`price:${b.spot}:500`, '+', 'mini')}</div>${crowd}
    <div class="acts">${btn('go:stock', 'Pesan bahan', 'mini')}${btn('go:promo', 'Promosi', 'mini')}${btn('go:booth', 'Atur booth', 'mini')}</div>`
}
function guide() {
  if (intro || g.over) return ''
  if (!g.booths.length) return chosen === null ? 'Pilih tempat di peta. Lihat sewa dan jam ramainya.' : 'Bandingkan beberapa tempat sebelum membuka booth.'
  if (!running) return 'Tekan Mulai untuk menjalankan waktu.'
  if (G.stuck(g) && !g.debt) return 'Uang dan bahan habis. Buka iPad, Keuangan, untuk meminjam.'
  const goal = G.GOALS.find(([id]) => !g.goals.includes(id))
  return goal ? `Tujuan: ${goal[1]}` : ''
}
function draw() {
  const rain = M.rainAt(days, g.t), hot = heat(days, g.t), news = g.news.filter((n) => !n.seen).length, day = Math.floor(g.t / 86400), night = !G.openHour(g.t), today = G.profit(g.book[g.book.length - 1])
  const chip = (icon: string, value: string, label: string) => `<div class="chip"><img src="${icons[icon]}" alt=""><div><b>${value}</b><small>${label}</small></div></div>`
  if (tablet.open) {
    if (look.tab === 'sky' && (aheadAt < 0 || g.t - aheadAt >= 6 * 3600 || g.t < aheadAt)) { ahead = M.outlook(s, days); aheadAt = g.t } // a new forecast every six hours
    const says = $('screen').querySelector('.answer')?.textContent ?? ''
    fill('screen', pad(g, look, ahead, days))
    $('screen').querySelector('.answer')!.textContent = performance.now() < messageUntil ? message : says && ''
  }
  $('badge').textContent = String(news); $('badge').hidden = !news; $('ipad').setAttribute('aria-label', `iPad, ${news} laporan baru`); $('ipad').classList.toggle('aside', choosing)
  fill('top', `${chip('coin', G.rp(g.money), `Hari ini ${today < 0 ? '−' : '+'}${few(Math.abs(today))}`)}${chip('calendar', `${dayName(day)}, ${clock(g.t)}`, `Hari ke-${day + 1}`)}${chip(rain > 0 ? 'cloud' : g.t % 86400 < 5.8 * 3600 || g.t % 86400 > 18.2 * 3600 ? 'moon' : 'sun', `${num(hot)}°C`, strength(rain) || (hot >= 32 ? 'Panas' : 'Cerah'))}`)
  fill('speed', `<div class="set" role="group" aria-label="Kecepatan waktu"><span>1 jam =</span>${['1 jam', '1 menit', '1 detik'].map((v, i) => `<button class="mode" aria-pressed="${pace === i}" data-act="pace:${i}">${v}</button>`).join('')}</div>${btn('run', running ? 'Jeda' : 'Mulai', 'key blue')}${night && g.booths.length ? btn('sleep', 'Lewati malam', 'key blue') : ''}${btn('sound', sound.audible() ? 'Suara nyala' : 'Suara mati', 'mini')}${close ? btn('map', 'Kembali ke peta', 'key blue') : ''}`)
  fill('card', card())
  const tip = guide(); fill('guide', tip && !tablet.open ? `<span>${tip}</span>` : '')
  fill('layers', layers())
  fill('hand', `<button class="mode" aria-pressed="${drag.hand}" data-act="hand:on">Geser peta</button><button class="mode" aria-pressed="${!drag.hand}" data-act="hand:off">Putar peta</button>`)
  document.body.classList.toggle('grab', drag.hand)
  $('names').hidden = !world.shown.reservoirs || !intro
  fill('tags', G.SPOTS.map((q, i) => { const b = G.boothAt(g, i), state = b ? G.problem(g, b) : '', why = b && ((state !== G.RESTING && state) || (G.portions(b) < 25 ? 'stok sedikit' : '')); return `<button ${world.isNear() && i !== chosen ? 'hidden' : ''} class="spot ${b ? 'own' : ''} ${why ? 'bad' : ''} ${i === chosen ? 'on' : ''}" data-act="spot:${i}" aria-label="${q.name}, ${b ? why || 'booth Anda' : `sewa ${G.rp(q.rent)}`}">${b ? `<img src="${icons.booth}" alt="" draggable="false">${num(b.today.cups)} cup${why ? ' !' : ''}` : few(q.rent)}<span class="name">${q.name}</span></button>` }).join(''))
  $('say').textContent = !tablet.open && performance.now() < messageUntil ? message : ''
}
/** A word that rises from a booth and fades. */
function pop(spot: number, text: string, tone = '') {
  const e = document.createElement('div')
  e.className = tone
  e.dataset.spot = String(spot); e.innerHTML = `<span>${text}</span>`
  e.addEventListener('animationend', () => e.remove())
  $('pops').append(e)
}
function hello() {
  fill('over', `<div class="win"><h2>Es Teh Solo</h2><p>Anda punya modal <b>${G.rp(G.MONEY)}</b> untuk memulai usaha es teh di Cengkareng.</p><ul><li><img src="${icons.booth}" alt=""><span>Pilih tempat, beli paket booth, dan tentukan harga.</span></li><li><img src="${icons.cup}" alt=""><span>Pembeli datang mengikuti jam, cuaca, harga, dan rasa. Jaga bahan dan mutunya.</span></li><li><img src="${icons.coin}" alt=""><span>Untung? Pekerjakan orang, besarkan booth, dan buka tempat baru.</span></li></ul>${old ? `${btn('begin', `Lanjutkan, ${dayName(Math.floor(g.t / 86400))}`, 'key big')} ${btn('new', look.sure === 'new' ? 'Yakin? Semua akan hilang' : 'Mulai baru', 'key blue')}` : btn('begin', 'Mulai usaha', 'key big')}</div>`)
}
function finish() {
  running = false; if (tablet.open) tablet.close()
  try { localStorage.removeItem(KEY) } catch { /* nothing was saved */ }
  sound.play('bad')
  fill('over', `<div class="win lose"><h2>Usaha bangkrut</h2><p>Uang habis dan booth tidak bisa berjualan lagi.</p><p>Anda bertahan <b>${Math.floor(g.t / 86400) + 1} hari</b> dan menjual <b>${num(g.book.reduce((a, p) => a + p.cups, 0))} cup</b>.</p>${btn('new', 'Mulai lagi', 'key big')}</div>`)
}

// ---------- what the buttons do ----------
const at = (v: string) => G.boothAt(g, Number(v))
/** The booth the iPad pages are about. */
const mine = () => G.boothAt(g, look.spot) ?? g.booths[0]
/** Say why something was refused, or what happened. */
const answer = (no: string, yes: string) => { tell(no || yes); sound.play(no ? 'bad' : 'good') }
const empty = () => { look.cart.items = { teh: 0, gula: 0, es: 0, cup: 0 } }
function reset() { fresh(); intro = false; running = false; chosen = null; close = false; look.tab = 'news'; empty(); sold.clear(); lost.clear(); aheadAt = -1; fill('over', ''); if (tablet.open) tablet.close(); world.overview(); save() }
const ACTS: Record<string, (...v: string[]) => void> = {
  begin: () => { intro = false; fill('over', ''); running = g.booths.length > 0 },
  new: () => { if ((old && intro) || !g.over) { if (look.sure !== 'new') { look.sure = 'new'; if (intro) hello(); return } } look.sure = ''; reset() },
  spot: (v) => { chosen = Number(v); look.spot = chosen; close = true; world.visit(chosen) },
  close: () => { chosen = null }, map: () => { close = false; chosen = null; world.overview() },
  open: (v) => { const no = G.open(g, Number(v)); answer(no, `Booth di ${G.SPOTS[+v].name} siap berjualan.`); if (!no) { look.spot = Number(v); save() } },
  run: () => { if (!g.booths.length && !running) tell('Buka booth pertama dulu, supaya waktu tidak terbuang.'); else running = !running },
  pace: (v) => { pace = Number(v) }, sound: () => sound.mute(sound.audible()),
  sleep: () => { do step(); while (!g.over && (g.t / 3600) % 24 !== 6.5); tell('Selamat pagi. Booth buka pukul 07.00.'); if (g.over) finish(); else save() },
  price: (v, by) => { const b = at(v); if (b) G.setPrice(b, b.price + Number(by)) },
  go: (v) => { look.spot = chosen!; look.tab = v as Tab; tablet.showModal() },
  see: (v) => { tablet.close(); ACTS.spot(v) },
  pad: () => { if (tablet.open) tablet.close(); else { if (g.news.some((n) => !n.seen)) look.tab = 'news'; tablet.showModal() } },
  tab: (v) => { read(); look.tab = v as Tab; look.sure = ''; $('screen').querySelector('section')!.scrollTop = 0 }, pick: (v) => { look.spot = Number(v); look.sure = ''; empty() },
  shut: (v) => { const b = at(v); if (b) { b.closed = !b.closed; tell(b.closed ? 'Toko ditutup sampai Anda membukanya lagi.' : G.openHour(g.t) ? 'Toko dibuka.' : `Toko akan buka pukul ${G.opens(b)}.`); save() } }, me: (v) => { g.me = Number(v); tell(`Anda sekarang menjaga ${G.SPOTS[+v].name}.`) },
  hire: (v) => { const b = at(v); if (b) answer(G.hire(g, b), b.hired ? 'Karyawan mulai bekerja.' : 'Karyawan berhenti.') },
  fix: (v, tool, all) => { const b = at(v); if (b) answer(G.fix(g, b, Number(tool), all === '1'), all === '1' ? 'Alat baru dibeli.' : 'Alat sedang diperbaiki.') },
  equip: (v, i) => { const b = at(v); if (b) answer(G.equip(g, b, Number(i)), `${G.GEAR[+i].name} dipasang.`) },
  keeper: (v) => { const b = at(v); if (b) answer(G.automate(g, b), 'Buka tutup otomatis dipasang.') },
  hours: (v, which, by) => { const b = at(v); if (b) G.setHours(b, which as 'open' | 'close', Number(by)) },
  ice: (v) => { const b = mine(), h = Number(v); b.ice = b.ice.includes(h) ? b.ice.filter((x) => x !== h) : [...b.ice, h].sort((x, y) => x - y) },
  upgrade: (v) => { const b = at(v); if (b) answer(G.upgrade(g, b), 'Booth dibangun dan buka lagi besok.') },
  sell: (v) => { if (look.sure !== `sell:${v}`) { look.sure = `sell:${v}`; return } look.sure = ''; const b = at(v); if (b) { G.sell(g, b); chosen = null; tell('Booth dijual.') } },
  supplier: (v) => { look.cart.supplier = Number(v); const least = G.SUPPLIERS[+v].least; for (const k of G.ITEMS) if (look.cart.items[k]) look.cart.items[k] = Math.max(least, look.cart.items[k]) },
  add: (k, by) => { const now = look.cart.items[k as G.Item], least = G.SUPPLIERS[look.cart.supplier].least, next = now + Number(by); look.cart.items[k as G.Item] = next < least ? (Number(by) > 0 ? least : 0) : next },
  fill: (v) => { look.cart.items = G.needs(mine(), look.cart.supplier, Number(v)) },
  order: () => { const had = mine().orders.length, no = G.order(g, mine(), look.cart.supplier, look.cart.items); answer(no, `Dipesan. Datang mulai pukul ${clock(Math.min(...mine().orders.slice(had).map((o) => o.at)))}.`); if (!no) empty() },
  auto: (v) => { mine().auto = Number(v) ? { supplier: look.cart.supplier, amount: Number(v) } : null },
  promo: (v) => { const no = G.promote(g, mine(), Number(v)); answer(no, no ? '' : g.news[0].title) }, borrow: () => answer(G.borrow(g), 'Pinjaman diterima.'),
  hand: (v) => { drag.hand = v === 'on' }, layers: () => { choosing = !choosing }, layer: (v) => world.show(v as world.Layer, !world.shown[v as world.Layer]),
}
const read = () => { if (look.tab === 'news') for (const n of g.news) n.seen = true }
$('hud').addEventListener('click', (e) => {
  if (e.target === tablet) tablet.close() // a click beside the iPad
  const [what, ...values] = ((e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act ?? '').split(':')
  if (!what) return
  sound.wake(); ACTS[what](...values); draw()
})
tablet.addEventListener('close', () => { read(); look.sure = ''; draw() })
document.addEventListener('visibilitychange', () => { if (document.hidden) save() })
addEventListener('pagehide', save)

drag.hand = true
// Rivers carry no labels: point at one to read its name.
map.on('mousemove', (e) => {
  const k = e.originalEvent.buttons ? null : world.riverAt(toLocal(e.lngLat.toArray())), box = $('hud').getBoundingClientRect()
  fill('tip', k ? `<b>${k}</b>${k in M.RIVERS ? ` ${num((s.level[k] / M.RIVERS[k].bank) * 100)}% penuh` : ''}` : '')
  $('tip').style.translate = `calc(${e.originalEvent.clientX - box.left}px - 50%) calc(${e.originalEvent.clientY - box.top}px - 160%)`
})
map.on('mouseout', () => fill('tip', ''))

/** Labels float above the sign of the booth. */
const tall = (p: THREE.Vector3, i: number) => { const b = G.boothAt(g, i); return b && b.level && b.until <= g.t ? p.clone().setZ(p.z + b.level * 1.1) : p }
const POLES = G.SPOTS.map((_, i) => world.spotAt(i))
map.on('load', () => {
  $('names').innerHTML = lakes.map((l) => `<span>${l.name}</span>`).join('')
  world.open(animate, (project) => {
    const box = $('hud').getBoundingClientRect(), put = (el: HTMLElement | undefined, p: THREE.Vector3) => { const q = el && project(p); if (el) { el.style.visibility = q ? '' : 'hidden'; if (q) el.style.translate = `calc(${q[0] - box.left}px - 50%) calc(${q[1] - box.top}px - 100%)` } }
    lakes.forEach((l, i) => put($('names').children[i] as HTMLElement, l.at))
    const near = world.isNear()
    POLES.forEach((p, i) => { const el = $('tags').children[i] as HTMLElement; el.hidden = near && i !== chosen; if (!el.hidden) put(el, tall(p, i)) })
    for (const e of $('pops').children) { const i = Number((e as HTMLElement).dataset.spot); put(e as HTMLElement, tall(POLES[i], i)) }
  })
  world.guide(s); draw(); hello()
})

let last = performance.now(), drawn = 0, shown = 0, wait = 0, owed = 0, hour = Math.floor(g!.t / 3600)
function animate() {
  const time = performance.now(), dt = Math.min((time - last) / 1000, 0.1)
  last = time
  if (running) {
    const before = g.news[0]
    for (owed = Math.min(owed + dt * SPEEDS[pace], 600); owed >= G.DT && !g.over; owed -= G.DT) step()
    if (g.news[0] !== before) { const n = g.news[0]; if (n.tone === 'bad') { tell(`${n.title}. ${n.text}`, 6); sound.play('bad') } else if (n.title.startsWith('Tujuan')) { tell(n.title, 6); sound.play('win') } }
    if (Math.floor(g.t / 3600) !== hour) { hour = Math.floor(g.t / 3600); save(); if (hour % 6 === 0) world.guide(s) }
    if (g.over) finish()
  }
  const rain = M.rainAt(days, g.t)
  if (time - drawn > 200) { drawn = time; draw(); world.weather(s, running ? rain : 0); world.flood(s); sound.mood(running ? rain : 0) }
  if (pace < 2 || time - shown > 1000) { // at once, or the sales of the last second together when the clock is fast
    shown = time
    for (const b of g.booths) { const all = b.cups, more = all - (sold.get(b.spot) ?? all); sold.set(b.spot, all); if (more > 0 && !tablet.open) { pop(b.spot, `+${G.rp(more * b.price)}`); if (b.spot === chosen || !close) sound.play('cash'); if (b.spot === chosen) draw() }
      const left = b.today.left - (lost.get(b.spot) ?? b.today.left); lost.set(b.spot, b.today.left); if (left > 0 && b.spot === chosen && !tablet.open) pop(b.spot, left > 1 ? `${left} orang pergi` : 'Antre terlalu lama', 'bad') }
  }
  world.move(time / 1000, running ? dt : 0, s, g, { now: g.t + owed, speed: SPEEDS[pace] })
  // Far away in dry weather, 15 pictures a second are enough. Moving the map still draws at full speed.
  if ((running && rain > 0) || !world.calm()) map.triggerRepaint()
  else wait ||= window.setTimeout(() => { wait = 0; map.triggerRepaint() }, 66)
}
