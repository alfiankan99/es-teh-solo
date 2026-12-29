// The water engine. Everything is in real units: metres, m³, m³/s, seconds; rain in mm.
// SOURCED: rain classes, areas of the three places (from the OSM outlines).
// ESTIMATED: river cross-sections, silt, drain sizes, ground relief, upstream catchments.
// Streets flood in the low-lying part of a district; the rest of it drains to the river over about 8 hours.
// shortcut: each low part is one basin and each river one reach, move to a grid when streets must flood separately.

export const LOW_BANK = 300 // m of low bank on each river, where it overflows first
export const POOL = 0.6 // m from the normal water of a reservoir up to its lowest bank
const PUMP = 6 // m³/s of the city pump houses in each district while streets stand under water (estimated)
const CATCH = 7 // rain reaching a reservoir, in times what falls on it (estimated)
export interface District { area: number; low: number; people: number; runoff: number; relief: number; drain: number; gutter: number; to: string[] }
/** area km² · low-lying flood-prone part km² · people living there (thousands) · runoff share · relief m between the lowest and highest street of the low part · drain mm/h when clean · gutter m³ of main drains */
const d = (area: number, low: number, people: number, runoff: number, relief: number, drain: number, gutter: number, to: string[]): District => ({ area: area * 1e6, low: low * 1e6, people: people * 1000, runoff, relief, drain, gutter, to })
export const DISTRICTS: Record<string, District> = {
  'Rawa Buaya': d(3.57, 1, 34, 0.75, 1.4, 9, 450, ['Kali Mookervart', 'Cengkareng Drain']),
  'Kedaung Kali Angke': d(2.94, 0.8, 26, 0.78, 1.2, 8, 400, ['Cengkareng Drain', 'Kali Mookervart']),
  Kapuk: d(5.13, 1.1, 45, 0.8, 1.3, 8, 550, ['Cengkareng Drain']),
}
export interface River { length: number; width: number; bank: number; slope: number; base: number; basin: number; town: number; into: string | null; sides: string[]; choke: number; from: string }
/** length m · width m · bank m above the bed · slope · base flow m³/s · hills it drains km² · towns outside our three places it drains km² · length m of the silted narrow part · where its water comes from */
const r = (length: number, width: number, bank: number, slope: number, base: number, basin: number, town: number, into: string | null, sides: string[], choke: number, from: string): River => ({ length, width, bank, slope, base, basin: basin * 1e6, town: town * 1e6, into, sides, choke, from })
export const RIVERS: Record<string, River> = {
  'Kali Angke': r(6000, 22, 4, 5e-4, 9, 130, 14, 'Cengkareng Drain', ['Rawa Buaya'], 350, 'Tangerang'),
  'Kali Mookervart': r(8300, 24, 3.2, 3e-4, 4, 25, 24, 'Cengkareng Drain', ['Rawa Buaya', 'Kedaung Kali Angke'], 350, 'Kalideres'),
  'Cengkareng Drain': r(8000, 55, 5, 3e-4, 0, 0, 14, null, ['Kedaung Kali Angke', 'Kapuk'], 300, 'semua sungai'),
  'Kali Pesanggrahan': r(6600, 20, 4, 6e-4, 8, 105, 25, 'Cengkareng Drain', [], 350, 'Kembangan'),
}

/** One day. Rain of `mm` from hour `start`; `up` is rain over the hills in mm, `surge` extra sea level in m, `local` how much of the rain each place gets. */
export interface Weather { mm: number; start: number; hours: number; up: number; surge: number; local: Record<string, number> }

export interface State {
  t: number
  water: Record<string, number>; high: Record<string, number>; trash: Record<string, number>; peak: Record<string, number>
  level: Record<string, number>; silt: Record<string, number>; crest: Record<string, number>; hills: Record<string, number>; town: Record<string, number>
  flow: Record<string, { rain: number; drain: number; spill: number }>
  out: Record<string, number>; into: number; gone: number
  /** m of water in the reservoirs above normal. shortcut: only for reading, it takes no water from the streets, until reservoirs can be used. */
  pond: number
}
const each = <T, U>(o: Record<string, T>, f: (v: T, k: string) => U): Record<string, U> => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v, k)]))
const CLOG: Record<string, number> = { 'Rawa Buaya': 0.55, 'Kedaung Kali Angke': 0.5, Kapuk: 0.65 }
const SILT: Record<string, number> = { 'Kali Angke': 1.1, 'Kali Mookervart': 1.1, 'Cengkareng Drain': 0.7, 'Kali Pesanggrahan': 0.8 }

