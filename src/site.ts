import type { LngLat } from './data/towers.ts'

export interface Area {
  streets: { roads: { kind: number; oneway: boolean; lanes: number; flyover: boolean; path: number[][] }[]; river: number[][][] }
  planting: { trees: number[][]; parked: number[][] }
  /** Border of the detailed ground; without one it is a disc that fades out. */
  outline: LngLat[] | null
  /** The ground picture: file, metres across, middle in metres from ORIGIN. */
  ground: { file: string; cover: number; middle: number[] }
  fleet: number
  /** The shape of the ground. Without it the ground is flat. */
  relief: typeof import('./game/relief.ts') | null
}
/** The game shows Cengkareng; every other page shows Puri Park View. Only the data that page needs is loaded. */
export const game = globalThis.document?.documentElement.dataset.page === 'game'
export const { streets, planting, outline, ground, fleet, relief } = (await (game ? import('./game/area.ts') : import('./data/area.ts'))).area
/** Height of the ground, metres. */
export const height = relief?.height ?? (() => 0)
