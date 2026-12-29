import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { blocksOf, build, choose } from './houses.ts'

test('a tiled house gets walls that face out and a roof above them', () => {
  const [b] = build(Int16Array.from([0, 0, 1, 4, 0, 30, -500, -300, 500, -300, 500, 300, -500, 300])) // 10 x 6 m, 3 m high
  let top = 0, walls = 0
  for (let i = 0; i < b.info.length / 4; i++) {
    const [x, y, z] = b.position.subarray(i * 4), [nx, ny, nz] = b.normal.subarray(i * 4), part = b.info[i * 4]
    top = Math.max(top, z)
    if (part < 2) { walls++; assert.ok(x * nx + y * ny > 0) }
    if (part === 2) assert.ok(nz > 60)
  }
  assert.equal(top, 300 + 165); assert.ok(walls >= 16)
})
test('every building in the file is read, and every triangle uses real corners', () => {
  const file = readFileSync(new URL('../../public/buildings-cengkareng.bin', import.meta.url)), blocks = [...build(new Int16Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)))]
  assert.ok(blocks.reduce((s, b) => s + b.buildings, 0) > 60000)
  for (const b of blocks) { assert.equal(b.position.length, b.info.length); assert.ok(b.index.every((i) => i < b.info.length / 4)) }
})
test('a block read on its own is the same as in the whole file', () => {
  const data = Int16Array.from([0, 0, 1, 4, 0, 30, -500, -300, 500, -300, 500, 300, -500, 300, 400, 0, 1, 4, 2, 60, -500, -300, 500, -300, 500, 300, -500, 300])
  const list = blocksOf(data)
  assert.deepEqual(list.map((b) => [b.from, b.to]), [[0, 14], [14, 28]])
  assert.deepEqual(build(data.subarray(14, 28)).next().value, [...build(data)][1])
})
test('blocks stand up near the viewer, nearest first, and go when far behind', () => {
  const middles: [number, number][] = [[0, 0], [900, 0], [1300, 0], [2000, 0]]
  assert.deepEqual(choose(middles, new Set(), [800, 0], 1000), { add: [1, 2, 0], drop: [] })
  assert.deepEqual(choose(middles, new Set([0, 1]), [1350, 0], 1000), { add: [2, 3], drop: [] })
  assert.deepEqual(choose(middles, new Set([0]), [1500, 0], 1000).drop, [0])
})
