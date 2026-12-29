import assert from 'node:assert/strict'
import test from 'node:test'
import * as M from './model.ts'
import * as G from './shop.ts'
import { season, type Day } from './weather.ts'

const dry: Day[] = Array.from({ length: 400 }, () => ({ mm: 0, start: 0, hours: 1, up: 0, surge: 0, local: {}, hot: 33 }))
const wet = dry.map((d) => ({ ...d, mm: 120, start: 7, hours: 14 }))
const none = () => 0
/** Run until day `d`. `each` is called every game hour. */
function until(g: G.Game, d: number, { days = dry, depth = none, each = (_: G.Game) => {} } = {}) { while (!g.over && g.t < d * 86400) { if (g.t % 3600 === 0) each(g); G.tick(g, days, depth) } return g }
const shop = (seed = 1, spot = 15) => { const g = G.begin(seed); assert.equal(G.open(g, spot), ''); return g }
/** Never out of stock, with goods of one quality. */
const full = (q: number) => (g: G.Game) => { for (const b of g.booths) for (const k of G.ITEMS) { b.stock[k] = 300; b.quality[k] = q } }
const cups = (g: G.Game) => g.book.reduce((a, p) => a + p.cups, 0)
const sane = (g: G.Game) => { for (const b of g.booths) b.tools.forEach((t) => { t.broken = false; t.wear = 0 }) }
const keep = (q: number) => (g: G.Game) => { full(q)(g); sane(g) }

