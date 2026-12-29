import * as THREE from 'three'

/** Shared by the river and the flood, so both reflect the same sky. */
export const waterUniforms = {
  time: { value: 0 }, light: { value: 1 }, rain: { value: 0 }, cloud: { value: 0 },
  eye: { value: new THREE.Vector3() }, sun: { value: new THREE.Vector3(0, 0, 1) },
}

export const waterShader = `
  uniform float time, light, rain, cloud; uniform vec3 eye, sun;
  float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float waves(vec2 p) { return noise(p * 0.18) * 0.9 + noise(p * vec2(0.7, 0.8) + time * 0.25) * 0.28 + noise(p * 2.1 - time * 0.5) * 0.09; }
  // Rings from rain drops, one per 1.5 m square at a random moment.
  vec2 rings(vec2 p) {
    vec2 g = p / 1.5, id = floor(g), c = fract(g) - 0.5;
    float h = hash(id), age = fract(time * 1.1 + h), beat = floor(time * 1.1 + h);
    vec2 o = c - (vec2(hash(id + beat), hash(id + beat + 7.0)) - 0.5) * 0.5;
    float r = length(o);
    return (o / max(r, 0.01)) * sin((r - age * 0.45) * 45.0) * exp(-abs(r - age * 0.45) * 22.0) * (1.0 - age);
  }
  /** p is metres, moving with the water; world is where the point stands. */
  vec3 shade(vec3 base, vec2 p, vec3 world) {
    vec3 look = eye - world; float far = length(look); look /= far;
    float near = 1.0 - smoothstep(90.0, 600.0, far);
    float e = 0.35, w = waves(p);
    vec2 slope = vec2(waves(p + vec2(e, 0)) - w, waves(p + vec2(0, e)) - w) / e * 0.16 * mix(0.35, 1.0, near);
    slope += rings(world.xy) * rain * 0.35 * (1.0 - smoothstep(40.0, 180.0, far));
    vec3 n = normalize(vec3(-slope, 1.0));
    float facing = max(dot(n, look), 0.0);
    float mirror = 0.05 + 0.95 * pow(1.0 - facing, 4.0);
    vec3 r = reflect(-look, n);
    vec3 clear = mix(vec3(0.62, 0.72, 0.80), vec3(0.17, 0.33, 0.58), smoothstep(0.0, 0.7, r.z));
    vec3 storm = mix(vec3(0.33, 0.36, 0.38), vec3(0.17, 0.19, 0.21), smoothstep(0.0, 0.9, r.z));
    vec3 color = mix(base * (0.8 + 0.35 * w), mix(clear, storm, cloud), clamp(mirror + 0.10, 0.0, 0.85));
    color += vec3(1.0, 0.92, 0.78) * pow(max(dot(r, sun), 0.0), 260.0) * 1.6 * (1.0 - cloud);
    return color * light;
  }`
