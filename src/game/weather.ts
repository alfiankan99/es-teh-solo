import * as M from './model.ts'

/** Game seconds that pass in a real second: one hour in an hour, in a minute, in a second. */
export const SPEEDS = [1, 60, 3600]
const FIRST = Date.UTC(2027, 2, 1) // Monday 1 March 2027: the rains end, the dry season comes, and the next rains start in November
export const date = (day: number) => new Date(FIRST + day * 86400e3)
export const weekend = (day: number) => date(day).getUTCDay() % 6 === 0
export const dayName = (day: number) => date(day).toLocaleDateString('id-ID', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' })

/** Mulberry32 with its state outside, so a saved game continues with the same luck. */
export function roll(g: { random: number }) { const s = (g.random = (g.random + 0x6d2b79f5) | 0); let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
/** `hot` is the highest temperature of the day without rain, °C. */
export interface Day extends M.Weather { hot: number }
/** Share of rainy days in each month, January first. ESTIMATED after the climate of Jakarta. */
const WET = [0.65, 0.65, 0.5, 0.4, 0.3, 0.2, 0.15, 0.12, 0.15, 0.3, 0.45, 0.55]
/** Of the rainy days: share, least and most mm, least and most hours. Light, moderate, heavy, very heavy (classes of BMKG). The shares are estimated. */
const KINDS = [[0.5, 3, 20, 1, 3], [0.32, 20, 50, 2, 4], [0.14, 50, 100, 3, 6], [0.04, 100, 150, 4, 7]]
/** Random days. Rain falls mostly in the afternoon. */
export function season(seed: number, count = 3650): Day[] {
  const luck = { random: seed }, between = (a: number, b: number) => a + (b - a) * roll(luck)
  return Array.from({ length: count }, (_, day) => {
    const wet = WET[date(day).getUTCMonth()], rainy = roll(luck) < wet
    let r = roll(luck)
    if (wet < 0.35) r *= 0.9 // hardly any extreme rain in the dry months
    const [, least, most, short, long] = KINDS.find(([part]) => (r -= part) < 0) ?? KINDS[0], mm = rainy ? Math.round(between(least, most)) : 0, hours = between(short, long)
    return { mm, hours, start: Math.min(23.5 - hours, roll(luck) < 0.7 ? between(12, 18) : between(0, 23)), up: Math.round(mm * between(0.5, 1.2)), surge: between(0, 0.3), hot: between(31, 36) - wet * 2.5, local: Object.fromEntries(Object.keys(M.DISTRICTS).map((k) => [k, between(0.6, 1.4)])) }
  })
}
/** °C now: warmest at two in the afternoon, cooler while it rains. */
export function heat(days: Day[], t: number) {
  const hour = (t / 3600) % 24, q = days[Math.min(days.length - 1, Math.floor(t / 86400))]
  return q.hot - 7 * (1 - (0.5 + 0.5 * Math.cos(((hour - 14) / 24) * 2 * Math.PI))) - Math.min(4, M.rainAt(days, t) * 0.4)
}
/** How hard it rains now, by mm an hour. */
export const strength = (mm: number) => (mm <= 0 ? '' : mm < 5 ? 'Hujan ringan' : mm < 10 ? 'Hujan sedang' : mm < 20 ? 'Hujan lebat' : 'Hujan sangat lebat')
