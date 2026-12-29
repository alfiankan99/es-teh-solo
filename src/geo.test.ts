import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FLOORS, FOOTPRINT, WINGS, type Wing } from './data/towers.ts'
import { compass, parseUnit, toLngLat, toLocal, unitsOn } from './geo.ts'

test('compass names', () => {
  assert.equal(compass(0), 'North')
  assert.equal(compass(359), 'North')
  assert.equal(compass(90), 'East')
  assert.equal(compass(237), 'South-west')
})

test('unit ids', () => {
  assert.equal(parseUnit('BB-18-05')?.id, 'BB-18-05')
  assert.equal(parseUnit(' bb 18 5 ')?.id, 'BB-18-05')
  for (const bad of ['', 'BD-18-05', 'BB-01-05', `BB-${FLOORS + 1}-01`, 'BB-18-00', 'BB-18-99']) assert.equal(parseUnit(bad), null, bad)
})

test('every unit looks out of the building, not into it', () => {
  const ring = FOOTPRINT.map(toLocal)
  const inside = ([x, y]: number[]) =>
    ring.reduce((hit, [x1, y1], i) => {
      const [x2, y2] = ring[(i + 1) % ring.length]
      return y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1 ? !hit : hit
    }, false)
  for (const wing of Object.keys(WINGS) as Wing[])
    for (const { id, at, out } of unitsOn(wing, 10)) {
      assert.ok(!inside([at[0] + out[0], at[1] + out[1]]), `${id} outside`)
      assert.ok(inside([at[0] - out[0], at[1] - out[1]]), `${id} inside`)
    }
})

test('local metres round-trip', () => {
  const [lng, lat] = toLngLat(toLocal(FOOTPRINT[3]))
  assert.ok(Math.abs(lng - FOOTPRINT[3][0]) < 1e-9 && Math.abs(lat - FOOTPRINT[3][1]) < 1e-9)
})
