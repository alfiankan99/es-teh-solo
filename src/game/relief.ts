import * as THREE from 'three'
import type { LngLat } from '../data/towers.ts'
import { toLocal, type XY } from '../geo.ts'
import land from './land.json' with { type: 'json' }
import { POOL, RIVERS } from './model.ts'
import data from './water.json' with { type: 'json' }

// The shape of the ground. Heights are metres above the river banks, made stronger so that a few metres can be seen across kilometres.
export const STRONGER = 2.5
const BANK = 2.6 // m above sea, a usual height of the river banks here
export const C = 40 // m, size of a ground cell
const FINE = 4 // m, size of a cell along the water
const rivers = land.rivers as unknown as Record<string, XY[][]>, h = data.height
const ring = (land.outline as LngLat[]).map(toLocal), xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1])
const x0 = Math.floor((Math.min(...xs) - 200) / C) * C, y0 = Math.floor((Math.min(...ys) - 200) / C) * C
const nx = Math.ceil((Math.max(...xs) + 200 - x0) / C) + 1, ny = Math.ceil((Math.max(...ys) + 200 - y0) / C) + 1
const fx = (nx - 1) * (C / FINE) + 1, fy = (ny - 1) * (C / FINE) + 1
const smooth = THREE.MathUtils.smoothstep
const toLine = (x: number, y: number, a: readonly number[], b: readonly number[]) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y)
}
const inside = (x: number, y: number, r: readonly (readonly number[])[]) => {
  let q = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) q = !q
  return q
}

// ---------- distance to the water's edge, negative in the water ----------
const EDGE = 14
const edges = new Float32Array(fx * fy).fill(EDGE), bottoms = new Float32Array(fx * fy), pools = new Map<number, XY[]>() // the reservoir a corner lies in
function mark(path: readonly (readonly number[])[], half: number, depth: number, closed = false) {
  const reach = half + EDGE
  for (let s = 1; s < path.length + (closed ? 1 : 0); s++) {
    const a = path[s - 1], b = path[s % path.length]
    const i0 = Math.max(0, Math.ceil((Math.min(a[0], b[0]) - reach - x0) / FINE)), i1 = Math.min(fx - 1, Math.floor((Math.max(a[0], b[0]) + reach - x0) / FINE))
    const j0 = Math.max(0, Math.ceil((Math.min(a[1], b[1]) - reach - y0) / FINE)), j1 = Math.min(fy - 1, Math.floor((Math.max(a[1], b[1]) + reach - y0) / FINE))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + i * FINE, y = y0 + j * FINE, d = toLine(x, y, a, b) - half, n = j * fx + i
      if (d < edges[n]) { edges[n] = d; bottoms[n] = Math.max(bottoms[n], depth) }
    }
  }
}
for (const k in rivers) for (const l of rivers[k]) mark(l, (RIVERS[k]?.width ?? 24) / 2, RIVERS[k]?.bank ?? 4)
for (const c of data.canals) mark(c.path, c.width / 2, 2)
export { POOL }
for (const l of data.lakes) {
  mark(l.ring, 0, 2, true)
  const lx = l.ring.map((p) => p[0]), ly = l.ring.map((p) => p[1])
  for (let j = Math.max(0, Math.ceil((Math.min(...ly) - y0) / FINE)); y0 + j * FINE < Math.max(...ly) && j < fy; j++) for (let i = Math.max(0, Math.ceil((Math.min(...lx) - x0) / FINE)); x0 + i * FINE < Math.max(...lx) && i < fx; i++)
    if (inside(x0 + i * FINE, y0 + j * FINE, l.ring)) { edges[j * fx + i] = -Math.abs(edges[j * fx + i]); bottoms[j * fx + i] = 2; pools.set(j * fx + i, l.ring as XY[]) }
}
/** Metres to the nearest water, negative in it, and never more than 14. */
export const edge = (x: number, y: number) => {
  const i = Math.round((x - x0) / FINE), j = Math.round((y - y0) / FINE)
  return i < 0 || j < 0 || i >= fx || j >= fy ? EDGE : edges[j * fx + i]
}

// ---------- height ----------
const raw = (x: number, y: number) => {
  const u = Math.max(0, Math.min(h.nx - 1.001, (x - h.west) / h.cell - 0.5)), v = Math.max(0, Math.min(h.ny - 1.001, (y - h.south) / h.cell - 0.5)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, q = h.dm, n = j * h.nx + i
  return ((q[n] * (1 - a) + q[n + 1] * a) * (1 - b) + (q[n + h.nx] * (1 - a) + q[n + h.nx + 1] * a) * b) / 10
}
const lines = Object.values(rivers).flat()
const grid = new Float32Array(nx * ny)
for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
  const x = x0 + i * C, y = y0 + j * C
  if (!inside(x, y, ring)) continue // level with the flat map outside
  let border = Infinity, river = Infinity
  for (let n = 0; n < ring.length; n++) border = Math.min(border, toLine(x, y, ring[n], ring[(n + 1) % ring.length]))
  for (const l of lines) for (let n = 1; n < l.length; n++) river = Math.min(river, toLine(x, y, l[n - 1], l[n]))
  grid[j * nx + i] = STRONGER * (raw(x, y) - BANK) * smooth(border, 40, 320) * smooth(river, 75, 260)
}
/** Height of the ground without the channels cut into it, exactly as the triangles of the ground lie. */
export function height(x: number, y: number) {
  const u = (x - x0) / C, v = (y - y0) / C, i = Math.floor(u), j = Math.floor(v)
  if (i < 0 || j < 0 || i >= nx - 1 || j >= ny - 1) return 0
  const a = u - i, b = v - j, n = j * nx + i, low = grid[n], high = grid[n + nx + 1]
  return a > b ? low + (grid[n + 1] - low) * a + (high - grid[n + 1]) * b : low + (grid[n + nx] - low) * b + (high - grid[n + nx]) * a
}
/** Extra points on a line where the ground bends, so that it lies on the ground. The third number is height above the ground. */
export function drape(path: readonly (readonly number[])[], lift = 0): [number, number, number][] {
  const out: [number, number, number][] = []
  path.forEach((p, s) => {
    const z = p[2] ?? 0
    if (s) {
      const a = path[s - 1], za = a[2] ?? 0, n = Math.ceil(Math.hypot(p[0] - a[0], p[1] - a[1]) / 10)
      let last = 0
      const at = (k: number) => { const f = k / n, x = a[0] + (p[0] - a[0]) * f, y = a[1] + (p[1] - a[1]) * f; return [x, y, height(x, y) + za + (z - za) * f] as const }
      for (let k = 1; k < n; k++) { // keep a point only where leaving it out would show
        const from = at(last), now = at(k), next = at(k + 1)
        if (Math.abs(from[2] + ((next[2] - from[2]) * (k - last)) / (k + 1 - last) - now[2]) > 0.03 || Math.min(edge(now[0], now[1]), edge(next[0], next[1])) < 2) { out.push([now[0], now[1], now[2] + lift]); last = k }
      }
    }
    out.push([p[0], p[1], height(p[0], p[1]) + z + lift])
  })
  return out
}

