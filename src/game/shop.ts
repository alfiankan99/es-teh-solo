import * as M from './model.ts'
import spots from './spots.json' with { type: 'json' }
import { heat, roll, weekend, type Day } from './weather.ts'

// The rules of the business, without any drawing. Money is in rupiah, time in game seconds.
// SOURCED (IDN Times, Kitalulus, Mojok): a small franchise package costs Rp3.8 to 4.9 million, a cup sells for Rp3,000 to 5,000,
// the ingredients of a cup cost about Rp1,400 to 1,500, and a booth sells about 50 to 150 cups a day.
// ESTIMATED: everything else (rents, wages, tools, promotion, and how strongly buyers react), tuned with simulated players.

export interface Spot { name: string; kind: string; buyers: number; rent: number; at: number[]; out: number[]; dine: boolean; low: (string | number)[] | null }
export const SPOTS = spots as Spot[]
export const MONEY = 5e6, OPEN = 7, CLOSE = 21, LOAN = 1e6, OWED = 1.1e6, SHARE = 0.2 // the loan with its interest, and the share of sales that pays it back
export const ITEMS = ['teh', 'gula', 'es', 'cup'] as const
export type Item = (typeof ITEMS)[number]
export type Stock = Record<Item, number>
/** Rp for one portion at a normal supplier, and how much each counts in the taste. */
export const COST: Stock = { teh: 280, gula: 400, es: 330, cup: 440 }
const TASTE: Stock = { teh: 0.42, gula: 0.25, es: 0.18, cup: 0.15 }
export const SUPPLIERS = [
  { name: 'Pasar tradisional', price: 0.8, quality: [0.32, 0.6], least: 25, fee: 10000, hours: 1, note: 'Murah, mutu tidak tentu' },
  { name: 'Agen grosir', price: 1, quality: [0.64, 0.76], least: 50, fee: 15000, hours: 2, note: 'Mutu standar' },
  { name: 'Pemasok premium', price: 1.32, quality: [0.88, 0.98], least: 100, fee: 25000, hours: 4, note: 'Mutu tinggi, datang lebih lama' },
]
/** seconds to make a cup alone · buyers drawn in · price buyers find normal · portions it stores · share of buyers lost in hard rain · ice that melts in an hour · wage a day · how much longer people like to wait here · rent compared with a small booth, for the bigger space */
export const LEVELS = [
  { name: 'Booth kecil', price: 3.5e6, time: 180, pull: 1, normal: 4000, room: 300, rain: 0.75, melt: 0.09, wage: 75000, calm: 1, rent: 1 },
  { name: 'Booth sedang', price: 9e6, time: 100, pull: 1.75, normal: 4400, room: 800, rain: 0.5, melt: 0.01, wage: 95000, calm: 1.2, rent: 1.5 },
  { name: 'Dine-in', price: 35e6, time: 62, pull: 2.7, normal: 6000, room: 2000, rain: 0.25, melt: 0.005, wage: 130000, calm: 1.6, rent: 5 },
]
export const TOOLS = [
  { name: 'Mesin sealer', price: 650000, repair: 90000, life: 7000, broken: 'Melayani jadi dua kali lebih lambat.' },
  { name: 'Dispenser teh', price: 450000, repair: 70000, life: 8000, broken: 'Booth tidak bisa berjualan.' },
  { name: 'Kotak es', price: 300000, repair: 50000, life: 9000, broken: 'Es cepat mencair.' },
]
/** Bought once for a booth. `time`: what is left of the serving time. */
export const GEAR = [
  { name: 'Rak cup dan sendok takar', price: 200000, time: 0.9, note: 'Cup dan es lebih cepat diambil' },
  { name: 'Keran teh besar', price: 450000, time: 0.85, note: 'Teh mengalir lebih deras' },
  { name: 'Sealer otomatis', price: 850000, time: 0.75, note: 'Menyegel tanpa menarik tuas' },
]
/** Opens and closes the booth at the chosen hours, and closes it while something is sold out. */
export const KEEPER = 1e6
export const RESTING = 'Tutup otomatis'
export const ICE_HOURS = [6, 9, 12, 15, 18]
const TEAM = 0.58 // serving time left when two people work
export const DT = 5 // game seconds in one step of the shops, a part of M.DT
export const WALK = 240 // game seconds a buyer is on the way, so the street can show them coming
export const PROMOS = [
  { name: 'Status dan story', price: 15000, from: 0.08, to: 0.22, flop: 0.05, days: 2 },
  { name: 'Video pendek', price: 75000, from: 0.15, to: 0.95, flop: 0.25, days: 4 },
  { name: 'Akun kuliner', price: 400000, from: 0.25, to: 1.2, flop: 0.15, days: 10 },
]
/** Buyers by hour from 07 to 20, on weekend days compared with weekdays, and how much they care about the price. */
export const KINDS: Record<string, { hours: number[]; weekend: number; care: number }> = {
  stasiun: { hours: [9, 7, 4, 3, 4, 6, 6, 5, 6, 9, 13, 14, 9, 5], weekend: 0.7, care: 1.5 },
  pasar: { hours: [11, 12, 11, 10, 9, 8, 6, 5, 6, 7, 6, 4, 3, 2], weekend: 1.25, care: 2 },
  sekolah: { hours: [7, 3, 8, 6, 4, 14, 17, 14, 11, 8, 4, 2, 1, 1], weekend: 0.2, care: 2.1 },
  kampus: { hours: [3, 5, 7, 8, 11, 14, 12, 9, 9, 8, 6, 4, 3, 1], weekend: 0.35, care: 1.6 },
  'rumah sakit': { hours: [5, 7, 9, 10, 10, 11, 9, 8, 7, 7, 7, 5, 3, 2], weekend: 0.85, care: 1.2 },
  mal: { hours: [1, 1, 3, 6, 8, 10, 10, 9, 9, 10, 11, 10, 8, 4], weekend: 1.6, care: 1.1 },
  kantor: { hours: [6, 8, 10, 11, 11, 15, 12, 9, 7, 6, 3, 1, 1, 0], weekend: 0.25, care: 1.3 },
  olahraga: { hours: [9, 9, 6, 4, 3, 3, 3, 5, 10, 15, 14, 9, 6, 4], weekend: 1.9, care: 1.6 },
  perumahan: { hours: [3, 4, 5, 7, 8, 9, 9, 9, 10, 11, 10, 7, 5, 3], weekend: 1.3, care: 1.8 },
  pabrik: { hours: [10, 4, 4, 5, 9, 18, 8, 5, 5, 14, 10, 4, 2, 2], weekend: 0.35, care: 1.9 },
}

