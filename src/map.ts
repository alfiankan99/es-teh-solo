import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import * as THREE from 'three'
import { ORIGIN } from './data/towers.ts'
import { toLngLat, type Unit } from './geo.ts'
import { outline } from './site.ts'
import { scene, sunLight } from './towers3d.ts'
import { waterUniforms } from './water.ts'

maplibregl.setWorkerUrl(workerUrl)

const OVERVIEW = { center: ORIGIN, zoom: 18, pitch: 66, bearing: 262, elevation: 32 }

// shortcut: OpenFreeMap merges same-height buildings in a tile, so these ids also hide one tower 1 km away,
// and change when public/tiles is replaced by newer tiles. If plain blocks appear inside our towers, look the ids up again.
const DRAWN_BY_US = [5071609600, 5071609610, 5787410142, 5055292082]

export const map = new maplibregl.Map({
  container: 'map',
  ...OVERVIEW,
  maxPitch: 85,
  minZoom: 14,
  dragPan: false, // replaced by the drag handling below
  dragRotate: false,
  boxZoom: false, // it would take Shift-drag
  centerClampedToGround: false,
  canvasContextAttributes: { antialias: true },
  attributionControl: { compact: true },
  style: {
    version: 8,
    sources: {
      // A copy of OpenFreeMap's tiles of 27 December 2026 for about 15 km around, so the map works without internet.
      osm: {
        type: 'vector', tiles: [`${new URL('tiles/', location.href)}{z}/{x}/{y}.pbf`], minzoom: 10, maxzoom: 14, bounds: [106.6, -6.32, 106.9, -6.02],
        attribution: '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank">&copy; OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>',
      },
    },
    sky: { 'sky-color': '#8fbbe0', 'horizon-color': '#e6edf2', 'fog-color': '#dfe6ea', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.85 },
    layers: [
      // Plain colours for the far distance. Within 1.3 km our own textured ground covers all of this.
      { id: 'grass', type: 'background', paint: { 'background-color': '#66743a' } },
      { id: 'built-up', type: 'fill', source: 'osm', 'source-layer': 'landuse', filter: ['in', ['get', 'class'], ['literal', ['residential', 'commercial', 'industrial', 'retail', 'school', 'hospital']]], paint: { 'fill-color': '#8b8a78' } },
      { id: 'green', type: 'fill', source: 'osm', 'source-layer': 'landcover', paint: { 'fill-color': '#66743a' } },
      { id: 'park', type: 'fill', source: 'osm', 'source-layer': 'park', paint: { 'fill-color': '#66743a' } },
      { id: 'water', type: 'fill', source: 'osm', 'source-layer': 'water', paint: { 'fill-color': '#5a5c48' } },
      { id: 'roads', type: 'line', source: 'osm', 'source-layer': 'transportation', filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor']]], paint: { 'line-color': '#55575a', 'line-width': ['interpolate', ['exponential', 2], ['zoom'], 13, ['match', ['get', 'class'], ['motorway', 'trunk'], 0.9, 'minor', 0.25, 0.5], 20, ['match', ['get', 'class'], ['motorway', 'trunk'], 115, 'minor', 32, 64]] } },
      {
        id: 'buildings', type: 'fill-extrusion', source: 'osm', 'source-layer': 'building', minzoom: 14,
        filter: ['!', ['in', ['id'], ['literal', DRAWN_BY_US]]],
        // Tiles for the far view carry no heights, so those buildings get a typical two storeys.
        paint: { 'fill-extrusion-color': ['step', ['coalesce', ['get', 'render_height'], 6], '#c9ab95', 9, '#d3cec5'], 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 1 },
      },
    ],
  },
})
map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right')
// Twice MapLibre's defaults, which feel stuck on a trackpad.
map.scrollZoom.setZoomRate(1 / 50)
map.scrollZoom.setWheelZoomRate(1 / 225)

const blend = (a: number, b: number, k: number) =>
  '#' + [16, 8, 0].map((s) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k).toString(16).padStart(2, '0')).join('')
