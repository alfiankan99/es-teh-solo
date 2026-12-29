import type { LngLat } from '../data/towers.ts'
import type { Area } from '../site.ts'
import land from './land.json' with { type: 'json' }
import * as relief from './relief.ts'
import planting from './planting.json' with { type: 'json' }
import streets from './streets.json' with { type: 'json' }

/** All of Cengkareng. */
export const area: Area = { streets, planting, outline: land.outline as LngLat[], ground: { file: 'ground-cengkareng.webp', cover: 8200, middle: [-1868.2, 4414.4] }, fleet: 2600, relief }