/** A calm river town at midnight before day 1. */
export const start = (): State => {
  const s: State = {
    t: 0, water: each(DISTRICTS, () => 0), high: each(DISTRICTS, () => 0), trash: each(DISTRICTS, (q, k) => q.gutter * CLOG[k]), peak: each(DISTRICTS, () => 0),
    level: each(RIVERS, () => 1), silt: each(RIVERS, (_, k) => SILT[k]), crest: each(RIVERS, () => 0), hills: each(RIVERS, () => 0), town: each(RIVERS, () => 0),
    flow: each(DISTRICTS, () => ({ rain: 0, drain: 0, spill: 0 })), out: each(RIVERS, () => 0), into: 0, gone: 0, pond: 0,
  }
  const dry: Weather[] = [{ mm: 0, start: 0, hours: 1, up: 0, surge: 0, local: {} }]
  while (s.t < 86400) step(s, dry) // let the rivers settle to their dry-weather level
  return Object.assign(s, { t: 0, into: 0, gone: 0, peak: each(DISTRICTS, () => 0), crest: each(RIVERS, () => 0) })
}

export const clog = (s: State, k: string) => Math.min(0.95, s.trash[k] / DISTRICTS[k].gutter)
/** Water that fits in the drains before streets flood: 6 mm over the low part, less what trash fills. */
const hidden = (s: State, k: string) => DISTRICTS[k].low * 0.006 * (1 - clog(s, k))
/** Depth at the lowest streets. Ground rises evenly over `relief`, so volume = low area × depth² / (2 × relief). */
export const depth = (s: State, k: string) => Math.sqrt((2 * DISTRICTS[k].relief * Math.max(0, s.water[k] - hidden(s, k))) / DISTRICTS[k].low)
/** Share of the low part standing in more than 10 cm. */
export const share = (k: string, deep: number) => Math.min(1, Math.max(0, deep - 0.1) / DISTRICTS[k].relief)
/** Manning's formula for a rectangular channel: Q = A·R^(2/3)·√S / n */
export const manning = (width: number, deep: number, slope: number, n = 0.03) => (deep <= 0 || slope <= 0 ? 0 : (width * deep * ((width * deep) / (width + 2 * deep)) ** (2 / 3) * Math.sqrt(slope)) / n)
/** Water arriving from outside Cengkareng, m³/s. */
export const incoming = (s: State, k: string) => RIVERS[k].base + s.hills[k] / 21600 + s.town[k] / 28800
export const capacity = (s: State, k: string) => manning(RIVERS[k].width, RIVERS[k].bank - s.silt[k], RIVERS[k].slope)
export const mud = (s: State, k: string) => s.silt[k] * RIVERS[k].width * RIVERS[k].choke

const today = (days: Weather[], t: number) => days[Math.min(days.length - 1, Math.floor(t / 86400))]
/** mm per hour now: a storm that builds up and fades. */
export function rainAt(days: Weather[], t: number, hills = false) {
  const q = today(days, t), x = (((t / 3600) % 24) - q.start) / q.hours
  return x > 0 && x < 1 ? ((hills ? q.up : q.mm) / q.hours) * (Math.PI / 2) * Math.sin(Math.PI * x) : 0
}
/** Sea level above the river mouth's bed, in m. Jakarta has about one high tide a day. */
export const tideAt = (days: Weather[], t: number) => 1.7 + today(days, t).surge + 0.45 * Math.sin(((t / 3600 - 12) / 24) * 2 * Math.PI)

export const DT = 30
export function step(s: State, days: Weather[]) {
  const rain = rainAt(days, s.t), hills = rainAt(days, s.t, true), sea = tideAt(days, s.t)
  const gain = each(RIVERS, () => 0)
  s.pond = Math.min(POOL, s.pond + ((rain * CATCH) / 3.6e6 - s.pond / 86400) * DT) // empties over about a day

  for (const k in DISTRICTS) {
    const q = DISTRICTS[k], f = s.flow[k], main = q.to[0], fall = (rain * (today(days, s.t).local[k] ?? 1)) / 1000 / 3600
    f.rain = fall * q.low * q.runoff
    const high = fall * (q.area - q.low) * q.runoff
    s.high[k] += high * DT
    const calm = s.high[k] / 28800
    s.high[k] -= calm * DT
    gain[main] += calm
    s.into += high * DT
    s.water[k] += f.rain * DT
    s.into += f.rain * DT
    // Drains run by gravity: they slow down as the river nears its bank, and stop when it is full.
    const head = Math.sqrt(Math.min(1, Math.max(0, RIVERS[main].bank - s.level[main] + depth(s, k))))
    f.drain = Math.min(s.water[k] / 1800, (q.drain / 1000 / 3600) * q.low * (1 - clog(s, k)) * head)
    s.water[k] -= f.drain * DT
    gain[main] += f.drain
    const lift = depth(s, k) > 0.02 ? Math.min(PUMP, s.water[k] / 1800) : 0
    s.water[k] -= lift * DT
    gain[main] += lift
    f.spill = 0
  }
  for (const k in RIVERS) {
    const q = RIVERS[k], bed = q.width * q.length
    s.hills[k] += (hills / 1000 / 3600) * q.basin * 0.4 * DT // 40% of hill rain runs off, over about six hours
    const above = s.hills[k] / 21600
    s.hills[k] -= above * DT
    s.town[k] += (rain / 1000 / 3600) * q.town * 0.7 * DT // towns drain faster and lose less, over about eight hours
    const beside = s.town[k] / 28800
    s.town[k] -= beside * DT
    gain[k] += q.base + above + beside
    s.into += (q.base + above + beside) * DT
    const below = q.into ? s.level[q.into] : sea
    s.out[k] = Math.min((s.level[k] * bed) / DT, manning(q.width, s.level[k] - s.silt[k], q.slope + (s.level[k] - below) / q.length))
    if (q.into) gain[q.into] += s.out[k]
    else s.gone += s.out[k] * DT
    const over = s.level[k] - q.bank
    if (over > 0) for (const side of q.sides) { // broad-crested weir over the low bank
      const v = Math.min((over * bed * 0.3) / DT / q.sides.length, (1.7 * LOW_BANK * Math.max(0, over - depth(s, side)) ** 1.5) / q.sides.length)
      gain[k] -= v; s.water[side] += v * DT; s.flow[side].spill += v
    }
    if (over > 0 && !q.sides.length) { const v = Math.min((over * bed * 0.3) / DT, 1.7 * LOW_BANK * over ** 1.5); gain[k] -= v; s.gone += v * DT } // floods the neighbours, not us
  }
  for (const k in RIVERS) {
    s.level[k] += ((gain[k] - s.out[k]) * DT) / (RIVERS[k].width * RIVERS[k].length)
    s.crest[k] = Math.max(s.crest[k], s.level[k])
  }
  for (const k in DISTRICTS) s.peak[k] = Math.max(s.peak[k], depth(s, k))
  s.t += DT
}

