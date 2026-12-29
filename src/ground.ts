import * as THREE from 'three'
import { ground as picture, height, planting, relief } from './site.ts'
import { scene } from './towers3d.ts'
import { waterUniforms } from './water.ts'

/** Metres covered by the ground picture. Red is paving, green is bare earth, blue is pool water, black is grass. */
const COVER = picture.cover
const cover = new THREE.TextureLoader().load(picture.file)
cover.anisotropy = 8

const { cover: across, middle: [midX, midY] } = picture
const material = new THREE.ShaderMaterial({
  // Real relief hides what is behind it. Pushed back a little, so that roads painted on it always win.
  transparent: true, depthWrite: !!relief, polygonOffset: !!relief, polygonOffsetFactor: 1, polygonOffsetUnits: 8,
  uniforms: { cover: { value: cover }, light: { value: 1 }, sun: waterUniforms.sun, cloud: waterUniforms.cloud, mask: { value: relief?.mask ?? null }, whole: { value: 1 } },
  vertexShader: relief
    ? `attribute float dip; varying vec2 vUv; varying vec3 vUp; varying float vDip; void main() { vUv = (position.xy - vec2(${midX.toFixed(1)}, ${midY.toFixed(1)})) / ${across}.0 + 0.5; vUp = normal; vDip = dip; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
    : 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    ${relief ? `uniform vec3 sun; uniform float cloud, whole; varying vec3 vUp; varying float vDip; ${relief.spotShader}` : ''}
    varying vec2 vUv; uniform sampler2D cover; uniform float light;
    float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    void main() {
      vec2 p = (vUv - 0.5) * ${COVER}.0;
      vec3 c = texture2D(cover, vUv).rgb;
      ${relief ? `vec2 here = spot(p + vec2(${midX.toFixed(1)}, ${midY.toFixed(1)}));
      if (whole > 0.5 && (here.x < 6.0 || here.y < 0.5)) discard; // the channel strip is drawn there
      c *= smoothstep(3.0, 5.5, here.x) * step(0.5, here.y); // a green edge along the water` : ''}
      float size = max(length(dFdx(p)), length(dFdy(p))); // metres per pixel: fine detail fades out before it can shimmer
      float near = 1.0 - smoothstep(0.08, 0.35, size), mid = 1.0 - smoothstep(0.5, 2.5, size);
      float patches = noise(p * 0.035) * 0.6 + noise(p * 0.16) * 0.4;
      float tufts = mix(0.5, noise(p * 1.7), mid);
      float blades = mix(0.5, noise(p * vec2(11.0, 7.0)), near);

      vec3 grass = mix(vec3(0.075, 0.135, 0.028), vec3(0.165, 0.225, 0.055), patches);
      grass *= 0.62 + 0.42 * tufts + 0.34 * blades;
      vec3 earth = mix(vec3(0.25, 0.165, 0.09), vec3(0.36, 0.26, 0.16), patches) * (0.75 + 0.3 * tufts + 0.2 * blades);

      // Concrete paving blocks, 60 x 30 cm in a running bond.
      vec2 b = p / vec2(0.6, 0.3); b.x += 0.5 * mod(floor(b.y), 2.0);
      vec2 e = min(fract(b), 1.0 - fract(b)) * vec2(0.6, 0.3);
      float joint = (1.0 - smoothstep(0.008, 0.03, min(e.x, e.y))) * (1.0 - smoothstep(0.02, 0.09, size));
      float block = mix(0.5, hash(floor(b)), 1.0 - smoothstep(0.04, 0.16, size));
      vec3 paving = mix(vec3(0.30, 0.285, 0.26), vec3(0.40, 0.375, 0.34), patches) * (0.86 + 0.18 * block + 0.1 * tufts) * (1.0 - 0.45 * joint);

      float ragged = (tufts - 0.5) * 0.35; // grass creeps over the edges
      vec3 color = mix(grass, earth, smoothstep(0.35, 0.65, c.g + ragged));
      color = mix(color, paving, smoothstep(0.42, 0.58, c.r + ragged * 0.5));
      color = mix(color, vec3(0.05, 0.38, 0.55), smoothstep(0.4, 0.6, c.b));
      ${relief ? `float course = floor(p.x * 0.7 + p.y * 0.7) + floor(vDip * 9.0) * 0.5;
      vec3 stone = mix(vec3(0.21, 0.20, 0.17), vec3(0.32, 0.30, 0.26), hash(vec2(course, floor(vDip * 9.0)))) * (0.75 + 0.5 * tufts);
      color = mix(color, mix(stone, vec3(0.13, 0.10, 0.06), smoothstep(0.55, 0.95, vDip)), smoothstep(0.03, 0.12, vDip));
      color *= mix(clamp(dot(normalize(vUp), sun) / max(sun.z, 0.25), 0.35, 1.45), 1.0, 0.3 + 0.7 * cloud);` : ''}
      gl_FragColor = vec4(color * light, ${relief ? '1.0' : '1.0 - smoothstep(1180.0, 1340.0, length(p))'});
      #include <colorspace_fragment>
    }`,
})
export const ground = new THREE.Mesh(relief ? relief.plate : new THREE.PlaneGeometry(COVER, COVER), material)
if (!relief) ground.position.set(midX, midY, 0)
ground.renderOrder = -30
scene.add(ground)
/** Banks and beds of all water, cut into the ground. */
export const channel = relief && new THREE.Mesh(relief.channel, material.clone())
if (channel) { channel.material.uniforms = { ...material.uniforms, whole: { value: 0 } }; channel.renderOrder = -29; channel.frustumCulled = ground.frustumCulled = false; scene.add(channel) }

export const lightGround = (up: number) => { material.uniforms.light.value = 0.55 + 0.45 * up }

const lambert = (color = 0xffffff) => new THREE.MeshLambertMaterial({ color })
const many = (geometry: THREE.BufferGeometry, mat: THREE.Material, n: number) => {
  const mesh = new THREE.InstancedMesh(geometry, mat, n)
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  scene.add(mesh)
  return mesh
}

// Trees one unit tall, scaled to size. Two offset blobs read as a crown from any side.
const { trees, parked } = planting
const trunk = many(new THREE.CylinderGeometry(0.025, 0.04, 0.5, 5).rotateX(Math.PI / 2).translate(0, 0, 0.25), lambert(0x5d4a38), trees.length)
const crown = many(new THREE.IcosahedronGeometry(0.36, 1).scale(1, 1, 0.85).translate(0, 0, 0.68), lambert(), trees.length)
const bough = many(new THREE.IcosahedronGeometry(0.25, 1).translate(0.24, 0.1, 0.52), lambert(), trees.length)
export const greenery = [trunk, crown, bough]
crown.receiveShadow = bough.receiveShadow = false // small round shapes shade themselves in ugly rings
const m = new THREE.Matrix4(), leaf = new THREE.Color()
/** Put tree `i` in place `slot` of the drawing list. */
function plant(i: number, slot: number) {
  const [x, y, tall] = trees[i]
  const r = (i * 0.618) % 1
  m.makeRotationZ(i * 2.4).scale(new THREE.Vector3(tall * (0.9 + r * 0.4), tall * (0.9 + r * 0.4), tall)).setPosition(x, y, height(x, y))
  for (const mesh of [trunk, crown, bough]) mesh.setMatrixAt(slot, m)
  crown.setColorAt(slot, leaf.setHSL(0.24 + r * 0.07, 0.42, 0.2 + ((i * 0.37) % 1) * 0.1))
  bough.setColorAt(slot, leaf.multiplyScalar(1.15))
}
trees.forEach((_, i) => plant(i, i))

const body = many(new THREE.BoxGeometry(4.3, 1.75, 0.8).translate(0, 0, 0.7), lambert(), parked.length)
const cabin = many(new THREE.BoxGeometry(2.5, 1.55, 0.65).translate(-0.25, 0, 1.4), lambert(0x2b3238), parked.length)
const PAINT = [0xf2f2f0, 0x1c1d20, 0x9a9da1, 0xf2f2f0, 0x6f7276, 0x7d1d1d, 0x1c1d20]
parked.forEach(([x, y, angle], i) => {
  m.makeRotationZ(angle).setPosition(x, y, 0)
  body.setMatrixAt(i, m)
  cabin.setMatrixAt(i, m)
  body.setColorAt(i, leaf.set(PAINT[(i * 5) % PAINT.length]))
})

/** Draw only these trees. */
export function keepTrees(wanted: (x: number, y: number) => boolean) {
  let n = 0
  trees.forEach(([x, y], i) => { if (wanted(x, y)) plant(i, n++) })
  for (const mesh of greenery) { mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true }
}