export interface Tool { wear: number; broken: boolean; done: number } // `done`: when a repair is finished
export interface Order { supplier: number; items: Stock; quality: number; at: number; daily?: boolean }
/** `at`: reaches the booth. `until`: when their patience ends, 0 while they are still on the way. */
export interface Buyer { id: number; at: number; until: number }
export interface Booth {
  spot: number; level: number; price: number; closed: boolean; stock: Stock; quality: Stock; tools: Tool[]; hired: boolean
  rating: number; line: Buyer[]; seen: number; cup: { from: number; to: number } | null /* being made for line[0] */; gear: boolean[]; keeper: { open: number; close: number } | null; ice: number[] /* hours at which ice is brought; none: with the rest */; orders: Order[]; auto: { supplier: number; amount: number } | null
  promos: { kind: number; boost: number; from: number; until: number }[]; tired: number[]
  rentDue: number; until: number /* rebuilding until then */; flooded: boolean; empty: boolean; spent: number
  today: { cups: number; lost: number; left: number /* part of `lost`: waited too long */; sales: number }; cups: number
}
export const LINES = ['jual', 'bahan', 'gaji', 'sewa', 'promosi', 'alat', 'booth', 'pinjaman'] as const
export type Line = (typeof LINES)[number]
export type Page = Record<Line, number> & { cups: number; lost: number; left: number }
export interface News { t: number; title: string; text: string; tone: 'ok' | 'warn' | 'bad' | ''; spot?: number; seen?: boolean }
export interface Game { t: number; random: number; money: number; booths: Booth[]; me: number; debt: number; book: Page[]; news: News[]; goals: string[]; over: boolean }