/** `cloud` runs from 0, clear, to 1, storm; `night` from 0, day, to 1, dark. */
export const setWeather = (cloud: number, night = 0) => {
  const mixHex = (a: number, b: number, k: number) => blend(parseInt(blend(a, b, k).slice(1), 16), 0x101c33, night * 0.85)
  // The flat map outside Cengkareng gets dark too, with a sheet under the 3D scene.
  if (night && !map.getLayer('night') && map.getLayer('towers')) map.addLayer({ id: 'night', type: 'background', paint: { 'background-color': '#0a1430' } }, 'towers')
  if (map.getLayer('night')) map.setPaintProperty('night', 'background-opacity', night * 0.5)
  map.setSky({
    'sky-color': mixHex(0x8fbbe0, 0x59636c, cloud), 'horizon-color': mixHex(0xe6edf2, 0x8b9499, cloud), 'fog-color': mixHex(0xdfe6ea, 0x838c90, cloud),
    'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.85 - 0.45 * cloud,
  })
}

const origin = maplibregl.MercatorCoordinate.fromLngLat(ORIGIN, 0)
const metre = origin.meterInMercatorCoordinateUnits()
const toMercator = new THREE.Matrix4().makeTranslation(origin.x, origin.y, origin.z).scale(new THREE.Vector3(metre, -metre, metre))

/** `onFrame` gets a function that turns a scene point into page pixels, or null when it is behind the camera. */
export function addTowers(beforeFrame: () => void, onFrame: (project: (p: THREE.Vector3) => [number, number] | null) => void) {
  const camera = new THREE.Camera()
  let renderer: THREE.WebGLRenderer
  map.addLayer({
    id: 'towers', type: 'custom', renderingMode: '3d',
    onAdd(_map, gl) {
      renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true })
      renderer.autoClear = false
      renderer.shadowMap.enabled = true
      // MapLibre squeezes depth to leave room for its own layers. In the shadow map that would make every roof shade itself.
      const { shadowMap } = renderer, drawShadows = shadowMap.render.bind(shadowMap)
      shadowMap.render = (...args) => {
        if (!sunLight.shadow.needsUpdate) return drawShadows(...args) // asking for the depth range is slow
        const [near, far] = gl.getParameter(gl.DEPTH_RANGE)
        gl.depthRange(0, 1)
        drawShadows(...args)
        gl.depthRange(near, far)
      }
    },
    render(gl, { defaultProjectionData }) {
      camera.projectionMatrix.fromArray(defaultProjectionData.mainMatrix as unknown as number[]).multiply(toMercator)
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
      // The one point that projects to nowhere on screen is the camera itself.
      const c = new THREE.Vector4(0, 0, 1, 0).applyMatrix4(camera.projectionMatrixInverse)
      waterUniforms.eye.value.set(c.x / c.w, c.y / c.w, c.z / c.w)
      beforeFrame()
      renderer.resetState()
      renderer.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
      renderer.render(scene, camera)
      const { clientWidth: w, clientHeight: h } = map.getCanvas()
      onFrame((p) => {
        const v = new THREE.Vector4(p.x, p.y, p.z, 1).applyMatrix4(camera.projectionMatrix)
        return v.w > 0 ? [((v.x / v.w + 1) / 2) * w, ((1 - v.y / v.w) / 2) * h] : null
      })
    },
  })
}

const still = matchMedia('(prefers-reduced-motion: reduce)')
/** Set while looking out of a window: dragging then turns the head instead of circling the towers. */
let eye: { at: maplibregl.LngLat; height: number } | null = null

function turn(bearing: number, pitch: number) {
  const to = { bearing: map.getBearing() + bearing, pitch: Math.min(85, Math.max(0, map.getPitch() + pitch)) }
  map.jumpTo(eye ? map.calculateCameraOptionsFromCameraLngLatAltRotation(eye.at, eye.height, to.bearing, to.pitch) : to)
}

