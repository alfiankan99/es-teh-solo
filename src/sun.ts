import * as SunCalc from 'suncalc'
import * as THREE from 'three'
import { ORIGIN } from './data/towers.ts'
import type { Unit } from './geo.ts'
import { lightGround } from './ground.ts'
import { blockers, skyLight, sunLight } from './towers3d.ts'
import { waterUniforms } from './water.ts'

const STEP = 10 // minutes

/** Jakarta (UTC+7) wall-clock time, whatever the visitor's own time zone. */
const jakarta = (day: string, minutes: number) => new Date(Date.parse(`${day}T00:00:00+07:00`) + minutes * 60_000)

export function sunAt(day: string, minutes: number) {
  const { azimuth, altitude } = SunCalc.getPosition(jakarta(day, minutes), ORIGIN[1], ORIGIN[0]) // degrees, from north
  const [az, alt] = [azimuth * THREE.MathUtils.DEG2RAD, altitude * THREE.MathUtils.DEG2RAD]
  return {
    azimuth, altitude,
    dir: new THREE.Vector3(Math.sin(az) * Math.cos(alt), Math.cos(az) * Math.cos(alt), Math.sin(alt)),
  }
}

/** `cloud` runs from 0, clear, to 1, storm. */
export function lightScene(day: string, minutes: number, cloud: number) {
  const sun = sunAt(day, minutes)
  const up = THREE.MathUtils.clamp(sun.altitude / 12, 0, 1)
  sunLight.position.copy(sun.dir).multiplyScalar(800).add(sunLight.target.position)
  sunLight.intensity = 3 * up * (1 - 0.88 * cloud)
  waterUniforms.cloud.value = cloud
  waterUniforms.sun.value.copy(sun.dir)
  sunLight.shadow.needsUpdate = true
  sunLight.color.set(0xffb070).lerp(new THREE.Color(0xffffff), THREE.MathUtils.clamp(sun.altitude / 35, 0, 1))
  lightGround(up * (1 - 0.65 * cloud))
  skyLight.intensity = (0.8 + 0.8 * up) * (1 - 0.15 * cloud)
  return sun
}

const ray = new THREE.Raycaster()

/** Hours of direct sun on the unit's window that day, assuming a clear sky. */
export function sunHours(unit: Unit, day: string) {
  const out = new THREE.Vector3(...unit.out, 0)
  const from = new THREE.Vector3(...unit.at, unit.z + 1.6).addScaledVector(out, 0.3)
  let morning = 0, afternoon = 0
  for (let m = 5 * 60; m < 19 * 60; m += STEP) {
    const { dir, altitude } = sunAt(day, m + STEP / 2)
    if (altitude <= 0 || dir.dot(out) <= 0) continue
    ray.set(from, dir)
    if (ray.intersectObjects(blockers, false).length) continue
    if (m < 12 * 60) morning += STEP / 60
    else afternoon += STEP / 60
  }
  return { morning, afternoon }
}