const page = (): Page => ({ jual: 0, bahan: 0, gaji: 0, sewa: 0, promosi: 0, alat: 0, booth: 0, pinjaman: 0, cups: 0, lost: 0, left: 0 })
const all = (v: number): Stock => ({ teh: v, gula: v, es: v, cup: v })
export const START = 6 * 3600
export const begin = (seed: number): Game => ({ t: START, random: seed | 0, money: MONEY, booths: [], me: -1, debt: 0, book: [page()], news: [], goals: [], over: false })

export const rp = (v: number) => `${v < 0 ? '-' : ''}Rp${Math.abs(Math.round(v)).toLocaleString('id-ID')}`
export const nameOf = (b: Booth) => SPOTS[b.spot].name
export const boothAt = (g: Game, spot: number) => g.booths.find((b) => b.spot === spot)
const between = (g: Game, a: number, b: number) => a + (b - a) * roll(g)
export function tell(g: Game, title: string, text: string, tone: News['tone'] = '', spot?: number) { g.news.unshift({ t: g.t, title, text, tone, spot }); g.news.length = Math.min(g.news.length, 60) }
function pay(g: Game, line: Line, amount: number) { g.money += amount; g.book[g.book.length - 1][line] += amount }

// ---------- what a booth is like now ----------
export const staffed = (g: Game, b: Booth) => b.hired || g.me === b.spot
/** Portions that can still be sold: the scarcest ingredient decides. */
export const portions = (b: Booth) => Math.floor(Math.min(...ITEMS.map((k) => b.stock[k])))
export const quality = (b: Booth) => ITEMS.reduce((a, k) => a + TASTE[k] * b.quality[k], 0)
export const openHour = (t: number) => { const h = (t / 3600) % 24; return h >= OPEN && h < CLOSE }
const within = ({ open, close }: { open: number; close: number }, t: number) => { const h = (t / 3600) % 24; return h >= open && h < close }
/** The hour a closed booth opens again, as shown on the sign. */
export const opens = (b: Booth) => `${String(b.keeper?.open ?? OPEN).padStart(2, '0')}.00`
/** Why the booth is not selling, or ''. */
export function problem(g: Game, b: Booth): string {
  if (b.until > g.t) return 'Sedang dibangun'
  if (b.flooded) return 'Kebanjiran'
  if (b.closed) return 'Ditutup'
  if (b.keeper && openHour(g.t) && !within(b.keeper, g.t)) return RESTING
  if (!staffed(g, b)) return 'Tidak ada penjaga'
  if (b.tools[1].broken) return b.tools[1].done ? 'Dispenser diperbaiki' : 'Dispenser rusak'
  if (portions(b) < 1) return 'Bahan habis'
  return ''
}
/** Seconds to make and hand over one cup. */
export const serving = (g: Game, b: Booth, two = b.hired && g.me === b.spot) => LEVELS[b.level].time * (two ? TEAM : 1) * GEAR.reduce((a, q, i) => a * (b.gear[i] ? q.time : 1), 1) * (b.tools[0].broken ? 2 : 1)
/** People standing in line, without those still on their way. */
export const queue = (b: Booth) => b.line.filter((v) => v.until).length
/** The moment of a sale falls on a step, so the picture and the money change together. */
export const onStep = (t: number) => Math.ceil(t / DT) * DT
/** Fill in what a game saved by an older version does not have. */
export function mend(g: Game) {
  for (const p of g.book) p.left ??= 0
  for (const b of g.booths) { b.line ??= []; b.seen ??= 0; b.cup ??= null; b.gear ??= GEAR.map(() => false); b.keeper ??= null; b.ice ??= []; b.today.left ??= 0 }
  return g
}
export const boost = (g: Game, b: Booth) => b.promos.reduce((a, p) => a + p.boost * Math.max(0, (p.until - g.t) / (p.until - p.from)), 0)
/** Buyers an hour who want tea here now. */
export function demand(g: Game, b: Booth, days: Day[]) {
  const spot = SPOTS[b.spot], kind = KINDS[spot.kind], level = LEVELS[b.level], hour = (g.t / 3600) % 24
  if (!openHour(g.t)) return 0
  const whole = kind.hours.reduce((a, v) => a + v, 0), busy = kind.hours[Math.floor(hour) - OPEN] / whole
  const rain = M.rainAt(days, g.t), wet = 1 - level.rain * Math.min(1, rain / 10), warm = Math.min(1.5, Math.max(0.6, 1 + (heat(days, g.t) - 30) * 0.07))
  return spot.buyers * busy * (weekend(Math.floor(g.t / 86400)) ? kind.weekend : 1) * wet * warm * level.pull * (level.normal / b.price) ** kind.care * (b.rating / 4) ** 1.5 * (1 + boost(g, b))
}
/** Water at the booth in m. `depth` gives the depth at the lowest street of a district. */
export const wetAt = (spot: Spot, depth: (district: string) => number) => (spot.low ? Math.max(0, depth(spot.low[0] as string) - (spot.low[1] as number) * M.DISTRICTS[spot.low[0]].relief) : 0)

