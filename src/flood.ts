import terrain from './data/terrain.json' with { type: 'json' }
import { river } from './traffic.ts'

/**
 * Shallow-water flood model: the local inertial scheme of Bates et al. (2010), as used by LISFLOOD-FP.
 * Ground heights are open elevation data smoothed to look past the roofs, so treat depths as illustrative.
 */
export const N = 200
export const CELL = 8 // metres
export const SPAN = N * CELL
const G = 9.81
/** ESTIMATED: no published cross-section was found for this stretch. */
const CHANNEL_WIDTH = 27, CHANNEL_DEPTH = 3.4, SHIFT = -4
/** Rain the street drains can carry away, mm/h. ESTIMATED. */
const DRAINS = 20
/**
 * The elevation data partly measures roofs, so it exaggerates how fast the land climbs away from the river.
 * CALIBRATED so a major flood puts 30 cm or more on Jalan Pesanggrahan, as reported in March 2025.
 */
const RELIEF = 0.12
const ROUGH_LAND = 0.07, ROUGH_RIVER = 0.033

export const controls = { debit: 20, rain: 0 }

const line = river[0]
const chain = [0]
for (let i = 1; i < line.length; i++) chain.push(chain[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]))

/** Distance to the river's middle, and how far downstream that is. */
function toRiver(x: number, y: number) {
  let best = Infinity, along = 0
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], dx = line[i][0] - ax, dy = line[i][1] - ay
    const l2 = dx * dx + dy * dy || 1, l = Math.sqrt(l2)
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2))
    const d = Math.hypot(ax + dx * t - (dy / l) * SHIFT - x, ay + dy * t + (dx / l) * SHIFT - y)
    if (d < best) { best = d; along = chain[i - 1] + t * l }
  }
  return { d: best, along }
}

function landHeight(x: number, y: number) {
  const { step, size, height } = terrain
  const u = Math.max(0, Math.min(size - 1.001, x / step + (size - 1) / 2)), v = Math.max(0, Math.min(size - 1.001, y / step + (size - 1) / 2))
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j
  const h = (p: number, q: number) => height[q * size + p]
  return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b
}

const bed = new Float32Array(N * N)
export const isRiver = new Uint8Array(N * N)
const rough = new Float32Array(N * N)
const depth = new Float32Array(N * N)
/** Flow per metre of width across each cell's east and north side. */
const qx = new Float32Array(N * N), qy = new Float32Array(N * N)
const inflow: number[] = [], outflow: number[] = []

for (let j = 0; j < N; j++)
  for (let i = 0; i < N; i++) {
    const k = j * N + i, x = (i + 0.5) * CELL - SPAN / 2, y = (j + 0.5) * CELL - SPAN / 2
    const { d, along } = toRiver(x, y)
    const bank = terrain.bankStart + terrain.bankSlope * along
    const near = Math.exp(-((d / 60) ** 2))
    // The elevation data is too coarse for the banks, so they follow an even slope along the river.
    const rise = Math.max(-0.5, (landHeight(x, y) - bank) * RELIEF)
    const land = bank + rise * (1 - near) + 0.15 * near
    isRiver[k] = d < CHANNEL_WIDTH / 2 ? 1 : 0
    bed[k] = isRiver[k] ? bank - CHANNEL_DEPTH : land
    rough[k] = isRiver[k] ? ROUGH_RIVER : ROUGH_LAND
    if (i > 0 && j > 0 && i < N - 1 && j < N - 1) continue
    if (isRiver[k] && along < chain[chain.length - 1] / 2) inflow.push(k)
    else outflow.push(k)
  }

export const state = { minutes: 0 }

export function reset() {
  qx.fill(0); qy.fill(0)
  const start = (controls.debit * ROUGH_RIVER / (CHANNEL_WIDTH * Math.sqrt(-terrain.bankSlope))) ** 0.6
  for (let k = 0; k < depth.length; k++) depth[k] = isRiver[k] ? start : 0
  state.minutes = 0
}
reset()

const old = new Float32Array(N * N)
/** Share of a cell's own flow kept each step; the rest comes from its neighbours. Damps ripples (de Almeida et al., 2012). */
const KEEP = 0.8

