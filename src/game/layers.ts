import * as THREE from 'three'
import type { XY } from '../geo.ts'
import { Ribbons } from '../streets3d.ts'
import { scene } from '../towers3d.ts'
import { waterShader, waterUniforms } from '../water.ts'
import { places, type Route } from './routes.ts'
import * as relief from './relief.ts'
import data from './water.json' with { type: 'json' }

// The parts of the map that only exist to be looked at while planning: ground height, reservoirs and canals, and flow arrows.
/** 1 when looking from far away. These layers are then drawn over the roofs, or nobody could see them. */
export const far = { value: 0 }
const vertexShader = 'varying vec2 vUv; varying vec3 vAt; void main() { vUv = uv; vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'

// ---------- ground height ----------
const h = data.height
const heights = new THREE.DataTexture(Uint16Array.from(h.dm, (v) => THREE.DataUtils.toHalfFloat(v / 10)), h.nx, h.ny, THREE.RedFormat, THREE.HalfFloatType)
heights.minFilter = heights.magFilter = THREE.LinearFilter
heights.needsUpdate = true
export const TOP = 7 // m, the height where the colours end
export const terrain = new THREE.Mesh(relief.plate, new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { heights: { value: heights }, far, mask: { value: relief.mask } }, vertexShader,
  fragmentShader: `varying vec3 vAt; uniform sampler2D heights; uniform float far; ${relief.spotShader}
    void main() {
      vec2 here = spot(vAt.xy), vUv = (vAt.xy - vec2(${h.west}.0, ${h.south}.0)) / vec2(${h.nx * h.cell}.0, ${h.ny * h.cell}.0);
      if (here.x < 1.0 || here.y < 0.5) discard;
      float z = texture2D(heights, vUv).r, k = clamp(z / ${TOP}.0, 0.0, 1.0) * 3.0;
      vec3 c = mix(mix(mix(vec3(.17,.32,.62), vec3(.25,.62,.58), min(k, 1.0)), vec3(.93,.85,.48), clamp(k - 1.0, 0.0, 1.0)), vec3(.66,.36,.20), clamp(k - 2.0, 0.0, 1.0));
      c *= 1.0 - 0.45 * (1.0 - smoothstep(0.6, 1.4, abs(fract(z + 0.5) - 0.5) / max(fwidth(z), 1e-4))); // a line at every metre
      gl_FragColor = vec4(pow(c, vec3(2.2)), mix(0.88, 0.7, far));
      #include <colorspace_fragment>
    }`,
}))
terrain.renderOrder = -25; terrain.position.z = 0.05; terrain.visible = false; terrain.frustumCulled = false
scene.add(terrain)

// ---------- reservoirs and canals ----------
const still = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...waterUniforms, far }, vertexShader,
  fragmentShader: `varying vec2 vUv; varying vec3 vAt; uniform float far; ${waterShader}
    void main() {
      gl_FragColor = vec4(mix(shade(vec3(0.05, 0.10, 0.085), vAt.xy, vAt), vec3(0.0, 0.42, 0.42), far), 0.96);
      #include <colorspace_fragment>
    }`,
})
export const reservoirs = new THREE.Group()
scene.add(reservoirs)
const canals = new Ribbons()
for (const c of data.canals) if (!c.stream) canals.add(relief.drape(c.path, -1), c.width)
reservoirs.add(canals.mesh(still, -19))
for (const l of data.lakes) {
  const pool = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(l.ring.map((p) => new THREE.Vector2(...p)))), still)
  pool.position.z = Math.min(...l.ring.map(([x, y]) => relief.height(x, y))) - relief.POOL; pool.renderOrder = -19
  reservoirs.add(pool)
}
/** Small rivers that the water calculation does not follow. */
export const streams = data.canals.filter((c) => c.stream)
export const lakes = data.lakes.flatMap((l) => (l.name ? [{ name: l.name, at: new THREE.Vector3(...l.ring[0] as XY, relief.height(l.ring[0][0], l.ring[0][1]) + 5) }] : []))

// ---------- flow arrows ----------
const MOST = 2500
const shape = new THREE.Shape(([[0.5, 0], [-0.1, 0.42], [-0.1, 0.16], [-0.5, 0.16], [-0.5, -0.16], [-0.1, -0.16], [-0.1, -0.42]] as XY[]).map((p) => new THREE.Vector2(...p)))
export const arrows = new THREE.InstancedMesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }), MOST)
arrows.renderOrder = 8; arrows.visible = false; arrows.frustumCulled = false
scene.add(arrows)
let routes: Route[] = []
export const setRoutes = (next: Route[]) => { routes = next }
const m = new THREE.Matrix4(), tint = new THREE.Color(), COLORS = { river: 0x9fe8ff, drain: 0xffd23d, spill: 0xff4a30 }
arrows.setColorAt(0, tint)
let travelled = 0 // pixels, so the arrows keep one speed on screen
/** `perPixel` is metres per screen pixel. Arrows keep about the same size and distance on screen at every zoom. */
export function moveArrows(dt: number, perPixel: number, middle: XY) {
  if (!arrows.visible) return
  travelled += dt * 30
  const size = Math.max(3, perPixel * 24), gap = 2 ** Math.round(Math.log2(Math.max(12, perPixel * 75)))
  let n = 0
  for (const r of routes) for (const p of places(r.path, gap, (travelled * perPixel) % gap)) {
    if (n === MOST) break
    if (Math.hypot(p.x - middle[0], p.y - middle[1]) > Math.max(600, perPixel * 2500)) continue
    arrows.setMatrixAt(n, m.makeRotationZ(p.heading).scale(new THREE.Vector3(size, size, 1)).setPosition(p.x, p.y, relief.height(p.x, p.y) + 1.5))
    arrows.setColorAt(n++, tint.set(COLORS[r.kind]))
  }
  arrows.count = n
  arrows.instanceMatrix.needsUpdate = true; arrows.instanceColor!.needsUpdate = true
}
