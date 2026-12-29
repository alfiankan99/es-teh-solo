import assert from 'node:assert/strict'
import { test } from 'node:test'
import { controls, report, reset, stepFlood } from './flood.ts'

const run = (debit: number, rain: number, hours: number) => {
  Object.assign(controls, { debit: 20, rain: 0 })
  reset()
  Object.assign(controls, { debit, rain })
  stepFlood(hours * 3600)
  return report()
}

test('a normal day stays inside the banks', () => {
  const r = run(20, 0, 3)
  assert.ok(r.river < -2 && r.towers === 0 && r.hectares === 0)
})

test('the banks hold 150 m³/s and overflow at 220', () => {
  assert.ok(run(150, 0, 3).river < 0)
  assert.ok(run(220, 0, 3).river > 0)
})

test('a major flood reaches the towers, then drains away', () => {
  const peak = run(500, 120, 3)
  assert.ok(peak.towers > 0.3 && peak.towers < 1.2, `${peak.towers} m at the towers`)
  Object.assign(controls, { debit: 20, rain: 0 })
  stepFlood(12 * 3600)
  const after = report()
  assert.ok(after.river < -1 && after.towers < peak.towers / 3, `${after.towers} m left`)
})

test('no water appears from nowhere', () => {
  Object.assign(controls, { debit: 20, rain: 0 })
  reset()
  const before = report().volume
  controls.debit = 300
  stepFlood(600)
  assert.ok(report().volume - before <= 300 * 600 * 1.01)
})
