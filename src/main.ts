import * as THREE from 'three'
import { FLOORS, WINGS, type Wing } from './data/towers.ts'
import { compass, heightOf, parseUnit, unitsOn, type Unit } from './geo.ts'
import { controls, report, reset, state } from './flood.ts'
import { drawFlood, moveFlood } from './flood3d.ts'
import { drawRain } from './rain.ts'
import { addTowers, map, rotate, setWeather, showEstate, showUnit, showView } from './map.ts'
import { lightScene, sunHours } from './sun.ts'
import { moveStreets } from './streets3d.ts'
import { highlight } from './towers3d.ts'
import { setDemand, vehicles } from './traffic.ts'
import './style.css'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const search = $<HTMLInputElement>('unit'), day = $<HTMLInputElement>('day'), time = $<HTMLInputElement>('time')
const wings = Object.keys(WINGS) as Wing[]
let unit: Unit | null = null

const hours = (h: number) => (h < 0.1 ? 'none' : `${h.toFixed(1)} h`)

function drawSun() {
  if (!day.value) return // the date field is briefly empty while someone types in it
  const minutes = Number(time.value)
  const { azimuth, altitude } = lightScene(day.value, minutes, cloud())
  const clock = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
  $('clock').textContent = clock
  time.setAttribute('aria-valuetext', clock)
  $('sun').textContent = altitude > 0 ? `Sun in the ${compass(azimuth).toLowerCase()}, ${Math.round(altitude)}° up` : 'Sun is below the horizon'
  map.setLight({ anchor: 'map', position: [1.5, azimuth, 90 - Math.max(altitude, 5)], intensity: 0.35 * (1 - 0.6 * cloud()) })
  setDemand(minutes)
  $('traffic').textContent = `${vehicles.length} vehicles on the road`
  if (!play.checked) moveStreets(0) // place the changed traffic even while paused
  map.triggerRepaint()
}

function drawUnit() {
  $('result').hidden = !unit
  if (!unit || !day.value) return
  const sun = sunHours(unit, day.value)
  $('name').textContent = unit.id
  $('facing').textContent = `${compass(unit.bearing)} (${Math.round(unit.bearing)}°)`
  $('height').textContent = `about ${unit.z} m`
  $('morning').textContent = hours(sun.morning)
  $('afternoon').textContent = hours(sun.afternoon)
}

function select(next: Unit) {
  unit = next
  search.value = unit.id
  $('error').textContent = ''
  search.removeAttribute('aria-invalid')
  highlight(unit)
  drawUnit()
  showUnit(unit)
}

$('find').addEventListener('submit', (e) => {
  e.preventDefault()
  const found = parseUnit(search.value)
  if (found) return select(found)
  $('error').textContent = `No such unit. Use tower-floor-unit, such as BB-18-05. Floors run 2 to ${FLOORS}; units go up to ${wings.map((w) => `${unitsOn(w, 2).length} in ${w}`).join(', ')}.`
  search.setAttribute('aria-invalid', 'true')
})
$('view').addEventListener('click', () => {
  if (!unit) return
  highlight(null) // the marker would fill the window
  showView(unit)
})
$('outside').addEventListener('click', () => unit && select(unit))
$('left').addEventListener('click', () => rotate(-20))
$('right').addEventListener('click', () => rotate(20))
$('estate').addEventListener('click', showEstate)
time.addEventListener('input', drawSun)
day.addEventListener('input', () => { drawSun(); drawUnit() })

const debit = $<HTMLInputElement>('debit'), rain = $<HTMLInputElement>('rainfall')
const cloud = () => Math.min(1, controls.rain / 50)

function tellFlood() {
  const { river, towers, hectares } = report()
  const cm = (m: number) => `${Math.round(m * 100)} cm`
  $('river').textContent = river < 0 ? `${(-river).toFixed(1)} m below the bank` : `${cm(river)} over the bank`
  $('river').classList.toggle('alarm', river >= 0)
  $('deep').textContent = towers < 0.03 ? 'dry' : `${cm(towers)} deep`
  $('deep').classList.toggle('alarm', towers >= 0.1)
  $('area').textContent = `${Math.round(hectares)} ha`
  $('elapsed').textContent = `${Math.floor(state.minutes / 60)} h ${String(Math.floor(state.minutes % 60)).padStart(2, '0')} min`
}

function setFlood() {
  controls.debit = Number(debit.value)
  controls.rain = Number(rain.value)
  $('debitNow').textContent = `${debit.value} m³/s`
  $('rainNow').textContent = controls.rain ? `${rain.value} mm/h` : 'none'
  setWeather(cloud())
  drawRain(0)
  drawSun()
}
for (const slider of [debit, rain]) slider.addEventListener('input', setFlood)
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-debit]'))
  button.addEventListener('click', () => {
    debit.value = button.dataset.debit!
    rain.value = button.dataset.rain!
    play.checked = true // the point of a preset is to watch it happen
    setFlood()
  })
$('clear').addEventListener('click', () => {
  debit.value = '20'
  rain.value = '0'
  setFlood()
  reset()
  drawFlood()
  tellFlood()
})

const play = $<HTMLInputElement>('play')
play.checked = !matchMedia('(prefers-reduced-motion: reduce)').matches
play.addEventListener('change', () => map.triggerRepaint())

THREE.DefaultLoadingManager.onLoad = () => map.triggerRepaint() // the ground image may arrive while paused

let last = 0, told = 0
function animate() {
  const now = performance.now()
  if (play.checked) {
    const dt = Math.min((now - last) / 1000, 0.1)
    moveFlood(dt)
    moveStreets(dt)
    drawRain(dt)
    if (now - told > 400) { told = now; tellFlood() }
    map.triggerRepaint()
  }
  last = now
}

const labels = wings.map((wing) => {
  const ends = unitsOn(wing, FLOORS)
  const x = ends.reduce((s, u) => s + u.at[0], 0) / ends.length
  const y = ends.reduce((s, u) => s + u.at[1], 0) / ends.length
  const el = document.createElement('span')
  el.className = 'label'
  el.textContent = wing
  $('labels').append(el)
  return { el, at: new THREE.Vector3(x, y, heightOf(FLOORS) + 9) }
})

day.value = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())
map.on('load', () => {
  addTowers(animate, (project) => {
    for (const { el, at } of labels) {
      const p = project(at)
      el.hidden = !p
      if (p) el.style.transform = `translate(${p[0]}px, ${p[1]}px) translate(-50%, -50%)`
    }
  })
  drawFlood()
  setFlood()
  tellFlood()
})