// ---------- one step ----------
function vote(b: Booth, stars: number, weight = 1) { b.rating = Math.min(5, Math.max(1, b.rating + (stars - b.rating) * 0.004 * weight)) }
/** Stars of a buyer who was served: taste, and whether the price is fair for that taste. */
const verdict = (b: Booth, waited: number) => { const q = quality(b), fair = LEVELS[b.level].normal * (0.75 + 0.45 * q); return Math.max(1, 1 + 4.2 * q - Math.max(0, (b.price - fair) / LEVELS[b.level].normal) * 2.5 - Math.min(1.2, waited / 750)) }
const lack = (b: Booth) => ITEMS.filter((k) => b.stock[k] < 1)
const cheapest = (b: Booth) => SUPPLIERS[0].fee + lack(b).reduce((a, k) => a + COST[k] * SUPPLIERS[0].price * SUPPLIERS[0].least, 0)

function sale(g: Game, b: Booth, book: Page) {
  const v = b.line.shift()!
  b.cups++; b.today.cups++; b.today.sales += b.price; book.cups++
  for (const k of ITEMS) b.stock[k] = Math.max(0, b.stock[k] - 1)
  pay(g, 'jual', b.price); vote(b, verdict(b, b.cup!.from - v.at))
  if (g.debt) { const part = Math.min(g.debt, Math.round(b.price * SHARE)); g.debt -= part; pay(g, 'pinjaman', -part); if (!g.debt) tell(g, 'Pinjaman lunas', 'Semua hasil jualan sekarang milik Anda.', 'ok') }
  b.tools.forEach((q, i) => {
    if (q.broken) return
    q.wear = Math.min(1, q.wear + 1 / TOOLS[i].life)
    if (roll(g) < 0.00012 + 0.004 * q.wear ** 3) { q.broken = true; tell(g, `${TOOLS[i].name} rusak di ${nameOf(b)}`, TOOLS[i].broken, 'bad', b.spot) }
  })
}
/** Somebody goes home without tea. */
function lose(b: Booth, book: Page, v: Buyer, waited: boolean) { b.line.splice(b.line.indexOf(v), 1); b.today.lost++; book.lost++; if (waited) { b.today.left++; book.left++ } }
function nobody(b: Booth) { b.line = []; b.cup = null }
/** Buyers join the line, lose their patience, and get their cup. */
function serve(g: Game, b: Booth, book: Page, out: boolean) {
  if (b.cup && b.cup.to <= g.t && !out) { const last = b.cup.to; sale(g, b, book); b.cup = null; begun(g, b, last) }
  const time = serving(g, b)
  for (const v of [...b.line]) {
    if (v.at > g.t) continue
    if (out) { lose(b, book, v, false); vote(b, 1.5, 0.5); continue }
    if (!v.until) { // at the booth: is this line worth it?
      const patience = between(g, 120, 600) * LEVELS[b.level].calm
      if (b.line.indexOf(v) * time > patience) { lose(b, book, v, true); vote(b, 2, 0.3); continue }
      v.until = v.at + patience
    }
    if (v.until < g.t && !(b.cup && v === b.line[0])) { lose(b, book, v, true); vote(b, 1.3) }
  }
  if (out) b.cup = null; else if (!b.cup) begun(g, b, g.t)
}
/** Start the next cup, at the moment the last one was ready. */
function begun(g: Game, b: Booth, last: number) {
  const v = b.line[0]
  if (!v?.until || portions(b) < 1 || problem(g, b)) return
  const from = Math.max(last, v.at); b.cup = { from, to: from + serving(g, b) * between(g, 0.85, 1.15) }
}

