import assert from 'node:assert/strict'
import test from 'node:test'
import * as M from './model.ts'

const near = (a: number, b: number, tolerance: number) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not within ${tolerance} of ${b}`)
const day = (mm: number, up = mm): M.Weather => ({ mm, start: 12, hours: 5, up, surge: 0.2, local: {} })
const L = [day(4), day(0), day(12), day(3), day(8), day(80, 65), ...Array.from({ length: 8 }, () => day(0))]

test('no water is lost or invented', () => {
  const s = M.start(), before = M.stored(s)
  M.run(s, L)
  near(M.stored(s) - before, s.into - s.gone, s.into * 1e-6)
})
test('rain adds up to the forecast millimetres', () => {
  let mm = 0
  for (let t = 5 * 86400; t < 6 * 86400; t += 30) mm += (M.rainAt(L, t) * 30) / 3600
  near(mm, L[5].mm, 0.5)
})
test('Manning matches a hand calculation', () => near(M.manning(20, 4, 6e-4), 131.5, 1))
test('a full river stops the drains, and spills when over its bank', () => {
  const s = M.start()
  s.water.Kapuk = 100; s.level['Cengkareng Drain'] = 5.6
  M.step(s, L)
  assert.ok(s.flow.Kapuk.drain < 0.1); assert.ok(s.flow.Kapuk.spill > 0)
})
test('rivers from outside bring more water when it rains in the hills', () => {
  const s = M.start(), dry = M.incoming(s, 'Kali Angke')
  M.run(s, L, 5 * 86400 + 18 * 3600)
  assert.ok(M.incoming(s, 'Kali Angke') > dry * 3)
})
test('forecasts narrow as the day comes closer', () => {
  const far = M.forecast(L, 0, 5), close = M.forecast(L, 4, 5)
  assert.ok(far.high - far.low > close.high - close.low)
  for (let d = 0; d <= 5; d++) { const f = M.forecast(L, d, 5); assert.ok(f.low <= L[5].mm && f.high >= L[5].mm) }
})
test('the forecast has seven days, sees the storm, and changes nothing', () => {
  const s = M.start(), before = structuredClone(s), days = M.outlook(s, L)
  assert.equal(days.length, 7); assert.deepEqual(s, before)
  assert.ok(days[5].deep.Kapuk > 0.1 && days[5].height['Kali Angke'] > 1 && days[1].deep.Kapuk < 0.05)
})
test('reservoirs fill in the storm, never above the bank, and empty again', () => {
  const s = M.start(); M.run(s, L, 5 * 86400 + 17 * 3600)
  assert.ok(s.pond > 0.3 && s.pond <= M.POOL)
  assert.ok(M.run(s, L).pond < 0.05)
})
