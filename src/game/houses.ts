import * as THREE from 'three'

// Houses on their real footprints. The map has no roofs, doors or windows, so those are drawn in the style of West Jakarta photos:
// clay tiles, metal and asbestos sheets, flat concrete with water tanks, and shophouses with roller shutters along the main roads.
type P = [number, number, number]
const KIND = { tiled: 0, sheet: 1, flat: 2, shop: 3, warehouse: 4, block: 5, mosque: 6 }
const PART = { wall: 0, front: 1, tile: 2, sheet: 3, slab: 4, tank: 5, dome: 6, awning: 7 }

export interface Block { middle: [number, number]; buildings: number; position: Int16Array; normal: Int8Array; face: Int16Array; info: Uint8Array; index: Uint32Array }

/** Turn the file (its layout is described where it is written: per 400 m block, then per building) into triangles. */
export function* build(data: Int16Array, height = (_x: number, _y: number) => 0): Generator<Block> {
  for (let at = 0; at < data.length;) {
    const middle: [number, number] = [data[at], data[at + 1]], buildings = data[at + 2]
    at += 3
    const position: number[] = [], normal: number[] = [], face: number[] = [], info: number[] = [], index: number[] = []
    /** One flat, convex face seen from the side where its corners run anticlockwise. `uv` is in metres on the face. */
    let base = 0 // height of the ground at the front door of the house at hand
    const add = (pts: P[], uv: [number, number][], size: [number, number], part: number, kind: number, seed: number) => {
      const [a, b] = pts, c = pts[pts.length - 1], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1, first = position.length / 4
      pts.forEach((p, i) => {
        position.push(Math.round(p[0] * 100), Math.round(p[1] * 100), Math.round((p[2] + base) * 100), 0); normal.push(...n.map((x) => Math.round((x / l) * 127)), 0)
        face.push(Math.round(uv[i][0] * 100), Math.round(uv[i][1] * 100), Math.round(size[0] * 100), Math.round(size[1] * 100)); info.push(part, kind, seed, 0)
      })
      for (let i = 2; i < pts.length; i++) index.push(first, first + i - 1, first + i)
    }
    /** An upright drum, for tanks and minarets; with `cap` smaller than `r` it narrows to the top. */
    const drum = (x: number, y: number, r: number, cap: number, z0: number, z1: number, part: number, seed: number) => {
      const c = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)])
      c.forEach((p, i) => { const q = c[(i + 1) % 8]; add([[x + p[0] * r, y + p[1] * r, z0], [x + q[0] * r, y + q[1] * r, z0], [x + q[0] * cap, y + q[1] * cap, z1], [x + p[0] * cap, y + p[1] * cap, z1]], [[0, 0], [1, 0], [1, 1], [0, 1]], [1, 1], part, 0, seed) })
      if (cap > 0.05) add(c.map((p) => [x + p[0] * cap, y + p[1] * cap, z1] as P), c.map(() => [0, 0]), [1, 1], part, 0, seed)
    }
    for (let b = 0; b < buildings; b++) {
      const n = data[at], kind = data[at + 1], h = data[at + 2] / 10, ring = Array.from({ length: n }, (_, i): [number, number] => [data[at + 3 + i * 2] / 100, data[at + 4 + i * 2] / 100])
      at += 3 + n * 2
      base = height(middle[0] + (ring[0][0] + ring[1][0]) / 2, middle[1] + (ring[0][1] + ring[1][1]) / 2)
      const foot = Math.min(0, ...ring.map(([x, y]) => height(middle[0] + x, middle[1] + y) - base)) - 0.2 // walls go down to the lowest corner
      const seed = Math.abs(Math.round(ring[0][0] * 37 + ring[0][1] * 91 + b * 53)) % 256
      const side = (i: number) => { const p = ring[i % n], q = ring[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 0.01; return { p, q, l, out: [(q[1] - p[1]) / l, (p[0] - q[0]) / l] } }
      const sides = ring.map((_, i) => side(i)), cx = ring.reduce((s, p) => s + p[0], 0) / n, cy = ring.reduce((s, p) => s + p[1], 0) / n
      sides.forEach(({ p, q, l }, i) => add([[...p, foot], [...q, foot], [...q, h], [...p, h]], [[0, foot], [l, foot], [l, h], [0, h]], [l, h], i ? PART.wall : PART.front, kind, seed))
      const convex = sides.every((s, i) => { const t = sides[(i + 1) % n]; return s.out[0] * t.out[1] - s.out[1] * t.out[0] > 0.2 })
      const sloped = n === 4 && convex && (kind === KIND.tiled || kind === KIND.sheet || kind === KIND.warehouse || kind === KIND.mosque)
      if (sloped) {
        // The ridge runs along the longer pair of walls; the roof hangs a little over the walls.
        const s = sides[0].l + sides[2].l >= sides[1].l + sides[3].l ? 0 : 1, tiled = kind === KIND.tiled || kind === KIND.mosque, over = kind === KIND.warehouse ? 0.2 : 0.4
        const half = (sides[s + 1].l + sides[(s + 3) % 4].l) / 4, long = (sides[s].l + sides[s + 2].l) / 2, pitch = tiled ? 0.55 : kind === KIND.sheet ? 0.24 : 0.16, top = h + half * pitch
        const eave = [0, 1, 2, 3].map((i): P => { // corner s+i pushed out along both walls that meet there
          const a = sides[(s + i + 3) % 4], c = sides[(s + i) % 4], k = over / (1 + a.out[0] * c.out[0] + a.out[1] * c.out[1]), p = ring[(s + i) % 4]
          return [p[0] + (a.out[0] + c.out[0]) * k, p[1] + (a.out[1] + c.out[1]) * k, h - over * pitch]
        })
        const mid = (a: P, c: P): P => [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, top], r1 = mid(eave[1], eave[2]), r0 = mid(eave[3], eave[0]), hip = tiled && seed % 5 < 3
        if (hip) { const k = Math.min(half / long, 0.48), [ax, ay] = r0, [bx, by] = r1; r0[0] += (bx - ax) * k; r0[1] += (by - ay) * k; r1[0] -= (bx - ax) * k; r1[1] -= (by - ay) * k }
        const part = tiled ? PART.tile : PART.sheet, up = Math.hypot(half + over, top - h), len = long + over * 2, inset = hip ? half : 0
        add([eave[0], eave[1], r1, r0], [[0, 0], [len, 0], [len - inset, up], [inset, up]], [len, up], part, kind, seed)
        add([eave[2], eave[3], r0, r1], [[0, 0], [len, 0], [len - inset, up], [inset, up]], [len, up], part, kind, seed)
        if (hip) for (const [a, c, r] of [[eave[1], eave[2], r1], [eave[3], eave[0], r0]]) add([a, c, r], [[0, 0], [half * 2, 0], [half, up]], [half * 2, up], part, kind, seed)
        else for (const i of [s + 1, s + 3]) { const { p, q, l } = sides[i % 4]; add([[...p, h], [...q, h], [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, top - 0.03]], [[0, h], [l, h], [l / 2, top]], [l, h], PART.wall, kind, seed) }
      } else {
        // Flat roof, 60 cm below the top of the walls so they form a parapet.
        for (const t of THREE.ShapeUtils.triangulateShape(ring.map((p) => new THREE.Vector2(...p)), [])) {
          const p = t.map((i) => ring[i]), turn = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0])
          if (turn < 0) p.reverse()
          add(p.map((q): P => [...q, h - 0.6]), p, [1, 1], PART.slab, kind, seed)
        }
        if (convex && kind !== KIND.warehouse) { const [x, y] = [cx * 0.6 + ring[2][0] * 0.4, cy * 0.6 + ring[2][1] * 0.4]; drum(x, y, 0.55, 0.5, h - 0.6, h + 1, PART.tank, seed) }
      }
      const { p, q, l, out } = sides[0]
      if ((kind <= KIND.shop) && l > 3 && seed % 3) { // sheet awning over the front
        const reach = kind === KIND.shop ? 1.5 : 1.1, z = kind === KIND.shop ? 2.75 : 2.45, a = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], e = (d: number, o: number, up: number): P => [p[0] + a[0] * d + out[0] * o, p[1] + a[1] * d + out[1] * o, up]
        add([e(0.2, reach, z - 0.3), e(l - 0.2, reach, z - 0.3), e(l - 0.2, 0, z), e(0.2, 0, z)], [[0, 0], [l, 0], [l, reach], [0, reach]], [l, reach], PART.awning, kind, seed)
      }
      if (kind === KIND.mosque) {
        const r = Math.min(3.5, Math.min(...sides.map((s) => s.l)) * 0.28), z = sloped ? h + 1 : h - 0.6
        let last = r * 0.92, low = z + 1
        drum(cx, cy, r * 0.92, r * 0.92, z, low, PART.awning, 3)
        for (let i = 1; i <= 5; i++) { const next = i === 5 ? 0 : r * Math.cos((i / 5) * 1.5) ** 0.8, up = z + 1 + r * 1.15 * Math.sin((i / 5) * 1.571); drum(cx, cy, last, next, low, up, PART.dome, seed); last = next; low = up }
        const [mx, my] = [ring[0][0] * 0.88 + cx * 0.12, ring[0][1] * 0.88 + cy * 0.12]
        drum(mx, my, 0.8, 0.65, 0, h + 9, PART.awning, 3); drum(mx, my, 1, 0, h + 9, h + 11.5, PART.dome, seed)
      }
    }
    yield { middle, buildings, position: Int16Array.from(position), normal: Int8Array.from(normal), face: Int16Array.from(face), info: Uint8Array.from(info), index: Uint32Array.from(index) }
  }
}

