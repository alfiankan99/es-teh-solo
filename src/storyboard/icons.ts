import * as THREE from 'three'
import { ball, bin, boat, box, cart, excavator, gate, mobilePump, person, pumpHouse, put, rod } from './kit.ts'

// Every icon in the game is a small render of the real 3D model.
export function drawIcons(renderer: THREE.WebGLRenderer): Record<string, string> {
  const icons: Record<string, string> = {}, canvas = renderer.domElement
  const models: Record<string, () => THREE.Object3D> = {
    pump: mobilePump, pumpHouse, excavator: () => { const e = excavator(); e.dig(0.1); return e }, boat, bin: () => bin(), cart,
    gate: () => { const g = gate(); g.lift(0.3); g.rotation.y = 1.5; return g }, officer: () => person('officer'), mayor: () => person('mayor'),
    canal: () => { const g = new THREE.Group(); box(g, 8, 1, 2.4, 0x83a857, 0, 1, -2.8); box(g, 8, 1, 2.4, 0x83a857, 0, 1, 2.8); box(g, 8, 0.6, 3.4, 0x4a93a8, 0, 0.6, 0); for (const z of [-1.6, 1.6]) box(g, 8, 1.4, 0.3, 0xd5d2c6, 0, 0.8, z); return g },
    coin: () => { const g = new THREE.Group(); for (let i = 0; i < 4; i++) rod(g, 1.2, 0.3, i % 2 ? 0xe0a81e : 0xf4c430, Math.sin(i * 2) * 0.1, i * 0.32, 0, 20); return g },
    calendar: () => { const g = new THREE.Group(); box(g, 0.3, 2, 2, 0xffffff); box(g, 0.34, 0.6, 2.04, 0xd8453a, 0, 1.5, 0); for (let i = 0; i < 6; i++) box(g, 0.36, 0.3, 0.36, 0x8b979c, 0, 0.3 + Math.floor(i / 3) * 0.55, -0.6 + (i % 3) * 0.6); return g },
    heart: () => { const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(-2, 1.2, -1.5, 2.7, -0.7, 2.7); s.bezierCurveTo(-0.2, 2.7, 0, 2.3, 0, 2.1); s.bezierCurveTo(0, 2.3, 0.2, 2.7, 0.7, 2.7); s.bezierCurveTo(1.5, 2.7, 2, 1.2, 0, 0); const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelSize: 0.12, bevelThickness: 0.12 }).rotateY(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xe0442c })); const g = new THREE.Group(); g.add(m); return g },
    cloud: () => { const g = new THREE.Group(); for (const [x, y, r] of [[-1, 1.2, 0.8], [0, 1.6, 1.1], [1.1, 1.2, 0.8]]) ball(g, r, 0x93a4ad, 0, y, -x); for (const z of [-1, 0, 1]) box(g, 0.14, 0.6, 0.14, 0x4aa3c4, 0, -0.4, z); return g },
    cup: () => { const g = new THREE.Group(); rod(g, 0.62, 1.9, 0xb4581a, 0, 0, 0, 18); rod(g, 0.68, 0.14, 0xfff3d6, 0, 1.9, 0, 18); rod(g, 0.07, 1.1, 0xd9432f, 0.12, 1.9, 0); rod(g, 0.64, 0.7, 0x1d6b4a, 0, 0.6, 0, 18); return g },
    booth: () => { const g = new THREE.Group(); box(g, 1.2, 1.1, 2.4, 0x1d6b4a); box(g, 1.3, 0.12, 2.6, 0xa9713f, 0, 1.1, 0); for (const z of [-1.1, 1.1]) box(g, 0.1, 1.5, 0.1, 0xfff3d6, 0, 1.2, z); for (let i = 0; i < 6; i++) box(g, 1.7, 0.16, 0.44, i % 2 ? 0xfff3d6 : 0xd9432f, 0, 2.6, -1.1 + i * 0.44); return g },
    sun: () => { const g = new THREE.Group(); ball(g, 1.1, 0xffcb3d, 0, 1.5, 0); for (let i = 0; i < 8; i++) { const r = box(g, 0.2, 0.6, 0.24, 0xffa62b, 0, 1.2 + Math.sin(i * 0.785) * 1.7, Math.cos(i * 0.785) * 1.7); r.rotation.x = Math.PI / 2 - i * 0.785 } return g },
    moon: () => { const g = new THREE.Group(); ball(g, 1.1, 0xcfd8ee, 0, 1.4, 0); return g },
    sandbag: () => { const g = new THREE.Group(); for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) box(g, 0.8, 0.42, 1, r % 2 ? 0xd8c08a : 0xc9ae74, 0, r * 0.44, i * 1.06 + r * 0.53 - 1.6); return g },
    siren: () => { const g = new THREE.Group(); rod(g, 0.12, 2.4, 0x8b979c); ball(g, 0.45, 0xe0442c, 0, 2.5, 0); for (const z of [-1, 1]) { const h = put(g, new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.1, 12, 1, true), new THREE.MeshLambertMaterial({ color: 0xf4c430, side: THREE.DoubleSide })), 0, 1.9, z * 0.8); h.rotation.x = -z * 1.57 } return g },
  }
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.1, 200), key = new THREE.DirectionalLight(0xffffff, 2.8)
  key.position.set(4, 6, 3); scene.add(key, new THREE.HemisphereLight(0xffffff, 0x9aa7a0, 2))
  renderer.setSize(176, 176, false)
  for (const [name, make] of Object.entries(models)) {
    const m = make(), face = name === 'mayor' || name === 'officer'
    scene.add(m); m.updateMatrixWorld(true)
    const s = new THREE.Box3().setFromObject(m).getBoundingSphere(new THREE.Sphere())
    const at = face ? new THREE.Vector3(0, 1.6, 0) : s.center, far = face ? 3.1 : s.radius * 4.3
    cam.position.copy(at).add(new THREE.Vector3(1, face ? 0.16 : 0.55, face ? 0.35 : 0.75).normalize().multiplyScalar(far)); cam.lookAt(at)
    renderer.setClearColor(0, 0); renderer.render(scene, cam)
    icons[name] = canvas.toDataURL('image/png')
    scene.remove(m)
  }
  return icons
}