test('all money is in the books', () => {
  const g = shop(); let n = 0
  until(g, 40, { days: season(4), each: (x) => { const b = x.booths[0]; if (!b) return; if (G.portions(b) < 40 && !b.orders.length) G.order(x, b, 1, G.needs(b, 1, 150)); if (n++ === 100) G.promote(x, b, 1); if (n === 200) G.hire(x, b); b.tools.forEach((t, i) => { if (t.broken) G.fix(x, b, i, false) }) } })
  if (!g.debt) G.borrow(g)
  assert.ok(cups(g) > 500)
  assert.equal(Math.round(g.money), Math.round(G.MONEY + g.book.reduce((a, p) => a + G.LINES.reduce((s, k) => s + p[k], 0), 0)))
})
test('a saved game continues exactly the same', () => {
  const a = until(shop(5), 2, { days: season(5) }), b = JSON.parse(JSON.stringify(a)) as G.Game
  assert.equal(JSON.stringify(until(a, 5, { days: season(5) })), JSON.stringify(until(b, 5, { days: season(5) })))
})
test('bad goods lower the rating, and then fewer people buy', () => {
  const bad = until(shop(), 20, { each: keep(0.4) }), good = until(shop(), 20, { each: keep(0.93) })
  assert.ok(bad.booths[0].rating < 3 && good.booths[0].rating > 4); assert.ok(cups(good) > cups(bad) * 1.4)
})
test('a high price drives buyers away', () => {
  const dear = shop(), fair = shop(); G.setPrice(dear.booths[0], 7000)
  assert.ok(cups(until(fair, 10, { each: keep(0.7) })) > 2 * cups(until(dear, 10, { each: keep(0.7) })))
})
test('nothing is sold without stock, and people leave disappointed', () => {
  const g = shop(); g.booths[0].stock.gula = 0
  until(g, 1); assert.equal(cups(g), 0); assert.ok(g.booths[0].today.lost > 0 || g.book[0].lost > 0); assert.ok(g.news.some((n) => n.title.startsWith('Bahan habis')))
})
test('rain lowers and heat raises demand', () => {
  const g = shop(), b = g.booths[0]; g.t = 14 * 3600
  const cool = dry.map((d) => ({ ...d, hot: 29 })), hot = dry.map((d) => ({ ...d, hot: 36 }))
  assert.ok(G.demand(g, b, wet) < G.demand(g, b, cool)); assert.ok(G.demand(g, b, cool) < G.demand(g, b, hot))
})
test('a broken dispenser stops sales until it is repaired', () => {
  const g = shop(), b = g.booths[0]; b.tools[1].broken = true
  until(g, 0.5); assert.equal(cups(g), 0)
  assert.equal(G.fix(g, b, 1, false), ''); until(g, 1); assert.ok(!b.tools[1].broken && cups(g) > 0)
})
test('a flood closes only booths on low ground, until the water is gone', () => {
  const low = G.SPOTS.findIndex((s) => s.name === 'Pasar Sentra'), high = G.SPOTS.findIndex((s) => !s.low), g = G.begin(1); g.money = 2e7
  G.open(g, low); G.open(g, high)
  until(g, 0.4, { depth: () => 0.9 }); assert.deepEqual(g.booths.map((b) => b.flooded), [true, false])
  until(g, 0.5); assert.ok(!g.booths[0].flooded)
})
test('a second booth needs somebody', () => {
  const g = shop(); g.money = 2e7; G.open(g, 1)
  assert.equal(G.problem(g, g.booths[1]), 'Tidak ada penjaga'); G.hire(g, g.booths[1]); assert.equal(G.problem(g, g.booths[1]), '')
})
test('one loan at a time, paid from sales, and bankrupt when the money is gone again', () => {
  const g = shop(), b = g.booths[0]
  assert.equal(G.borrow(g), ''); assert.notEqual(G.borrow(g), '')
  until(g, 3, { each: keep(0.7) }); assert.ok(g.debt < G.OWED && g.debt > 0)
  b.stock.teh = 0; g.money = 100
  until(g, 4); assert.ok(g.over)
})
test('without a debt an empty purse is not the end yet', () => { const g = shop(); g.booths[0].stock.teh = 0; g.money = 100; until(g, 2); assert.ok(!g.over && G.stuck(g)) })
test('orders cost money, arrive later, and never at night', () => {
  const g = shop(), b = g.booths[0]; g.t = 22 * 3600
  assert.notEqual(G.order(g, b, 1, { teh: 10, gula: 0, es: 0, cup: 0 }), ''); assert.notEqual(G.order(g, b, 1, { teh: 9000, gula: 0, es: 0, cup: 0 }), '')
  const had = g.money; assert.equal(G.order(g, b, 1, { teh: 100, gula: 0, es: 0, cup: 0 }), '')
  assert.equal(had - g.money, 28000 + 15000); assert.equal(b.orders[0].at / 3600, 24 + 5 + 2)
})
/** Many buyers at one small booth. */
const crowded = (gear: boolean) => { const g = shop(3, 0); g.booths[0].gear = G.GEAR.map(() => gear); return until(g, 8, { each: (x) => { keep(0.7)(x); x.booths[0].rating = 5 } }) }
test('people leave a slow line, and bought equipment keeps them', () => {
  const slow = crowded(false), fast = crowded(true), left = (g: G.Game) => g.book.reduce((a, p) => a + p.left, 0)
  assert.ok(left(slow) > 20, String(left(slow))); assert.ok(left(fast) < left(slow) / 2, `${left(fast)} ${left(slow)}`); assert.ok(cups(fast) > cups(slow))
})
test('a cup is sold exactly when it is ready, to somebody who stands there', () => {
  const g = shop(3, 0), b = g.booths[0]; let sold = 0
  while (g.t < 86400) {
    const c = b.cup, had = b.cups, now = g.t, first = b.line[0]
    if (g.t % 3600 === 0) keep(0.7)(g)
    G.tick(g, dry, none)
    if (b.cups > had) { sold++; assert.equal(b.cups, had + 1); assert.equal(G.onStep(c!.to), now); assert.ok(first.at <= c!.from && !b.line.includes(first)) } else assert.ok(!c || c.to > now || now % 86400 >= G.CLOSE * 3600)
  }
  assert.ok(sold > 50)
})
test('equipment costs money once and shortens serving', () => {
  const g = shop(), b = g.booths[0], before = G.serving(g, b); g.money = 1e6
  assert.equal(G.equip(g, b, 0), ''); assert.equal(g.money, 1e6 - G.GEAR[0].price); assert.ok(G.serving(g, b) < before)
  assert.notEqual(G.equip(g, b, 0), ''); assert.match(G.equip(g, b, 2), /Uang kurang/)
})
test('a game saved before serving times can go on', () => {
  const g = until(shop(), 1), b = g.booths[0] as Partial<G.Booth>; delete b.line; delete b.cup; delete b.gear; delete b.seen
  assert.ok(cups(until(G.mend(g), 2, { each: keep(0.7) })) > 0)
})
test('ice comes in parts at the chosen hours, the rest as usual', () => {
  const g = shop(), b = g.booths[0]; g.t = 10 * 3600; b.ice = [6, 12, 15]
  assert.equal(G.order(g, b, 1, { teh: 50, gula: 0, es: 100, cup: 0 }), '')
  assert.deepEqual(b.orders.map((o) => [o.at / 3600, o.items.teh, o.items.es]), [[12, 50, 0], [30, 0, 33], [12, 0, 33], [15, 0, 34]])
  g.t = 11 * 3600; until(g, 13 / 24); assert.equal(b.orders.length, 2)
})
test('the automatic door costs a million, keeps the hours, and spares buyers an empty booth', () => {
  const g = shop(), b = g.booths[0]; g.money = 5e5; assert.match(G.automate(g, b), /Uang kurang/); g.money = 1.5e6
  assert.equal(G.automate(g, b), ''); assert.equal(g.money, 5e5); assert.notEqual(G.automate(g, b), '')
  G.setHours(b, 'open', 3); G.setHours(b, 'close', -30); assert.deepEqual(b.keeper, { open: 10, close: 11 }); G.setHours(b, 'close', 5); G.setHours(b, 'open', -20); G.setHours(b, 'open', 3)
  until(g, 9.9 / 24); assert.equal(b.cups + b.today.lost, 0); assert.equal(G.problem(g, b), G.RESTING)
  until(g, 15.9 / 24, { each: keep(0.7) }); assert.ok(b.cups > 0)
  until(g, 16.1 / 24); assert.equal(G.problem(g, b), G.RESTING)
  const lost = b.today.lost, rating = b.rating; g.t = 12 * 3600; b.stock.gula = 0
  until(g, 15 / 24); assert.equal(b.today.lost, lost); assert.equal(b.rating, rating); assert.ok(g.news.some((n) => n.text.includes('tutup otomatis')))
})
test('dine-in only fits on a large place', () => { const i = G.SPOTS.findIndex((s) => !s.dine), g = shop(1, i), b = g.booths[0]; g.money = 1e8; b.level = 1; assert.match(G.upgrade(g, b), /kecil/) })
test('every place is on dry land next to a road and has its own hours', () => { for (const s of G.SPOTS) { assert.ok(G.KINDS[s.kind].hours.length === G.CLOSE - G.OPEN); assert.ok(s.rent > 0 && s.buyers > 0); if (s.low) assert.ok(M.DISTRICTS[s.low[0]]) } })
