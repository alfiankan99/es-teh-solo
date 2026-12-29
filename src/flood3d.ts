import * as THREE from 'three'
import { CELL, N, SPAN, above, controls, isRiver, stepFlood, velocity } from './flood.ts'
import { scene, sunLight } from './towers3d.ts'
import { waterShader, waterUniforms } from './water.ts'

/** One real second is two simulated minutes. */
export const SPEED = 120

// Per cell: water depth above ground, then flow east and north in m/s. Half floats blend smoothly on every device.
const data = new Uint16Array(N * N * 4)
const field = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.HalfFloatType)
field.minFilter = field.magFilter = THREE.LinearFilter

const material = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { ...waterUniforms, field: { value: field } },
  vertexShader: `
    uniform sampler2D field; varying vec2 vUv; varying vec3 vAt;
    void main() {
      vUv = uv;
      vAt = vec3(position.xy, texture2D(field, uv).r + 0.12);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(vAt, 1.0);
    }`,
  fragmentShader: `
    uniform sampler2D field; varying vec2 vUv; varying vec3 vAt;
    ${waterShader}
    void main() {
      vec3 w = texture2D(field, vUv).rgb;
      vec2 p = vAt.xy;
      float edge = w.r + (noise(p * 0.5) - 0.5) * 0.05; // breaks up the 8 m cells along the shoreline
      float cover = smoothstep(0.02, 0.09, edge);
      if (cover < 0.01) discard;
      // Two overlapping phases carry the pattern along the current without stretching it.
      vec2 v = w.gb * 5.0 + vec2(0.15, 0.1);
      float a = fract(time * 0.25), b = fract(time * 0.25 + 0.5);
      vec3 base = mix(vec3(0.21, 0.165, 0.10), vec3(0.115, 0.09, 0.055), smoothstep(0.1, 1.2, w.r));
      vec3 color = mix(shade(base, p - v * a, vAt), shade(base, p - v * b + 37.0, vAt), abs(2.0 * a - 1.0));
      gl_FragColor = vec4(color, cover * mix(0.55, 0.95, smoothstep(0.05, 0.4, w.r)));
      #include <colorspace_fragment>
    }`,
})
const surface = new THREE.Mesh(new THREE.PlaneGeometry(SPAN - CELL, SPAN - CELL, N - 1, N - 1), material)
{ // Vertices sit on cell centres, so they must read the texture there too.
  const uv = surface.geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (N - 1) + 0.5) / N, (uv.getY(i) * (N - 1) + 0.5) / N)
}
surface.frustumCulled = false
surface.renderOrder = 5
scene.add(surface)

export function drawFlood() {
  const half = THREE.DataUtils.toHalfFloat
  for (let k = 0; k < N * N; k++) {
    const d = above(k)
    const o = k * 4
    data[o] = half(d)
    if (d < 0.01) { data[o + 1] = data[o + 2] = 0; continue }
    const [u, v] = velocity(k)
    // The fast river core would smear the pattern, so its drift is capped.
    const cap = Math.min(1, (isRiver[k] ? 1.2 : 2) / (Math.hypot(u, v) || 1))
    data[o + 1] = half(u * cap)
    data[o + 2] = half(v * cap)
  }
  field.needsUpdate = true
}

export function moveFlood(dt: number) {
  stepFlood(dt * SPEED)
  waterUniforms.time.value += dt
  waterUniforms.light.value = 0.45 + 0.55 * Math.min(1, sunLight.intensity / 3 + waterUniforms.cloud.value * 0.6)
  waterUniforms.rain.value = Math.min(1, controls.rain / 60)
  drawFlood()
}
