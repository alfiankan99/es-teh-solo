import assert from 'node:assert/strict'
import test from 'node:test'
import { date, heat, season } from './weather.ts'

test('weather is random, but the same seed gives the same days', () => { assert.deepEqual(season(7, 50), season(7, 50)); assert.notDeepEqual(season(7, 50), season(8, 50)) })
test('every rain fits in its day, and the wet months bring more rainy days than the dry ones', () => {
  const days = season(3, 1460), wet = (months: number[]) => { const l = days.filter((_, i) => months.includes(date(i).getUTCMonth())); return l.filter((d) => d.mm > 0).length / l.length }
  assert.ok(days.every((d) => d.start >= 0 && d.start + d.hours <= 24 && d.mm <= 150))
  assert.ok(wet([0, 1]) > 2 * wet([6, 7]))
})
test('it is warmest in the afternoon and rain cools', () => {
  const days = season(3, 2).map((d) => ({ ...d, mm: 0 })), rainy = days.map((d) => ({ ...d, mm: 60, start: 12, hours: 4 }))
  assert.ok(heat(days, 14 * 3600) > heat(days, 7 * 3600)); assert.ok(heat(rainy, 14 * 3600) < heat(days, 14 * 3600) - 2)
})
