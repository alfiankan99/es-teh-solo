import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { City } from './city.ts'
import { frames } from './frames.ts'
import { drawIcons } from './icons.ts'
import type { Stage } from './street.ts'
import './storyboard.css'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const canvas = $<HTMLCanvasElement>('view'), hud = $('hud')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
renderer.shadowMap.enabled = true

const icons = drawIcons(renderer)

const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.5, 400), orbit = new OrbitControls(camera, $('stage'))
orbit.enablePan = false; orbit.maxPolarAngle = 1.5
let steer = false
orbit.addEventListener('start', () => { steer = true })

let now = 0, stage: Stage | City, began = 0, tags: { el: HTMLElement; at: THREE.Vector3 }[] = []
const KEY = 'siaga-barat-3d'
let saved: Record<string, { mark?: string; note?: string }> = {}
try { saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { /* a private window simply starts empty */ }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)) } catch { /* not saved, still usable */ } }

const v = (a: number[]) => new THREE.Vector3(...a as [number, number, number])
function free(scene: THREE.Scene) { // the kit shares its shapes between scenes; three.js uploads them again when next needed
  scene.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) { o.geometry.dispose(); if (o instanceof THREE.InstancedMesh) o.dispose() } if (o instanceof THREE.DirectionalLight) o.dispose() })
}

function show(i: number) {
  now = (i + frames.length) % frames.length
  const f = frames[now]
  if (stage) free(stage.scene)
  stage = f.make()
  began = performance.now(); steer = false
  orbit.target.copy(v(f.look)); camera.position.copy(v(f.from)); orbit.update()
  hud.innerHTML = f.hud
  hud.querySelectorAll<HTMLImageElement>('[data-icon]').forEach((q) => { q.src = icons[q.dataset.icon!] })
  tags = (f.says ?? []).map(([a, text]) => { const el = document.createElement('div'); el.className = 'say'; el.textContent = text; hud.append(el); return { el, at: stage.anchors[a] } })
  $('count').textContent = `${now + 1} / ${frames.length}`
  $('title').textContent = f.title
  $('note').textContent = f.note
  $('why').textContent = f.why
  const s = saved[f.title] ?? {}
  document.querySelectorAll<HTMLInputElement>('[name=mark]').forEach((r) => { r.checked = r.value === s.mark })
  $<HTMLTextAreaElement>('comment').value = s.note ?? ''
  $('done').textContent = ''
  list()
  history.replaceState(null, '', `#${now + 1}`)
}
function list() {
  $('strip').querySelectorAll('button').forEach((b, i) => { b.setAttribute('aria-current', String(i === now)); b.dataset.mark = saved[frames[i].title]?.mark ?? '' })
}
frames.forEach((f, i) => { const b = document.createElement('button'); b.textContent = String(i + 1); b.title = f.title; b.setAttribute('aria-label', `Frame ${i + 1}: ${f.title}`); b.onclick = () => show(i); $('strip').append(b) })

document.querySelectorAll<HTMLInputElement>('[name=mark]').forEach((r) => r.addEventListener('change', () => { (saved[frames[now].title] ??= {}).mark = r.value; keep(); list() }))
$('comment').addEventListener('input', () => { (saved[frames[now].title] ??= {}).note = $<HTMLTextAreaElement>('comment').value; keep() })
$('prev').onclick = () => show(now - 1)
$('next').onclick = () => show(now + 1)
$('full').onclick = () => { void $('stage').requestFullscreen?.() }
$('copy').onclick = async () => {
  const lines = frames.flatMap((f, i) => { const s = saved[f.title]; return s?.mark || s?.note?.trim() ? [`Frame ${i + 1} (${f.title}): ${s.mark ?? 'Comment'}${s.note?.trim() ? `. ${s.note.trim()}` : ''}`] : [] })
  if (!lines.length) { $('done').textContent = 'Nothing marked yet.'; return }
  try { await navigator.clipboard.writeText(`3D storyboard review\n${lines.join('\n')}`); $('done').textContent = `Copied ${lines.length} of ${frames.length} frames.` } catch { $('done').textContent = 'The browser blocked copying.' }
}
addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).matches('textarea, input')) return
  if (e.key === 'ArrowRight') show(now + 1)
  if (e.key === 'ArrowLeft') show(now - 1)
})

const still = matchMedia('(prefers-reduced-motion: reduce)').matches
let last = performance.now()
function loop(time: number) {
  requestAnimationFrame(loop)
  const dt = Math.min((time - last) / 1000, 0.1), t = still ? 6 : Math.max(0, time - began) / 1000 + 3, f = frames[now]
  last = time
  const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(devicePixelRatio, 2)
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { renderer.setPixelRatio(dpr); renderer.setSize(w, h, false) }
  if (!steer) { const k = still ? 0.5 : 0.5 - Math.cos((t - 3) * 0.13) * 0.5; camera.position.lerpVectors(v(f.from), v(f.to), k); camera.lookAt(orbit.target) } else orbit.update()
  if (f.shake && !still && !steer) camera.position.y += Math.sin(t * 1.7) * 0.12
  camera.aspect = f.split ? w / 2 / h : w / h
  camera.updateProjectionMatrix()
  stage.tick(t, still ? 0 : dt)
  if (f.split && 'setFlood' in stage) {
    renderer.setScissorTest(true)
    f.split.forEach((width, i) => { (stage as City).setFlood(width); renderer.setViewport((i * w) / 2, 0, w / 2, h); renderer.setScissor((i * w) / 2, 0, w / 2, h); renderer.render(stage.scene, camera) })
    renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h)
  } else renderer.render(stage.scene, camera)
  for (const { el, at } of tags) { const p = at.clone().project(camera); el.style.transform = `translate(${((p.x + 1) / 2) * w}px, ${((1 - p.y) / 2) * h}px) translate(-50%, -100%)`; el.hidden = p.z > 1 }
}
show(Math.max(0, (parseInt(location.hash.slice(1)) || 1) - 1))
requestAnimationFrame(loop)