export function run(s: State, days: Weather[], until = days.length * 86400) { while (s.t < until) step(s, days); return s }
/** Water held in rivers and districts, for the mass balance check. */
export const stored = (s: State) => [...Object.values(s.water), ...Object.values(s.high)].reduce((a, b) => a + b, 0) + Object.entries(RIVERS).reduce((a, [k, q]) => a + s.level[k] * q.width * q.length, 0)

/** What the weather office says on day `now` about `day`: wide far ahead, narrow close by. */
export function forecast(days: Weather[], now: number, day: number) {
  const ahead = day - now, real = days[day].mm, miss = Math.sin(now * 12.9 + day * 78.2) * 0.03 * ahead, mid = real * (1 + miss), wide = 0.05 + 0.07 * ahead
  return { mid, low: Math.max(0, Math.round((mid * (1 - wide)) / 5) * 5), high: Math.ceil((mid * (1 + wide)) / 5) * 5, chance: real < 1 ? 10 + ahead * 3 : Math.min(95, Math.round(97 - ahead * 5)) }
}
/** Rain classes of BMKG, by mm a day. */
export const rainClass = (mm: number) => (mm < 0.5 ? 'Cerah' : mm < 20 ? 'Ringan' : mm < 50 ? 'Sedang' : mm < 100 ? 'Lebat' : mm < 150 ? 'Sangat lebat' : 'Ekstrem')

/** The weather as the forecast sees it on day `now`: never the real weather of later days. */
const guess = (days: Weather[], now: number): Weather[] => days.map((q, i) => { if (i <= now || i > now + 6) return q; const f = forecast(days, now, i).mid; return { ...q, mm: f, up: q.mm ? (q.up * f) / q.mm : q.up, local: {} } })

/** One day of the forecast. Rain in mm, `hard` its peak in mm/h, `sea` m, `flow` m³/s, `height` share of the bank, `deep` m; all the highest of that day. */
export type Outlook = ReturnType<typeof forecast> & { hard: number; up: number; sea: number; pond: number; flow: Record<string, number>; height: Record<string, number>; deep: Record<string, number> }
/** Weather and water for the rest of today and the six days after it. */
export function outlook(s: State, days: Weather[]): Outlook[] {
  const now = Math.floor(s.t / 86400), seen = guess(days, now), c = structuredClone(s)
  return Array.from({ length: 7 }, (_, i) => {
    const q = seen[now + i], flow = each(RIVERS, () => 0), height = each(RIVERS, () => 0), deep = each(DISTRICTS, () => 0)
    let sea = 0, pond = 0
    while (c.t < (now + i + 1) * 86400) {
      sea = Math.max(sea, tideAt(seen, c.t))
      step(c, seen)
      pond = Math.max(pond, c.pond)
      for (const k in RIVERS) { flow[k] = Math.max(flow[k], c.out[k]); height[k] = Math.max(height[k], c.level[k] / RIVERS[k].bank) }
      for (const k in DISTRICTS) deep[k] = Math.max(deep[k], depth(c, k))
    }
    return { ...forecast(days, now, now + i), hard: (q.mm / q.hours) * (Math.PI / 2), up: q.up, sea, pond, flow, height, deep }
  })
}
