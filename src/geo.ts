import { FLOORS, FLOOR_HEIGHT, FOOTPRINT, LOBBY_HEIGHT, ORIGIN, WINGS, type LngLat, type Wing } from './data/towers.ts'

export type XY = [number, number]
const M_PER_DEG = (Math.PI / 180) * 6371008.8
const M_PER_DEG_LNG = M_PER_DEG * Math.cos((ORIGIN[1] * Math.PI) / 180)

/** Metres east and north of ORIGIN. */
export const toLocal = ([lng, lat]: LngLat): XY => [(lng - ORIGIN[0]) * M_PER_DEG_LNG, (lat - ORIGIN[1]) * M_PER_DEG]
export const toLngLat = ([x, y]: XY): LngLat => [ORIGIN[0] + x / M_PER_DEG_LNG, ORIGIN[1] + y / M_PER_DEG]

export const heightOf = (levels: number) => LOBBY_HEIGHT + (levels - 1) * FLOOR_HEIGHT
export const floorBase = (floor: number) => heightOf(floor - 1)

export interface Unit {
  id: string
  wing: Wing
  floor: number
  no: number
  /** Middle of the unit's outer wall, metres. */
  at: XY
  z: number
  width: number
  /** Unit vectors: along the wall, and straight out of it. */
  along: XY
  out: XY
  /** Compass bearing the unit looks towards, degrees from north. */
  bearing: number
}

const ring = FOOTPRINT.map(toLocal)

export function unitsOn(wing: Wing, floor: number): Unit[] {
  const units: Unit[] = []
  for (const face of WINGS[wing]) {
    const a = ring[face.edge]
    const b = ring[(face.edge + 1) % ring.length]
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    const along: XY = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
    const out: XY = [-along[1], along[0]]
    const width = length / face.units
    for (let i = 0; i < face.units; i++) {
      const no = units.length + 1
      const d = (i + 0.5) * width
      units.push({
        id: `${wing}-${String(floor).padStart(2, '0')}-${String(no).padStart(2, '0')}`,
        wing, floor, no, width, along, out,
        at: [a[0] + along[0] * d, a[1] + along[1] * d],
        z: floorBase(floor),
        bearing: ((Math.atan2(out[0], out[1]) * 180) / Math.PI + 360) % 360,
      })
    }
  }
  return units
}

/** Accepts "BB-18-05", "bb 18 5" or "BB/18/05". Returns null when there is no such unit. */
export function parseUnit(text: string): Unit | null {
  const m = /^\s*(B[ABC])[\s/-]*(\d{1,2})[\s/-]+(\d{1,2})\s*$/i.exec(text)
  if (!m) return null
  const floor = Number(m[2])
  if (floor < 2 || floor > FLOORS) return null
  return unitsOn(m[1].toUpperCase() as Wing, floor)[Number(m[3]) - 1] ?? null
}

const NAMES = ['North', 'North-east', 'East', 'South-east', 'South', 'South-west', 'West', 'North-west']
export const compass = (bearing: number) => NAMES[Math.round(bearing / 45) % 8]