function sweep(q: Float32Array, next: number, iMax: number, jMax: number, dt: number) {
  old.set(q)
  for (let j = 0; j < jMax; j++)
    for (let i = 0; i < iMax; i++) {
      const a = j * N + i, b = a + next
      const da = depth[a], db = depth[b]
      if (da < 0.001 && db < 0.001) { q[a] = 0; continue }
      const sa = bed[a] + da, sb = bed[b] + db
      const h = Math.max(sa, sb) - Math.max(bed[a], bed[b])
      if (h < 0.001) { q[a] = 0; continue }
      const wet = isRiver[a] & isRiver[b]
      const n = wet ? ROUGH_RIVER : ROUGH_LAND
      // Dry or unlike neighbours would act as a brake on the river along its banks, so they count as equal.
      const like = (k: number) => (k >= 0 && (isRiver[k] & isRiver[k + next]) === wet && old[k] ? old[k] : old[a])
      const flow = KEEP * old[a] + ((1 - KEEP) / 2) * (like(a - next) + like(a + next))
      let f = (flow - (G * h * dt * (sb - sa)) / CELL) / (1 + (G * dt * n * n * Math.abs(q[a])) / (h * h * Math.cbrt(h)))
      // A side may take at most a quarter of the water in the cell it drains, so depth never goes negative.
      const most = ((f > 0 ? da : db) * CELL) / (4 * dt)
      if (f > most) f = most
      else if (f < -most) f = -most
      q[a] = f
    }
}

/** Advances the water by `seconds` of simulated time. */
export function stepFlood(seconds: number) {
  state.minutes += seconds / 60
  while (seconds > 0) {
    let deepest = 0.5
    for (let k = 0; k < depth.length; k++) if (depth[k] > deepest) deepest = depth[k]
    const dt = Math.min(seconds, (0.6 * CELL) / Math.sqrt(G * deepest))
    seconds -= dt
    sweep(qx, 1, N - 1, N, dt)
    sweep(qy, N, N, N - 1, dt)
    const rain = (controls.rain / 3.6e6) * dt, drain = (DRAINS / 3.6e6) * dt
    for (let j = 0, k = 0; j < N; j++)
      for (let i = 0; i < N; i++, k++) {
        const net = (i ? qx[k - 1] : 0) - (i < N - 1 ? qx[k] : 0) + (j ? qy[k - N] : 0) - (j < N - 1 ? qy[k] : 0)
        depth[k] = Math.max(0, depth[k] + (net * dt) / CELL + rain - (isRiver[k] ? 0 : drain))
      }
    for (const k of inflow) depth[k] += (controls.debit * dt) / (inflow.length * CELL * CELL)
    for (const k of outflow) {
      const h = depth[k]
      depth[k] -= Math.min(h, (h ** (5 / 3) / rough[k]) * Math.sqrt(-terrain.bankSlope) * (dt / CELL))
    }
  }
}

/** Water above ground level: on the river, only what stands above its banks. */
export const above = (k: number) => (isRiver[k] ? Math.max(0, depth[k] - CHANNEL_DEPTH) : depth[k])
export const velocity = (k: number): [number, number] => {
  const h = Math.max(depth[k], 0.05)
  return [qx[k] / h, qy[k] / h]
}
const cellAt = (x: number, y: number) => {
  const i = Math.floor((x + SPAN / 2) / CELL), j = Math.floor((y + SPAN / 2) / CELL)
  return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i
}
export const depthAt = (x: number, y: number) => {
  const k = cellAt(x, y)
  return k < 0 ? 0 : above(k)
}

const byTowers: number[] = [], riverHere: number[] = []
for (let k = 0; k < N * N; k++) {
  const r = Math.hypot(((k % N) + 0.5) * CELL - SPAN / 2, (Math.floor(k / N) + 0.5) * CELL - SPAN / 2)
  if (isRiver[k] && r < 150) riverHere.push(k)
  if (!isRiver[k] && r < 45) byTowers.push(k)
}
export function report() {
  let wet = 0
  for (let k = 0; k < N * N; k++) if (!isRiver[k] && depth[k] > 0.1) wet++
  return {
    /** Metres; negative is below the bank. */
    river: riverHere.reduce((s, k) => s + depth[k], 0) / riverHere.length - CHANNEL_DEPTH,
    towers: byTowers.reduce((s, k) => s + depth[k], 0) / byTowers.length,
    hectares: (wet * CELL * CELL) / 10_000,
    volume: depth.reduce((s, d) => s + d, 0) * CELL * CELL,
  }
}
