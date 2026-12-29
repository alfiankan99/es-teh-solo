import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FLEET, demand, links, setDemand, stepTraffic, vehicles } from './traffic.ts'

test('traffic keeps flowing on the roads for ten minutes', () => {
  setDemand(450)
  assert.equal(vehicles.length, FLEET)
  let moving = 0
  for (let i = 0; i < 6000; i++) {
    stepTraffic(0.1)
    if (i >= 5000) moving += vehicles.filter((v) => v.speed > 0.5).length / FLEET / 1000
  }
  assert.ok(moving > 0.4, `only ${moving} moving`)
  assert.equal(links.reduce((s, l) => s + l.queues.reduce((n, q) => n + q.length, 0), 0), FLEET)
  for (const v of vehicles) {
    assert.ok([v.x, v.y, v.z, v.heading].every(Number.isFinite))
    assert.ok(v.along >= 0 && v.along <= v.link.length + 3)
    assert.ok(!(v.bike && v.link.kind === 0), 'motorbike on the toll road')
  }
  console.log('moving share', moving.toFixed(2), 'toll', vehicles.filter((v) => v.link.kind === 0).length, 'main', vehicles.filter((v) => v.link.kind === 1).length)
})

test('fewer vehicles at midday', () => {
  setDemand(720)
  assert.equal(vehicles.length, Math.round(FLEET * demand(720)))
  assert.ok(vehicles.length < FLEET / 2)
  stepTraffic(0.1)
})
