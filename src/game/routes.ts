import type { XY } from '../geo.ts'

export interface Route { kind: 'river' | 'drain' | 'spill'; path: XY[] }
/** Points every `gap` metres along a line, starting `from` metres in, each with the direction of the line there. */
export function* places(path: XY[], gap: number, from: number) {
  let next = from, done = 0
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1], dx = path[i][0] - ax, dy = path[i][1] - ay, len = Math.hypot(dx, dy)
    for (; next < done + len; next += gap) yield { x: ax + (dx * (next - done)) / len, y: ay + (dy * (next - done)) / len, heading: Math.atan2(dy, dx) }
    done += len
  }
}