export function rotate(degrees: number) {
  stop()
  turn(degrees, 0)
}

// Drag to rotate and tilt; right-drag or Shift-drag to move. Two fingers stay with MapLibre (pinch zoom and twist).
const canvas = map.getCanvasContainer()
/** What a plain drag does: move the map like a hand, or turn it. Right-drag and Shift-drag do the other. */
export const drag = { hand: false }
const pointers = new Map<number, { x: number; y: number }>()
canvas.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  canvas.setPointerCapture(e.pointerId)
})
canvas.addEventListener('pointermove', (e) => {
  const last = pointers.get(e.pointerId)
  if (!last) return
  const [dx, dy] = [e.clientX - last.x, e.clientY - last.y]
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pointers.size > 1) return
  if (drag.hand !== (!!(e.buttons & 2) || e.shiftKey)) {
    eye = null
    map.panBy([-dx, -dy], { duration: 0 })
    if (outline) { // stay over the detailed area
      const { lng, lat } = map.getCenter(), clamp = (v: number, i: number) => Math.min(Math.max(v, Math.min(...outline!.map((p) => p[i]))), Math.max(...outline!.map((p) => p[i])))
      map.setCenter([clamp(lng, 0), clamp(lat, 1)])
    }
  } else if (eye) turn(-dx * 0.15, dy * 0.15)
  else turn(dx * 0.35, -dy * 0.25)
})
for (const type of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(type, (e) => pointers.delete(e.pointerId))
canvas.addEventListener('contextmenu', (e) => e.preventDefault())
map.on('zoomstart', (e) => { if (e.originalEvent) eye = null })

let flight = 0
const stop = () => cancelAnimationFrame(flight)
for (const type of ['mousedown', 'wheel', 'touchstart', 'keydown']) map.getContainer().addEventListener(type, stop, { capture: true, passive: true })

/** Own tween, because MapLibre's easeTo ignores `elevation` and every view would come from the same height. */
export function go(to: maplibregl.CameraOptions & { elevation?: number }) {
  stop()
  eye = null
  const end = { center: maplibregl.LngLat.convert(to.center!), zoom: to.zoom!, pitch: to.pitch!, bearing: to.bearing!, elevation: to.elevation ?? 0 }
  const from = { center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing(), elevation: map.getCenterElevation() }
  const swing = ((end.bearing - from.bearing + 540) % 360) - 180
  const began = performance.now()
  const step = () => {
    const t = still.matches ? 1 : Math.min((performance.now() - began) / 2200, 1)
    const k = t * t * (3 - 2 * t)
    const mix = (a: number, b: number) => a + (b - a) * k
    map.jumpTo({
      center: [mix(from.center.lng, end.center.lng), mix(from.center.lat, end.center.lat)],
      zoom: mix(from.zoom, end.zoom), pitch: mix(from.pitch, end.pitch),
      bearing: from.bearing + swing * k, elevation: mix(from.elevation, end.elevation),
    })
    if (t < 1) flight = requestAnimationFrame(step)
  }
  step()
}

export const showEstate = () => go(OVERVIEW)

const point = (u: Unit, metresOut: number) => new maplibregl.LngLat(...toLngLat([u.at[0] + u.out[0] * metresOut, u.at[1] + u.out[1] * metresOut]))

/** Look back at the unit from outside. */
export const showUnit = (u: Unit) => go(map.calculateCameraOptionsFromTo(point(u, 110), u.z + 45, point(u, 0), u.z))

/** Stand on the unit's balcony at eye height and look out, slightly down. */
export function showView(u: Unit) {
  const at = point(u, 1.4)
  go(map.calculateCameraOptionsFromTo(at, u.z + 1.6, point(u, 61.4), u.z + 1.6 - 10))
  eye = { at, height: u.z + 1.6 }
}
