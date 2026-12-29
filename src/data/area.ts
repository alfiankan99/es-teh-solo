import type { Area } from '../site.ts'
import planting from './planting.json' with { type: 'json' }
import streets from './streets.json' with { type: 'json' }

/** Puri Park View and 1.3 km around it. */
export const area: Area = { streets, planting, outline: null, ground: { file: 'ground.webp', cover: 2800, middle: [0, 0] }, fleet: 1400, relief: null }