// ---------- triangles ----------
function mesh(points: number[], dips: number[], index: number[]) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); g.setAttribute('dip', new THREE.Float32BufferAttribute(dips, 1))
  g.setIndex(index); g.computeVertexNormals()
  return g
}
/** The ground, without its channels. */
export const plate = (() => {
  const p: number[] = [], index: number[] = [], used = grid.map((_, n) => (inside(x0 + (n % nx) * C, y0 + Math.floor(n / nx) * C, ring) ? 1 : 0))
  for (let n = 0; n < grid.length; n++) p.push(x0 + (n % nx) * C, y0 + Math.floor(n / nx) * C, grid[n])
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const n = j * nx + i
    let any = 0
    for (let b = -1; b <= 2; b++) for (let a = -1; a <= 2; a++) any += used[n + a + b * nx] ?? 0
    if (any) index.push(n, n + 1, n + nx + 1, n, n + nx + 1, n + nx)
  }
  return mesh(p, Array(grid.length).fill(0), index)
})()
/** Banks and beds: a fine strip along all water. `dip` runs from 0 on the bank to 1 on the bed. */
export const channel = (() => {
  const p: number[] = [], dips: number[] = [], index: number[] = [], id = new Int32Array(fx * fy).fill(-1)
  const corner = (n: number) => {
    if (id[n] >= 0) return id[n]
    const x = x0 + (n % fx) * FINE, y = y0 + Math.floor(n / fx) * FINE, dip = 1 - smooth(edges[n], bottoms[n] > 2.5 ? -5 : -3, 0.5)
    const pool = pools.get(n), top = height(x, y), level = pool ? Math.min(top, ...pool.map((q) => height(...q))) : top // a reservoir has one level bed
    p.push(x, y, top + (level - top) * dip - dip * bottoms[n]); dips.push(dip)
    return (id[n] = dips.length - 1)
  }
  for (let j = 0; j < fy - 1; j++) for (let i = 0; i < fx - 1; i++) {
    const n = j * fx + i
    if (Math.min(edges[n], edges[n + 1], edges[n + fx], edges[n + fx + 1]) > 9) continue
    const [a, b, c, d] = [n, n + 1, n + fx + 1, n + fx].map(corner)
    index.push(a, b, c, a, c, d)
  }
  return mesh(p, dips, index)
})()
/** Red: distance to water. Green: inside Cengkareng. One pixel is 4 m. */
export const mask = (() => {
  const c = new OffscreenCanvas(fx, fy).getContext('2d')!
  c.fillStyle = '#fff'; c.beginPath()
  ring.forEach(([x, y], i) => (i ? c.lineTo((x - x0) / FINE + 0.5, (y - y0) / FINE + 0.5) : c.moveTo((x - x0) / FINE + 0.5, (y - y0) / FINE + 0.5))); c.fill()
  const drawn = c.getImageData(0, 0, fx, fy).data, both = new Uint8Array(fx * fy * 2)
  for (let n = 0; n < fx * fy; n++) { both[n * 2] = Math.max(0, Math.min(255, (edges[n] + 16) * 8)); both[n * 2 + 1] = drawn[n * 4 + 3] }
  const t = new THREE.DataTexture(both, fx, fy, THREE.RGFormat)
  t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true
  return t
})()
/** GLSL: `spot(p)` gives metres to the water and whether a point is inside Cengkareng. */
export const spotShader = `uniform sampler2D mask; vec2 spot(vec2 p) { vec2 s = texture2D(mask, ((p - vec2(${x0}.0, ${y0}.0)) / ${FINE}.0 + 0.5) / vec2(${fx}.0, ${fy}.0)).rg; return vec2(s.r * 255.0 / 8.0 - 16.0, s.g); }`
/** Lay a flat grid of 40 m cells on the ground, keeping its middle on whole cells. */
export function lay(g: THREE.BufferGeometry, x: number, y: number, lift: number) {
  const { position } = g.attributes
  for (let i = 0; i < position.count; i++) position.setZ(i, height(position.getX(i) + x, position.getY(i) + y) + lift)
  position.needsUpdate = true
}
