import { controls } from './flood.ts'

const canvas = document.getElementById('rain') as HTMLCanvasElement
const pen = canvas.getContext('2d')!
const drops = Array.from({ length: 900 }, () => ({ x: Math.random(), y: Math.random(), near: 0.35 + Math.random() * 0.65 }))

/** Rain falls in front of the view rather than in the scene, which looks the same from every camera. */
export function drawRain(dt: number) {
  const { clientWidth: w, clientHeight: h } = canvas
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
  else pen.clearRect(0, 0, w, h)
  const count = Math.round(drops.length * Math.min(1, controls.rain / 120))
  if (!count) return
  pen.strokeStyle = 'rgba(215, 226, 235, 0.38)'
  for (const wide of [false, true]) {
    pen.lineWidth = wide ? 1.5 : 0.8
    pen.beginPath()
    for (let i = 0; i < count; i++) {
      const d = drops[i]
      if (d.near > 0.7 !== wide) continue
      d.y += dt * 2.4 * d.near
      d.x -= dt * 0.16 * d.near
      if (d.y > 1) { d.y -= 1.1; d.x = Math.random() * 1.1 }
      pen.moveTo(d.x * w, d.y * h)
      pen.lineTo(d.x * w + 3.5 * d.near, d.y * h - 38 * d.near)
    }
    pen.stroke()
  }
}