/** One step of `DT` game seconds. */
export function tick(g: Game, days: Day[], depth: (district: string) => number) {
  if (g.over) return
  const hour = Math.floor(g.t / 3600) % 24, sharp = g.t % 3600 < DT, book = g.book[g.book.length - 1]
  for (const b of g.booths) {
    const level = LEVELS[b.level]
    if (b.until && b.until <= g.t) { b.until = 0; tell(g, `${level.name} siap di ${nameOf(b)}`, 'Booth sudah bisa berjualan.', 'ok', b.spot) }
    // deliveries and repairs
    for (const o of b.orders.filter((o) => o.at <= g.t)) {
      for (const k of ITEMS) if (o.items[k]) { b.quality[k] = (b.quality[k] * b.stock[k] + o.quality * o.items[k]) / (b.stock[k] + o.items[k]); b.stock[k] += o.items[k] }
      b.orders.splice(b.orders.indexOf(o), 1); b.empty = false
      if (!o.daily) tell(g, `Bahan datang di ${nameOf(b)}`, `${SUPPLIERS[o.supplier].name}, mutu ${grade(o.quality).toLowerCase()}.`, 'ok', b.spot)
    }
    b.tools.forEach((q, i) => { if (q.done && q.done <= g.t) { q.done = 0; q.broken = false; tell(g, `${TOOLS[i].name} bisa dipakai lagi`, nameOf(b), 'ok', b.spot) } })
    // flood
    const water = wetAt(SPOTS[b.spot], depth)
    if (!b.flooded && water > 0.1) {
      b.flooded = true; b.stock.es = 0; b.stock.teh *= 0.6; b.stock.gula *= 0.6; b.stock.cup *= 0.8
      for (const q of b.tools) q.wear = Math.min(1, q.wear + 0.2)
      tell(g, `${nameOf(b)} kebanjiran`, 'Booth tutup sampai air surut. Sebagian bahan rusak.', 'bad', b.spot)
    } else if (b.flooded && water < 0.03) { b.flooded = false; tell(g, `Banjir surut di ${nameOf(b)}`, 'Periksa bahan, terutama es.', 'ok', b.spot) }
    b.stock.es *= 1 - ((b.tools[2].broken ? 0.4 : level.melt) * DT) / 3600
    if (b.stock.es < 1) b.stock.es = 0
    // buyers
    const why = problem(g, b)
    if (why === 'Bahan habis' && openHour(g.t) && !b.empty) { b.empty = true; tell(g, `Bahan habis di ${nameOf(b)}`, `Tidak ada ${lack(b).join(', ')}. ${b.keeper ? 'Booth tutup otomatis sampai bahan datang.' : 'Pembeli pulang kecewa.'}`, 'bad', b.spot) }
    const rate = (demand(g, b, days) * DT) / 3600
    if (why && (b.keeper || why !== 'Bahan habis')) nobody(b)
    else {
      let come = 0
      for (let p = Math.exp(-rate), sum = p, r = roll(g); r > sum && come < 30; ) { come++; p *= rate / come; sum += p } // Poisson
      for (; come > 0; come--) b.line.push({ id: b.seen++, at: g.t + WALK, until: 0 })
      serve(g, b, book, !!why)
    }
    if (sharp && hour === 4 && b.auto) { const { supplier, amount } = b.auto, items = needs(b, supplier, amount); if (sum(items)) { const had = b.orders.length, no = order(g, b, supplier, items); if (no) tell(g, `Pesanan harian gagal di ${nameOf(b)}`, no, 'warn', b.spot); else for (const o of b.orders.slice(had)) o.daily = true } }
    if (g.t >= b.rentDue) rent(g, b)
  }
  if (sharp && hour === CLOSE) evening(g)
  g.t += DT
  if (g.t % 86400 < DT) { g.book.push(page()); for (const b of g.booths) { b.today = { cups: 0, lost: 0, left: 0, sales: 0 }; b.tired = b.tired.map((v) => v * 0.85); b.promos = b.promos.filter((p) => p.until > g.t) } }
  if (sharp) { goals(g); if (stuck(g) && (g.debt || g.money + LOAN < SUPPLIERS[0].fee + 40000 || !g.booths.length)) { g.over = true; tell(g, 'Usaha bangkrut', 'Uang habis dan booth tidak bisa berjualan lagi.', 'bad') } }
}
export const rentOf = (b: Booth) => SPOTS[b.spot].rent * LEVELS[b.level].rent
function rent(g: Game, b: Booth) {
  const due = rentOf(b)
  if (g.money >= due) { pay(g, 'sewa', -due); b.rentDue += 30 * 86400; tell(g, `Sewa ${nameOf(b)} dibayar`, `${rp(due)} untuk 30 hari.`, '', b.spot) }
  else if (g.t >= b.rentDue + 3 * 86400) { close(g, b); tell(g, `${nameOf(b)} diambil pemilik tempat`, 'Sewa tidak dibayar selama tiga hari.', 'bad') }
  else if ((g.t - b.rentDue) % 86400 < DT) tell(g, `Sewa ${nameOf(b)} belum dibayar`, `Siapkan ${rp(due)} dalam tiga hari.`, 'bad', b.spot)
}
function evening(g: Game) {
  for (const b of g.booths) {
    nobody(b)
    if (!b.hired) continue
    const wage = LEVELS[b.level].wage
    if (g.money >= wage) pay(g, 'gaji', -wage)
    else { b.hired = false; tell(g, `Karyawan ${nameOf(b)} berhenti`, 'Gajinya tidak dibayar.', 'bad', b.spot) }
  }
  if (g.booths.length) { const p = g.book[g.book.length - 1]; tell(g, `Hasil hari ini: ${p.cups} cup`, `Penjualan ${rp(p.jual)}. ${p.lost ? `${p.lost} pembeli pulang tanpa membeli${p.left ? `, ${p.left} karena antre terlalu lama` : ''}.` : 'Semua pembeli terlayani.'}`, p.lost > p.cups * 0.2 ? 'warn' : 'ok') }
}
/** No booth can sell, nothing is on its way, and there is no money to change that. */
export function stuck(g: Game) {
  if (!g.booths.length) return g.money < LEVELS[0].price + Math.min(...SPOTS.map((s) => s.rent))
  return g.booths.every((b) => {
    if (b.until > g.t || b.orders.length || b.flooded || b.tools[1].done) return false
    if (b.tools[1].broken && g.money < TOOLS[1].repair) return true
    return portions(b) < 1 && g.money < cheapest(b)
  })
}
/** Money made from selling, without the cost of booths and the loan. */
export const profit = (p: Page) => p.jual + p.bahan + p.gaji + p.sewa + p.promosi + p.alat
export const GOALS: [string, string, (g: Game) => boolean][] = [
  ['open', 'Buka booth pertama', (g) => g.booths.length > 0],
  ['100', 'Jual 100 cup', (g) => g.book.reduce((a, p) => a + p.cups, 0) >= 100],
  ['hire', 'Punya karyawan', (g) => g.booths.some((b) => b.hired)],
  ['two', 'Punya 2 booth', (g) => g.booths.length > 1],
  ['mid', 'Punya booth sedang', (g) => g.booths.some((b) => b.level > 0 && b.until <= g.t)],
  ['five', 'Punya 5 booth', (g) => g.booths.length > 4],
  ['dine', 'Buka dine-in', (g) => g.booths.some((b) => b.level > 1 && b.until <= g.t)],
  ['ten', 'Punya 10 booth', (g) => g.booths.length > 9],
]
function goals(g: Game) { for (const [id, name, done] of GOALS) if (!g.goals.includes(id) && done(g)) { g.goals.push(id); tell(g, `Tujuan tercapai: ${name}`, 'Usaha Anda makin besar.', 'ok') } }
export const grade = (q: number) => (q < 0.5 ? 'Rendah' : q < 0.66 ? 'Cukup' : q < 0.82 ? 'Baik' : 'Sangat baik')

