import { fleet, height, relief, streets } from './site.ts'
import type { LngLat } from './data/towers.ts'
import { toLocal, type XY } from './geo.ts'

/** kind: 0 toll road, 1 main road, 2 neighbourhood street. lanes: per direction. Data © OpenStreetMap contributors. */
export interface Road { kind: number; oneway: boolean; lanes: number; path: [number, number, number][]; raised: boolean }

export const LANE = [3.4, 3.1, 2.1]
const SPEED = [20, 10, 5] // m/s
const DECK = 7

/** Splits long stretches, so a flyover can rise and fall smoothly between its two ends. */
function raise(path: XY[]): [number, number, number][] {
  const fine: XY[] = [path[0]]
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]]
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8)
    for (let k = 1; k <= n; k++) fine.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
  }
  const at = [0]
  for (let i = 1; i < fine.length; i++) at.push(at[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]))
  return fine.map(([x, y], i) => {
    const t = Math.min(1, Math.min(at[i], at[at.length - 1] - at[i]) / 90)
    return [x, y, DECK * t * t * (3 - 2 * t)]
  })
}

export const roads: Road[] = streets.roads.map((r) => {
  const flat = (r.path as LngLat[]).map(toLocal)
  const path: Road['path'] = r.flyover ? raise(flat) : flat.map(([x, y], i) => [x, y, r.path[i][2] ?? 0])
  return { ...r, raised: path.some((p) => p[2] > 0), path: relief ? relief.drape(path, 0.12) : path }
})
export const river: XY[][] = (streets.river as LngLat[][]).map((line) => line.map(toLocal))

/** One direction of travel between two junctions. */
interface Link { kind: number; oneway: boolean; lanes: number; path: Road['path']; at: number[]; length: number; next: Link[]; queues: Vehicle[][] }
export interface Vehicle {
  bike: boolean; link: Link; lane: number; along: number; speed: number; pace: number; waited: number
  x: number; y: number; z: number; heading: number; placed: boolean
}

