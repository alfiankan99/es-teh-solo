import assert from 'node:assert/strict'
import { test } from 'node:test'
import { places } from './routes.ts'

test('arrows are evenly spaced round a corner and point along the line', () => {
  const p = [...places([[0, 0], [10, 0], [10, 0], [10, 10]], 4, 1)]
  assert.deepEqual(p.map((q) => [q.x, q.y]), [[1, 0], [5, 0], [9, 0], [10, 3], [10, 7]])
  assert.equal(p[0].heading, 0); assert.equal(p[4].heading, Math.PI / 2)
})