// ---------- what the player can do. Every action returns the reason when it is refused, or '' ----------
const short = (g: Game, cost: number) => (g.money < cost ? `Uang kurang ${rp(cost - g.money)}.` : '')
export function open(g: Game, spot: number): string {
  const q = SPOTS[spot], cost = LEVELS[0].price + q.rent
  if (boothAt(g, spot)) return 'Anda sudah punya booth di sini.'
  const no = short(g, cost); if (no) return no
  pay(g, 'booth', -LEVELS[0].price); pay(g, 'sewa', -q.rent)
  g.booths.push({
    spot, level: 0, price: 4000, closed: false, stock: all(100), quality: all(0.7), tools: TOOLS.map(() => ({ wear: 0, broken: false, done: 0 })), hired: false, rating: 3.5, line: [], seen: 0, cup: null, gear: GEAR.map(() => false), keeper: null, ice: [], orders: [], auto: null,
    promos: [], tired: PROMOS.map(() => 0), rentDue: g.t + 30 * 86400, until: 0, flooded: false, empty: false, spent: LEVELS[0].price, today: { cups: 0, lost: 0, left: 0, sales: 0 }, cups: 0,
  })
  if (g.me < 0) g.me = spot
  goals(g)
  return ''
}
const sum = (s: Stock) => ITEMS.reduce((a, k) => a + s[k], 0)
export const orderCost = (supplier: number, items: Stock) => (sum(items) ? SUPPLIERS[supplier].fee + Math.round(ITEMS.reduce((a, k) => a + items[k] * COST[k], 0) * SUPPLIERS[supplier].price) : 0)
/** What is missing to have `amount` portions of everything, in lots the supplier sells. */
export function needs(b: Booth, supplier: number, amount: number): Stock {
  const least = SUPPLIERS[supplier].least, coming = (k: Item) => b.orders.reduce((a, o) => a + o.items[k], 0)
  return Object.fromEntries(ITEMS.map((k) => { const gap = Math.min(amount, LEVELS[b.level].room) - b.stock[k] - coming(k); return [k, gap < 5 ? 0 : Math.max(least, Math.ceil(gap / 5) * 5)] })) as Stock
}
export function order(g: Game, b: Booth, supplier: number, items: Stock): string {
  const q = SUPPLIERS[supplier], room = LEVELS[b.level].room
  if (!sum(items)) return 'Pilih jumlah bahan dulu.'
  for (const k of ITEMS) {
    if (items[k] && items[k] < q.least) return `Pesanan paling sedikit ${q.least} porsi untuk setiap bahan.`
    if (items[k] && b.stock[k] + b.orders.reduce((a, o) => a + o.items[k], 0) + items[k] > room + q.least) return `Tempat simpan ${k} tidak cukup. Paling banyak ${room} porsi.`
  }
  const cost = orderCost(supplier, items), no = short(g, cost); if (no) return no
  pay(g, 'bahan', -cost)
  const hour = (g.t / 3600) % 24, wait = hour > 20 ? 29 - hour : hour < 4 ? 5 - hour : 0 // nobody delivers at night
  const quality = between(g, q.quality[0], q.quality[1]), soon = g.t + (wait + q.hours) * 3600, send = (items: Stock, at: number) => { if (sum(items)) b.orders.push({ supplier, items, quality, at }) }
  send({ ...items, es: b.ice.length ? 0 : items.es }, soon)
  // ice in equal parts, each at the first chosen hour the supplier can make
  b.ice.forEach((h, i) => { const n = b.ice.length, day = Math.floor(soon / 86400) * 86400, at = day + h * 3600; send({ ...all(0), es: Math.floor(((i + 1) * items.es) / n) - Math.floor((i * items.es) / n) }, at < soon ? at + 86400 : at) })
  return ''
}
export function setPrice(b: Booth, price: number) { b.price = Math.min(12000, Math.max(2000, Math.round(price / 500) * 500)) }
export function hire(g: Game, b: Booth): string { if (g.money < LEVELS[b.level].wage * 3 && !b.hired) return 'Siapkan uang untuk gaji tiga hari.'; b.hired = !b.hired; return '' }
export function promote(g: Game, b: Booth, kind: number): string {
  const q = PROMOS[kind], no = short(g, q.price); if (no) return no
  pay(g, 'promosi', -q.price)
  const flop = roll(g) < q.flop, reach = flop ? 0 : between(g, q.from, q.to) * (b.rating / 4) * 0.5 ** b.tired[kind]
  b.tired[kind]++
  b.promos.push({ kind, boost: reach, from: g.t, until: g.t + q.days * 86400 })
  tell(g, `${q.name}: ${flop ? 'sepi penonton' : reach > 0.6 ? 'viral!' : reach > 0.2 ? 'banyak yang melihat' : 'sedikit yang melihat'}`, `Promosi untuk ${nameOf(b)}, terasa sekitar ${q.days} hari.`, flop ? 'warn' : 'ok', b.spot)
  return ''
}
/** Repair keeps most of the wear, a new tool has none. */
export function fix(g: Game, b: Booth, tool: number, fresh: boolean): string {
  const q = TOOLS[tool], own = b.tools[tool], cost = fresh ? q.price : q.repair
  if (own.done) return 'Sedang dikerjakan.'
  if (!own.broken && !fresh) return 'Alat ini tidak rusak.'
  const no = short(g, cost); if (no) return no
  pay(g, 'alat', -cost)
  own.wear = fresh ? 0 : own.wear * 0.8
  if (own.broken) own.done = g.t + (fresh ? 1 : 2) * 3600
  return ''
}
/** Equipment that makes serving faster. It moves along when the booth grows. */
export function equip(g: Game, b: Booth, i: number): string {
  if (b.gear[i]) return 'Sudah dipasang.'
  const no = short(g, GEAR[i].price); if (no) return no
  pay(g, 'alat', -GEAR[i].price); b.gear[i] = true; b.spent += GEAR[i].price
  return ''
}
export function automate(g: Game, b: Booth): string {
  if (b.keeper) return 'Sudah dipasang.'
  const no = short(g, KEEPER); if (no) return no
  pay(g, 'alat', -KEEPER); b.keeper = { open: OPEN, close: CLOSE }; b.spent += KEEPER
  return ''
}
export function setHours(b: Booth, which: 'open' | 'close', by: number) {
  const k = b.keeper; if (!k) return
  if (which === 'open') k.open = Math.min(k.close - 1, Math.max(OPEN, k.open + by)); else k.close = Math.max(k.open + 1, Math.min(CLOSE, k.close + by))
}
export function upgrade(g: Game, b: Booth): string {
  const next = LEVELS[b.level + 1]
  if (!next) return 'Booth sudah paling besar.'
  if (b.until > g.t) return 'Booth sedang dibangun.'
  if (b.level === 1 && !SPOTS[b.spot].dine) return 'Tempat ini terlalu kecil untuk dine-in.'
  const no = short(g, next.price); if (no) return no
  pay(g, 'booth', -next.price)
  b.level++; b.spent += next.price; b.until = g.t + 86400; nobody(b); b.tools = TOOLS.map(() => ({ wear: 0, broken: false, done: 0 }))
  return ''
}
export const worth = (b: Booth) => Math.round((b.spent * 0.45) / 1000) * 1000
function close(g: Game, b: Booth) { g.booths.splice(g.booths.indexOf(b), 1); if (g.me === b.spot) g.me = g.booths.find((x) => !x.hired)?.spot ?? -1 }
export function sell(g: Game, b: Booth) { pay(g, 'booth', worth(b)); close(g, b) }
export function borrow(g: Game): string {
  if (g.debt) return 'Pinjaman lama belum lunas.'
  g.debt = OWED; pay(g, 'pinjaman', LOAN)
  tell(g, 'Pinjaman diterima', `${rp(LOAN)}. Kembali ${rp(OWED)}, dipotong ${SHARE * 100}% dari setiap penjualan.`, 'warn')
  return ''
}
