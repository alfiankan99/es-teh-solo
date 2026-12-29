export type LngLat = [number, number]

/** Tower B outline, OpenStreetMap way 507160961 (ODbL). Clockwise, so outside is on the left of each edge. */
export const FOOTPRINT: LngLat[] = [
  [106.7567028, -6.1926449], [106.7568577, -6.1928868], [106.7568199, -6.1929107],
  [106.7568573, -6.1929691], [106.7565659, -6.1931535], [106.7564971, -6.1930461],
  [106.7567134, -6.1929092], [106.7567278, -6.1929001], [106.7566219, -6.1927348],
  [106.7563663, -6.1928965], [106.7562978, -6.1927894], [106.7565618, -6.1926223],
  [106.7565703, -6.1926356], [106.7566006, -6.1926164], [106.7566134, -6.1926363],
  [106.7566462, -6.1926156], [106.7566759, -6.1926619],
]

export const ORIGIN: LngLat = [106.7566, -6.1928]

/** 22 levels is OSM's count. Heights in metres are estimated. Floor 1 is the lobby. */
export const FLOORS = 22
export const LOBBY_HEIGHT = 4
export const FLOOR_HEIGHT = 3

/**
 * ESTIMATED: which wing carries which letter, and how many units sit on each side.
 * No public source gives either. Correct them here and the whole app follows.
 * `edge` is the index in FOOTPRINT where that facade starts. Units are numbered in this order.
 */
export const WINGS = {
  BA: [{ edge: 10, units: 6 }, { edge: 8, units: 6 }],
  BB: [{ edge: 0, units: 5 }, { edge: 7, units: 4 }],
  BC: [{ edge: 5, units: 5 }, { edge: 3, units: 6 }],
}
export type Wing = keyof typeof WINGS

/** Nearby towers, drawn plain. They matter because they shade Tower B. Outlines and levels from OSM. */
export const NEIGHBOURS: { levels: number; ring: LngLat[] }[] = [
  { // way 507160960, Puri Park View A
    levels: 21,
    ring: [[106.7572196, -6.1936481], [106.7569167, -6.193834], [106.7568391, -6.193709], [106.7571258, -6.1935331], [106.757026, -6.1933723], [106.7567734, -6.1935273], [106.756699, -6.1934075], [106.7569509, -6.193253], [106.7569408, -6.1932367], [106.757072, -6.1931562], [106.7574675, -6.1937931], [106.7573532, -6.1938632]],
  },
  { // way 578741014
    levels: 24,
    ring: [[106.7558496, -6.1921646], [106.7560878, -6.1921857], [106.756496, -6.1922219], [106.7565132, -6.1922473], [106.7566486, -6.192466], [106.7563418, -6.1926539], [106.7562188, -6.1924554], [106.7560584, -6.1924412], [106.7558266, -6.1924206]],
  },
  { // way 507177750
    levels: 22,
    ring: [[106.7577224, -6.1944841], [106.7577628, -6.1944499], [106.7575574, -6.1942002], [106.7576601, -6.1941167], [106.7578948, -6.194402], [106.7578652, -6.1944261], [106.7580499, -6.1946416], [106.7579383, -6.1947361]],
  },
  { // way 505529208, Veranda Residence
    levels: 27,
    ring: [[106.7563008, -6.1891457], [106.7564841, -6.1891813], [106.7564143, -6.189536], [106.7562311, -6.1895004]],
  },
]