const facade = `
  float hash1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  float grain(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float blur(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(grain(i), grain(i + vec2(1, 0)), f.x), mix(grain(i + vec2(0, 1)), grain(i + vec2(1, 1)), f.x), f.y); }
  const vec3 PAINT[12] = vec3[](vec3(.90,.88,.83), vec3(.87,.80,.66), vec3(.92,.90,.86), vec3(.78,.77,.74), vec3(.89,.84,.62), vec3(.70,.80,.72), vec3(.72,.80,.86), vec3(.90,.74,.62), vec3(.66,.64,.61), vec3(.84,.85,.84), vec3(.80,.62,.52), vec3(.88,.86,.78));
  const vec3 TILE[6] = vec3[](vec3(.74,.46,.34), vec3(.66,.41,.32), vec3(.78,.53,.40), vec3(.56,.37,.31), vec3(.47,.36,.32), vec3(.70,.47,.37));
  const vec3 SHEET[6] = vec3[](vec3(.58,.57,.54), vec3(.66,.65,.62), vec3(.50,.47,.44), vec3(.52,.38,.30), vec3(.40,.50,.58), vec3(.72,.72,.70));
  const vec3 BRIGHT[6] = vec3[](vec3(.16,.42,.30), vec3(.18,.36,.58), vec3(.70,.20,.17), vec3(.55,.56,.57), vec3(.85,.62,.16), vec3(.45,.30,.20));
  /** 1 inside a box of half size r, with edges as soft as a pixel. */
  float inBox(vec2 p, vec2 r, vec2 px) { vec2 d = smoothstep(r + px, r - px, abs(p)); return d.x * d.y; }
  /** Thin lines every 'gap' metres. They fade out before they can shimmer. */
  float lines(float x, float gap, float px) { return smoothstep(0.62, 0.95, abs(fract(x / gap) - 0.5) * 2.0) * (1.0 - smoothstep(0.15, 0.5, px / gap)); }
  vec3 paint(vec4 f, vec4 info) {
    int part = int(info.x + 0.5), kind = int(info.y + 0.5), seed = int(info.z + 0.5);
    float s = hash1(info.z + 1.0), old = blur(f.xy * 0.35 + info.z);
    vec2 px = max(fwidth(f.xy), vec2(0.004)) * 0.7;
    if (part == 2) {
      float near = 1.0 - smoothstep(0.1, 0.3, px.x), row = floor(f.y / 0.34), wave = abs(fract(f.x / 0.24 + 0.5 * mod(row, 2.0)) - 0.5) * 2.0;
      vec3 c = TILE[seed % 6] * (0.78 + 0.34 * old);
      c *= 1.0 + near * (0.22 * (grain(vec2(floor(f.x / 0.24 + 0.5 * mod(row, 2.0)), row)) - 0.5) - 0.22 * smoothstep(0.55, 1.0, wave));
      c *= 1.0 - 0.38 * lines(f.y, 0.34, px.y);
      return mix(c, c * 1.18, smoothstep(f.w - 0.28, f.w - 0.22, f.y)); // ridge tiles
    }
    if (part == 3) { vec3 c = SHEET[seed % 6] * (0.8 + 0.3 * old); c = mix(c, vec3(.42,.26,.17), smoothstep(0.62, 0.85, blur(f.xy * 0.8 + info.z)) * 0.5 * step(s, 0.6)); return c * (1.0 - 0.28 * lines(f.x, kind == 4 ? 0.6 : 0.3, px.x)) * (1.0 - 0.2 * lines(f.y, 2.4, px.y * 4.0)); }
    if (part == 4) return mix(vec3(.62,.60,.56), vec3(.42,.41,.38), old) * (0.92 + 0.16 * blur(f.xy * 2.5));
    if (part == 5) return seed % 3 == 0 ? vec3(.20,.40,.66) : seed % 3 == 1 ? vec3(.86,.45,.16) : vec3(.72,.73,.74);
    if (part == 6) return seed % 2 == 0 ? vec3(.22,.52,.40) : vec3(.72,.75,.74);
    if (part == 7) return (seed == 3 ? vec3(.90,.90,.86) : mix(BRIGHT[seed % 6], vec3(.6), 0.35)) * (1.0 - 0.2 * lines(f.x, 0.3, px.x));

    // Walls: split into storeys and bays, then one window, door or shutter in each bay.
    bool front = part == 1, shop = kind == 3, big = kind == 4, block = kind == 5;
    float floors = max(1.0, floor(f.w / 3.0 + 0.25)), tall = f.w / floors, level = min(floor(f.y / tall), floors - 1.0), y = f.y - level * tall;
    float bays = max(1.0, floor(f.z / (shop ? 4.0 : big ? 6.0 : block ? 2.6 : 3.0))), wide = f.z / bays, bay = clamp(floor(f.x / wide), 0.0, bays - 1.0), x = f.x - (bay + 0.5) * wide;
    float r = hash1(info.z * 3.1 + bay * 7.7 + level * 13.3 + float(part) * 5.0);
    vec3 wall = PAINT[(seed / 3) % 12];
    if (big) wall = mix(vec3(.74,.75,.75), SHEET[4], step(0.6, s)) * (1.0 - 0.16 * lines(f.x, 0.4, px.x));
    else if (kind == 1 && s > 0.72) { // bare brick
      float course = floor(f.y / 0.1); wall = vec3(.62,.36,.27) * (0.9 + 0.2 * old) * (1.0 - 0.25 * max(lines(f.y, 0.1, px.y), lines(f.x + 0.1 * mod(course, 2.0), 0.22, px.x)));
    }
    wall *= 0.9 + 0.14 * old;
    wall *= 1.0 - 0.28 * smoothstep(0.7, 0.0, f.y) - 0.08 * smoothstep(0.4, 1.0, blur(vec2(f.x * 1.6, f.y * 0.18) + info.z)); // splashes and rain streaks
    if (floors > 1.0 && !big) wall *= 1.0 - 0.25 * inBox(vec2(0.0, f.y - (level + (y > tall * 0.5 ? 1.0 : 0.0)) * tall), vec2(1.0, 0.06), px);
    if (f.y > f.w || f.y < 0.0 || f.z < 1.6) return wall; // gable tops and short returns stay plain

    vec3 glass = mix(vec3(.13,.17,.20), vec3(.36,.45,.50), smoothstep(0.8, 2.4, y) * (0.5 + 0.5 * r)), trim = s > 0.5 ? vec3(.93) : vec3(.34,.24,.17), c = wall;
    float door = floor(hash1(info.z + 9.0) * bays);
    if (big) {
      if (front && mod(bay, 2.0) < 0.5 && f.y < 4.4) { float w = min(2.2, wide * 0.42); c = mix(c, vec3(.25), inBox(vec2(x, f.y - 2.1), vec2(w + 0.12, 2.22), px)); c = mix(c, BRIGHT[seed % 4] * (1.0 - 0.25 * lines(f.y, 0.25, px.y)), inBox(vec2(x, f.y - 2.05), vec2(w, 2.05), px)); }
      return mix(c, vec3(.24,.28,.30) * (1.0 - 0.4 * lines(f.x, 1.2, px.x)), inBox(vec2(x, f.y - f.w + 1.1), vec2(wide * 0.38, 0.35), px));
    }
    if (front && level < 0.5 && shop) {
      float w = wide * 0.5 - 0.22; vec3 shut = BRIGHT[(seed + int(bay)) % 4];
      vec3 inside = r > 0.62 ? mix(vec3(.10,.09,.08), vec3(.52,.40,.24), smoothstep(1.6, 0.3, y) * grain(floor(vec2(x, y) * 3.0))) : shut * (0.85 + 0.15 * old) * (1.0 - 0.3 * lines(y, 0.12, px.y)); // open shop or shutter
      return mix(c, inside, inBox(vec2(x, y - 1.25), vec2(w, 1.25), px));
    }
    if (front && level > 0.5 && level < 1.5 && shop && y < 0.85) { // sign board, with bars in place of letters
      vec3 board = r > 0.5 ? BRIGHT[(seed + int(bay) * 2) % 6] : vec3(.92); float words = step(0.42, grain(vec2(floor(x * 5.0), seed))) * inBox(vec2(x, y - 0.42), vec2(wide * 0.3, 0.14), px) * (1.0 - smoothstep(0.05, 0.2, px.x));
      return mix(c, mix(board, r > 0.5 ? vec3(.95) : BRIGHT[seed % 3], words), inBox(vec2(x, y - 0.42), vec2(wide * 0.44, 0.36), px));
    }
    if (front && level < 0.5 && bay == door && !block) {
      vec3 wood = mix(vec3(.40,.25,.15), BRIGHT[seed % 2], step(0.7, s)); wood *= 1.0 - 0.35 * (inBox(vec2(x, y - 0.55), vec2(0.27, 0.32), px) + inBox(vec2(x, y - 1.45), vec2(0.27, 0.4), px)) * (1.0 - smoothstep(0.03, 0.12, px.x));
      c = mix(c, trim, inBox(vec2(x, y - 1.08), vec2(0.56, 1.1), px));
      c = mix(c, wood, inBox(vec2(x, y - 1.02), vec2(0.46, 1.02), px));
      return mix(c, vec3(.85,.75,.4), inBox(vec2(x - 0.36, y - 1.0), vec2(0.03, 0.06), px));
    }
    if (!front && !block && r < 0.45) return c; // side walls have fewer windows
    vec2 half_ = vec2(min(shop ? 1.4 : front ? 0.75 : 0.5, wide * 0.36), 0.62), at = vec2(x, y - 1.6);
    c = mix(c, c * 0.6, inBox(at + vec2(0.0, 0.76), half_ * vec2(1.15, 0.0) + vec2(0.0, 0.05), px)); // sill shadow
    c = mix(c, trim, inBox(at, half_ + 0.08, px));
    vec3 pane = mix(glass, mix(PAINT[(seed + int(bay)) % 12], glass, 0.35), step(0.72, r) * step(0.0, at.x)); // some curtains
    pane = mix(pane, trim, max(inBox(at, vec2(0.03, half_.y), px), inBox(at - vec2(0.0, 0.3), vec2(half_.x, 0.025), px)));
    if (level < 0.5 && !block) pane *= 1.0 - 0.5 * lines(x, 0.16, px.x); // window bars
    return mix(c, pane, inBox(at, half_, px));
  }`