const key = (p: readonly number[]) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`

export const links: Link[] = (() => {
  const uses = new Map<string, number>()
  for (const { path } of roads) path.forEach((p, i) => uses.set(key(p), (uses.get(key(p)) ?? 0) + (i === 0 || i === path.length - 1 ? 2 : 1)))
  const all: Link[] = []
  const add = (r: Road, path: Road['path']) => {
    const at = [0]
    for (let i = 1; i < path.length; i++) at.push(at[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]))
    const length = at[at.length - 1]
    if (length > 0.5) all.push({ kind: r.kind, oneway: r.oneway, lanes: r.lanes, path, at, length, next: [], queues: Array.from({ length: r.lanes }, () => []) })
  }
  for (const r of roads) {
    let from = 0
    for (let i = 1; i < r.path.length; i++) {
      if (uses.get(key(r.path[i]))! < 2) continue
      const piece = r.path.slice(from, i + 1)
      add(r, piece)
      if (!r.oneway) add(r, [...piece].reverse())
      from = i
    }
  }
  const starts = new Map<string, Link[]>()
  for (const l of all) starts.set(key(l.path[0]), [...(starts.get(key(l.path[0])) ?? []), l])
  for (const l of all) {
    const out = starts.get(key(l.path[l.path.length - 1])) ?? []
    const onward = out.filter((n) => key(n.path[n.path.length - 1]) !== key(l.path[0]))
    l.next = onward.length ? onward : out // turn round only at a dead end
  }
  return all
})()

const pick = <T,>(items: T[], weight: (t: T) => number): T => {
  let r = Math.random() * items.reduce((s, t) => s + weight(t), 0)
  return items.find((t) => (r -= weight(t)) <= 0) ?? items[items.length - 1]
}
const BUSY = [3, 1, 0.12]
const room = (l: Link) => l.length * l.lanes * BUSY[l.kind]

const arrivals = new Set(links.flatMap((l) => l.next))
/** Main roads coming in from the edge of the map. */
const entries = links.filter((l) => l.kind < 2 && !arrivals.has(l))

const size = (v: Vehicle) => (v.bike ? 3 : 6.5)

function enter(v: Vehicle, link: Link, along: number) {
  v.link = link
  v.lane = Math.min(link.lanes - 1, v.lane)
  v.along = along
  v.waited = 0
  const q = link.queues[v.lane]
  const i = q.findIndex((o) => o.along < along)
  q.splice(i < 0 ? q.length : i, 0, v) // front of the queue first
}

export const vehicles: Vehicle[] = []

/** Share of the full fleet on the road, by minute of the day: quiet at noon, full in both rush hours. */
export const demand = (minutes: number) =>
  0.4 + 0.6 * Math.max(Math.exp(-(((minutes - 450) / 70) ** 2)), Math.exp(-(((minutes - 1050) / 90) ** 2)))

export const FLEET = fleet

export function setDemand(minutes: number) {
  const want = Math.round(FLEET * demand(minutes))
  while (vehicles.length > want) {
    const v = vehicles.pop()!
    const q = v.link.queues[v.lane]
    q.splice(q.indexOf(v), 1)
  }
  while (vehicles.length < want) {
    const link = pick(links, room)
    const v: Vehicle = { bike: link.kind > 0 && Math.random() < 0.6, link, lane: Math.floor(Math.random() * link.lanes), along: 0, speed: 0, pace: 0.8 + Math.random() * 0.4, waited: 0, x: 0, y: 0, z: 0, heading: 0, placed: false }
    enter(v, link, Math.random() * link.length)
    vehicles.push(v)
  }
}

function onward(v: Vehicle): Link {
  const { link } = v
  // Motorbikes are not allowed on Indonesian toll roads.
  const next = link.next.filter((n) => !(v.bike && n.kind === 0))
  if (!next.length) return pick(v.bike ? entries.filter((l) => l.kind > 0) : entries, (l) => (l.kind ? 1 : 5) * l.lanes)
  return pick(next, (n) => [30, 5, 0.5][n.kind] * n.lanes)
}

function place(v: Vehicle, dt: number) {
  const { path, at, oneway, lanes, kind } = v.link
  let i = 1
  while (i < path.length - 1 && at[i] < v.along) i++
  const [a, b] = [path[i - 1], path[i]]
  const step = at[i] - at[i - 1] || 1
  const t = (v.along - at[i - 1]) / step
  const [dx, dy] = [(b[0] - a[0]) / step, (b[1] - a[1]) / step]
  // Indonesia drives on the left. (-dy, dx) points left of travel.
  const left = (oneway ? v.lane - (lanes - 1) / 2 : v.lane + 0.5) * LANE[kind] + (v.bike ? 0.7 : 0)
  const x = a[0] + (b[0] - a[0]) * t - dy * left
  const y = a[1] + (b[1] - a[1]) * t + dx * left
  const z = a[2] + (b[2] - a[2]) * t
  const heading = Math.atan2(dy, dx)
  // Ease towards the exact spot, so corners and lane changes are curves rather than jumps.
  const k = v.placed ? 1 - Math.exp(-dt * 5) : 1
  v.x += (x - v.x) * k
  v.y += (y - v.y) * k
  v.z += (z - v.z) * k
  v.heading += Math.atan2(Math.sin(heading - v.heading), Math.cos(heading - v.heading)) * k
  v.placed = true
}

/** How fast a vehicle dares to go through water this deep: slow from 10 cm, stalled at 30 cm (motorbikes 20). */
const wade = (depth: number, bike: boolean) => (depth < 0.1 ? 1 : Math.max(0, 0.5 * (1 - (depth - 0.1) / (bike ? 0.1 : 0.2))))

export function stepTraffic(dt: number, waterAt: (x: number, y: number) => number = () => 0) {
  for (const link of links)
    for (const q of link.queues) {
      for (let i = 0; i < q.length; i++) {
        const v = q[i], ahead = q[i - 1]
        const gap = ahead ? ahead.along - v.along - size(ahead) : Infinity
        const want = Math.max(0, Math.min(SPEED[link.kind] * v.pace * (v.z - height(v.x, v.y) > 1 ? 1 : wade(waterAt(v.x, v.y), v.bike)), gap * 0.9))
        v.speed += Math.max(-9 * dt, Math.min(2.5 * dt, want - v.speed))
        v.along += Math.min(v.speed * dt, Math.max(0, gap))
      }
    }
  for (const v of vehicles) {
    if (v.along >= v.link.length) {
      const next = onward(v)
      const last = next.queues[Math.min(next.lanes - 1, v.lane)].at(-1)
      // Wait for space, but not forever: a full ring of junctions would otherwise lock up.
      if (last && last !== v && last.along < size(last) && v.waited < 4) {
        v.along = v.link.length
        v.speed = 0
        v.waited += dt
      } else {
        const over = v.along - v.link.length
        if (!v.link.next.includes(next)) v.placed = false // left the map: comes back in at its edge
        const q = v.link.queues[v.lane]
        q.splice(q.indexOf(v), 1)
        enter(v, next, Math.min(over, next.length))
      }
    }
    place(v, dt)
  }
}