const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
material.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 face, info; varying vec4 vFace; flat varying vec4 vInfo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace = face * 0.01; vInfo = info;')
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vFace; flat varying vec4 vInfo;\n${facade}`).replace('#include <color_fragment>', 'diffuseColor.rgb = pow(paint(vFace, vInfo), vec3(2.2));')
}

export const SIDE = 400 // m, size of a block
/** Where each block starts and ends in the file. */
export function blocksOf(data: Int16Array) {
  const list: { middle: [number, number]; from: number; to: number }[] = []
  for (let at = 0; at < data.length;) {
    const from = at, middle: [number, number] = [data[at], data[at + 1]]
    let left = data[at + 2]
    for (at += 3; left-- > 0;) at += 3 + data[at] * 2
    list.push({ middle, from, to: at })
  }
  return list
}
export function raise(b: Block) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(b.position, 4)); g.setAttribute('normal', new THREE.BufferAttribute(b.normal, 4, true))
  g.setAttribute('face', new THREE.BufferAttribute(b.face, 4)); g.setAttribute('info', new THREE.BufferAttribute(b.info, 4)); g.setIndex(new THREE.BufferAttribute(b.index, 1))
  const mesh = new THREE.Mesh(g, material)
  mesh.scale.setScalar(0.01) // the file and the triangles are in centimetres
  mesh.position.set(...b.middle, 0)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

/** Which blocks to stand up and which to take down, nearest first. The gap between the two distances stops blocks at the edge from flickering. */
export function choose(middles: [number, number][], up: ReadonlySet<number>, [x, y]: [number, number], reach: number) {
  const far = middles.map(([a, b]) => Math.hypot(a - x, b - y))
  return { add: middles.map((_, i) => i).filter((i) => !up.has(i) && far[i] < reach).sort((a, b) => far[a] - far[b]), drop: [...up].filter((i) => far[i] > reach + SIDE) }
}

/** All of Cengkareng's buildings: a flat picture of the roofs, and real houses only in the blocks around the viewer. */
export async function loadHouses(cover: number, [midX, midY]: number[], relief: typeof import('./relief.ts')) {
  const reply = await fetch('buildings-cengkareng.bin')
  if (!reply.ok) throw new Error(`buildings: ${reply.status}`)
  const data = new Int16Array(await reply.arrayBuffer()), blocks = blocksOf(data), middles = blocks.map((b) => b.middle)
  const picture = new THREE.TextureLoader().load('roofs-cengkareng.webp')
  picture.colorSpace = THREE.SRGBColorSpace; picture.anisotropy = 8
  const roof = new THREE.MeshLambertMaterial({ map: picture, transparent: true, depthWrite: false }), up = new Map<number, THREE.Mesh>(), all = new THREE.Group()
  /** The flat picture, one sheet a block. A sheet shows only while its houses do not stand. */
  const sheets = middles.map(([x, y]) => {
    const g = new THREE.PlaneGeometry(SIDE, SIDE, SIDE / relief.C, SIDE / relief.C), { position, uv } = g.attributes
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (position.getX(i) + x - midX) / cover + 0.5, (position.getY(i) + y - midY) / cover + 0.5)
    relief.lay(g, x, y, 0.15)
    const m = new THREE.Mesh(g, roof)
    m.position.set(x, y, 0); m.renderOrder = -5
    all.add(m)
    return m
  })
  /** Call every frame. `at` is the middle of the view, or null from far away. Returns true when something changed. */
  const follow = (at: [number, number] | null, reach: number) => {
    const { add, drop } = at ? choose(middles, new Set(up.keys()), at, reach) : { add: [], drop: [...up.keys()] }
    for (const i of drop) { const m = up.get(i)!; all.remove(m); m.geometry.dispose(); up.delete(i); sheets[i].visible = true }
    if (add.length) { const i = add[0], m = raise(build(data.subarray(blocks[i].from, blocks[i].to), relief.height).next().value!); up.set(i, m); all.add(m); sheets[i].visible = false } // one a frame, so the page never stops
    return add.length + drop.length > 0
  }
  return { all, follow }
}
