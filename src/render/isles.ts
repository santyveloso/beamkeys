/** Rocky islands in a clear sea, for any place: the land from a height function, turquoise shallows, surf, wakes, splashes and trees with real leaves. */
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash } from '../core/math';
import type { RGB, Vec3 } from '../core/types';
import { CAUSTIC_GLSL, LIGHTS_GLSL, SKY_GLSL } from './glsl';
import type { Uniforms } from './lit';
import { grove, loadPlants, type Grove, type Plant } from './plants';
import { loadScans, SCAN_GLSL, scans } from './scans';
import { WATER_GLSL } from './water';

export interface Isles {
  sea: number;
  /** Height of the ground, also under water. */
  land(x: number, z: number): number;
  /** Colour of the ground, and how much of it is sand or paving (0 rock, 1 smooth). */
  paint(x: number, z: number, h: number, steep: number): [RGB, number];
  /** Metres to the nearest coast, for the surf. */
  shore(x: number, z: number): number;
  /** Light of the bulbs that falls here at night, 0 to 1. */
  glow(x: number, z: number): number;
  /** How much of the sky something above the water hides, 0 to 1. */
  roof(x: number, z: number): number;
  /** Loose rock: where, half sizes, turn, and a number that chooses its shape. */
  rocks: Rock[];
  /** Tufts of grass: x, z, height. */
  grass: Vec3[];
  /** Round basins with clear water: centre, radius, height of the water, and what falls into them. */
  ponds: { x: number; z: number; r: number; y: number; jets: { x: number; z: number }[] }[];
  box: [number, number, number, number]; cell: number; plants: Plant[];
}
export interface Rock { x: number; y: number; z: number; s: Vec3; turn: number; kind: number }
/** A boulder: a ball cut by flat planes, as rock breaks, with its corners worn round. */
function boulder(kind: number, detail: number) {
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, detail).deleteAttribute('uv').deleteAttribute('normal') as THREE.BufferGeometry), p = g.getAttribute('position'), v = new THREE.Vector3(), cuts = Array.from({ length: 17 }, (_, i) => ({ n: new THREE.Vector3(hash(i, kind) - 0.5, (hash(i, kind + 9) - 0.5) * 1.2, hash(i, kind + 18) - 0.5).normalize(), d: 0.6 + 0.34 * hash(i, kind + 27) }));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); let sum = Math.exp(-18); for (const c of cuts) { const k = v.dot(c.n); if (k > 0.05) sum += Math.exp((-18 * c.d) / k); }
    const layer = v.y * 5 + v.x * 1.4 + kind, r = Math.min(1, -Math.log(sum) / 18) * (1 + 0.035 * Math.sin(layer * 3.1) + 0.05 * Math.sin(v.x * 7 + kind) * Math.sin(v.z * 8 + v.y * 5)); v.multiplyScalar(r); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
}
/** What the place tells its surfaces about light. The sun comes with the hour. */
const COMMON = /* glsl */ `
${LIGHTS_GLSL}
${SKY_GLSL}
uniform sampler2D uReflection; uniform mat4 uReflectMatrix; uniform float uPlain, uClipY; uniform vec3 uSunCol, uGround; uniform float uWarm; uniform mat4 uSunMatrix;
uniform highp sampler2DShadow uSunEdge;
#define SUN uSunDir
vec3 sunLight() { return uSunCol; }
float n3(vec3 p) { return texture(uNoise, p).r; }
// The same on the ground, cut askew through the volume so that it never shows its tiles.
vec3 slant(vec2 p, float s) { return vec3(p.x * 0.86 - p.y * 0.37, p.x * 0.31 + p.y * 0.29, p.x * 0.4 + p.y * 0.88) * s; }
float flat3(vec2 p, float s) { return texture(uNoise, slant(p, s)).r; }
/** 1 in the sun, 0 behind a house. */
float sunny(vec3 P) { vec3 c = (uSunMatrix * vec4(P, 1.0)).xyz * 0.5 + 0.5; if (min(c.x, c.y) < 0.004 || max(c.x, c.y) > 0.996) return 1.0; return 0.25 * (texture(uSunEdge, vec3(c.xy, c.z - 0.0012)) + texture(uSunEdge, vec3(c.xy + vec2(0.0007, 0.0003), c.z - 0.0012)) + texture(uSunEdge, vec3(c.xy + vec2(-0.0004, 0.0007), c.z - 0.0012)) + texture(uSunEdge, vec3(c.xy + vec2(-0.0003, -0.0007), c.z - 0.0012))); }
/** The same with a single look, for wide water. */
float sunny1(vec3 P) { vec3 c = (uSunMatrix * vec4(P, 1.0)).xyz * 0.5 + 0.5; if (min(c.x, c.y) < 0.004 || max(c.x, c.y) > 0.996) return 1.0; return textureLod(uSunEdge, vec3(c.xy, c.z - 0.0012), 0.0); }
vec3 mirrored(vec3 P, vec3 R, vec2 bend, float blur) {
  vec4 q = uReflectMatrix * vec4(P, 1.0); vec2 st = q.xy / q.w * 0.5 + 0.5 + bend, e = smoothstep(vec2(0.0), vec2(0.04), st) * smoothstep(vec2(0.0), vec2(0.04), 1.0 - st);
  float seen = e.x * e.y * (1.0 - uPlain); vec3 c = min(textureLod(uReflection, clamp(st, 0.0, 1.0), blur).rgb, vec3(3.0));
  // The sky is dear to work out, and the mirror picture already holds it.
  return seen > 0.995 ? c : mix(skyAt(normalize(vec3(R.x, max(R.y, 0.004), R.z))), c, seen);
}
void rig(vec3 P, vec3 N, vec3 V, float gloss, out vec3 diff, out vec3 spec) {
  diff = vec3(0.0); spec = vec3(0.0); vec3 L, E; float slot;
  FOR_LIGHTS(P, if (spotAt(li, P, N, L, E, slot)) { float nl = max(dot(N, L), 0.0); diff += E * nl; spec += E * nl * pow(max(dot(N, normalize(L + V)), 0.0), gloss); })
  for (int i = 0; i < uPointCount; i++) { E = pointAt(i, P, L); float nl = max(dot(N, L), 0.0); diff += E * nl; spec += E * nl * pow(max(dot(N, normalize(L + V)), 0.0), gloss); }
}
`;

export function isles(shared: Uniforms, w: Isles) {
  const wake = Array.from({ length: 3 }, () => new THREE.Vector4()), splash = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -1, 0));
  const u: Uniforms = { ...shared, uStars: { value: -1 }, uScans: { value: scans }, uWarm: { value: 0 }, uWake: { value: wake }, uSplash: { value: splash } }; void loadScans();
  const root = new THREE.Group(), [x0, z0, x1, z1] = w.box, c = w.cell, nx = Math.round((x1 - x0) / c) + 1, nz = Math.round((z1 - z0) / c) + 1;
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.renderOrder = order; x.userData.owned = x.userData.skin = true; root.add(x); return x; };

  // Land: a grid, without the parts nobody could ever see.
  const H = new Float32Array(nx * nz); for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) H[k] = w.land(x0 + i * c, z0 + j * c);
  const at = new Int32Array(nx * nz).fill(-1), pos: number[] = [], nor: number[] = [], col: number[] = [], look: number[] = [], lit: number[] = [], idx: number[] = [], afar: number[] = [], n = new THREE.Vector3();
  const point = (i: number, j: number) => {
    const k = j * nx + i; if (at[k] >= 0) return at[k];
    n.set(H[i ? k - 1 : k] - H[i < nx - 1 ? k + 1 : k], 2 * c, H[j ? k - nx : k] - H[j < nz - 1 ? k + nx : k]).normalize();
    const x = x0 + i * c, z = z0 + j * c, [a, soft] = w.paint(x, z, H[k], 1 - n.y); pos.push(x, H[k], z); nor.push(n.x, n.y, n.z); col.push(...a); look.push(soft); lit.push(w.glow(x, z)); return (at[k] = pos.length / 3 - 1);
  };
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const k = j * nx + i; if (Math.max(H[k], H[k + 1], H[k + nx], H[k + nx + 1]) < w.sea - 0.5) continue; const a = point(i, j), b = point(i + 1, j), d = point(i, j + 1), e = point(i + 1, j + 1); idx.push(a, d, b, b, d, e); }
  // Rocks are part of the land, so they wet, darken and shine with it. Big ones have a simple copy, used from high up.
  afar.push(...idx);
  const kinds = Array.from({ length: 7 }, (_, k) => [boulder(k, 5), boulder(k, 2)]), q = new THREE.Matrix4(), e = new THREE.Euler(), Q = new THREE.Quaternion(), S3 = new THREE.Vector3(), v3 = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const r of w.rocks) for (const lists of Math.max(...r.s) > 1.1 ? [[idx], [afar]] : [[idx, afar]]) {
    const g = kinds[r.kind % 7][lists.length === 1 && lists[0] === idx ? 0 : 1], p = g.getAttribute('position'), m = g.getAttribute('normal'), at0 = pos.length / 3, tone = 0.8 + 0.4 * hash(r.kind, 71), [base] = w.paint(r.x, r.z, -0.6, 1); q.compose(v3.set(r.x, r.y, r.z), Q.setFromEuler(e.set(0.25 * Math.sin(r.kind), r.turn, 0.25 * Math.cos(r.kind * 3))), S3.set(...r.s)); nm.getNormalMatrix(q); const gl = w.glow(r.x, r.z);
    for (let i = 0; i < p.count; i++) { v3.fromBufferAttribute(p, i).applyMatrix4(q); pos.push(v3.x, v3.y, v3.z); v3.fromBufferAttribute(m, i).applyMatrix3(nm).normalize(); nor.push(v3.x, v3.y, v3.z); col.push(base[0] * tone, base[1] * tone, base[2] * tone); look.push(0); lit.push(gl); }
    const ix = g.index!; for (const l of lists) for (let i = 0; i < ix.count; i++) l.push(at0 + ix.getX(i));
  }
  const land = new THREE.BufferGeometry(); for (const [name, a, size] of [['position', pos, 3], ['normal', nor, 3], ['aAlbedo', col, 3], ['aSoft', look, 1], ['aGlow', lit, 1]] as const) land.setAttribute(name, new THREE.Float32BufferAttribute(a, size)); land.setIndex(idx);
  const rough = land.clone(); rough.setIndex(afar);
  const ground = mesh(land, new THREE.ShaderMaterial({ uniforms: u,
    vertexShader: 'attribute vec3 aAlbedo; attribute float aSoft, aGlow; varying vec3 vW, vN, vC; varying float vS, vG; void main() { vG = aGlow; vW = position; vN = normal; vC = aAlbedo; vS = aSoft; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      ${COMMON}
      ${SCAN_GLSL}
      ${WATER_GLSL}
      varying vec3 vW, vN, vC; varying float vS, vG;
      void main() {
        if (vW.y < uClipY) discard;
        vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
        // Under the sea nobody sees it: the water paints its own bed.
        if (vW.y < ${(w.sea - 0.25).toFixed(2)} && cameraPosition.y > ${(w.sea + 0.05).toFixed(2)}) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
        vec3 N = normalize(vN), Nr = N, Ns = N, K = vec3(1.0), C = vec3(1.0); float close = 1.0 - smoothstep(7.0, 24.0, dist); float soft = smoothstep(0.35, 0.65, vS + (n3(vW * 0.35) - 0.5) * 0.7);
        if (soft < 0.99) { K = scan(1, vW, Nr, 5.2, 2.1); if (close > 0.01) { vec3 Nd = Nr, D = scan(1, vW.zxy + 3.7, Nd, 1.15, 1.1); K *= mix(vec3(1.0), D, 0.6 * close); Nr = normalize(mix(Nr, Nd, 0.7 * close)); } }
        if (soft > 0.01) {
          // Sand: fine grain, low ridges left by the wind, and the dents of many feet.
          vec2 p = vW.xz; float r1 = texture(uNoise, vec3(p * 0.09, 0.4)).r, a = (p.x * 0.55 + p.y * 0.83 + (r1 - 0.5) * 5.0) * 9.0, ridge = cos(a) * smoothstep(0.42, 0.6, texture(uNoise, vec3(p * 0.05, 0.7)).r);
          vec2 cell = p * 1.9, id = floor(cell), f = fract(cell) - 0.5 - 0.3 * vec2(sin(skyHash(id) * 40.0), cos(skyHash(id + 7.0) * 40.0)); float dent = smoothstep(0.34, 0.08, length(f * vec2(1.0, 1.5))) * step(0.4, skyHash(id + 3.0)); vec2 g = vec2(texture(uNoise, vec3(p * 5.3, 0.1)).r, texture(uNoise, vec3(p * 5.3, 0.6)).r) - 0.5; vec3 Ng = Ns, G = close > 0.01 ? scan(0, vW, Ng, 1.7, 0.8) : vec3(1.0); Ns = normalize(mix(Ns, Ng, close)); float gl = mix(1.0, clamp(dot(G, vec3(0.333)), 0.4, 1.6), 0.4 * close); vec2 g2 = vec2(texture(uNoise, vec3(p * 0.6, 0.3)).r, texture(uNoise, vec3(p * 0.6, 0.8)).r) - 0.5;
          Ns = normalize(N + close * vec3(vec2(0.55, 0.83) * ridge * 0.07 + f * dent * 1.5 + g * 0.9 + g2 * 1.1, 0.0).xzy); C = vec3((0.86 + 0.45 * g.x * close + 0.4 * g2.x + 0.25 * r1 - 0.1 * dent * close) * gl);
        }
        N = normalize(mix(Nr, Ns, soft)); float lum = dot(mix(K, C, soft), vec3(0.3, 0.55, 0.15)), pit = mix(smoothstep(0.1, 0.75, lum), 1.0, soft);
        // A dark wet band, and weed, where the sea reaches.
        float wet = smoothstep(${(w.sea + 0.75).toFixed(2)}, ${(w.sea + 0.1).toFixed(2)}, vW.y + (n3(vW * 0.5) - 0.5) * 0.7);
        vec3 c = vC * mix(vec3(lum), K, 0.35 * (1.0 - soft)) * mix(1.0, 0.36, wet * (1.0 - 0.25 * soft)), diff, spec; c = mix(c, vec3(0.045, 0.05, 0.02), wet * (1.0 - soft) * smoothstep(0.45, 0.6, n3(vW * 0.8)) * 0.6); rig(vW, N, V, 40.0, diff, spec);
        diff += ambientAt(vW) * (0.8 + 0.3 * N.y) + uGround * (0.4 - 0.4 * N.y) + sunLight() * max(dot(N, SUN), 0.0) * sunny(vW + N * 0.12) + vec3(1.0, 0.56, 0.24) * uWarm * vG * (0.55 + 0.45 * N.y);
        diff *= mix(0.45, 1.0, pit); vec3 o = c * diff * 0.3183 + spec * wet * 0.2;
        // Wet sand and stone mirror the sky.
        if (wet > 0.03) { vec3 Nw = normalize(mix(N, vec3(0.0, 1.0, 0.0), 0.5 * soft)); float fr = 0.02 + 0.98 * pow(1.0 - max(dot(Nw, V), 0.0), 5.0); o += (skyAt(reflect(-V, Nw)) * fr + sunLight() * glitter(Nw, V, SUN, 0.03) * 0.4) * wet * mix(0.35, 0.3, soft); }
        gl_FragColor = vec4(o, 1.0);
      }` }), 6);

  // Sea: fine near the islands, coarse out to the horizon. aLook: depth, metres to the coast, bulbs, what hangs above. The last row is drawn out to the horizon.
  const P: number[] = [], L: number[] = [], I: number[] = [], S = 2, map = new Map<string, number>(), far = 1040;
  const v = (x: number, z: number, near: boolean) => { const key = `${x},${z}`; let k = map.get(key); if (k === undefined) { k = P.length / 3; map.set(key, k); P.push(x, w.sea, z); L.push(near ? Math.max(-0.5, w.sea - w.land(x, z)) : 7.9, near ? w.shore(x, z) : 90, near ? w.glow(x, z) : 0, near ? w.roof(x, z) : 0); } return k; };
  const quad = (x: number, z: number, s: number, near: boolean) => { const a = v(x, z, near), b = v(x + s, z, near), d = v(x, z + s, near), e = v(x + s, z + s, near); if (near && Math.max(L[a * 4], L[b * 4], L[d * 4], L[e * 4]) <= -0.4) return; I.push(a, d, b, b, d, e); };
  const N0 = 120; for (let x = -N0; x < N0; x += S) for (let z = -N0; z < N0; z += S) quad(x, z, S, true);
  for (let x = -far + (far % 40); x < far; x += 40) for (let z = -far + (far % 40); z < far; z += 40) if (x < -N0 || x >= N0 || z < -N0 || z >= N0) quad(x, z, 40, false);
  const sea = new THREE.BufferGeometry(); sea.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sea.setAttribute('aLook', new THREE.Float32BufferAttribute(L, 4)); sea.setIndex(I);
  const water = mesh(sea, new THREE.ShaderMaterial({ uniforms: u,
    vertexShader: 'attribute vec4 aLook; varying vec3 vW; varying vec4 vL; void main() { vW = position; if (max(abs(vW.x), abs(vW.z)) > 1030.0) vW.xz *= 6.0; vL = aLook; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
    fragmentShader: /* glsl */ `
      ${COMMON}
      ${CAUSTIC_GLSL}
      ${WATER_GLSL}
      uniform vec4 uWake[3], uSplash[6]; varying vec3 vW; varying vec4 vL;
      void main() {
        vec3 V = cameraPosition - vW, sun = sunLight(), S = SUN; float dist = length(V), foot = max(length(dFdx(vW.xz)), length(dFdy(vW.xz))); V /= dist;
        // The bottom rises and falls in wide banks, and gusts roughen the open sea in patches.
        float open = smoothstep(12.0, 45.0, vL.y), bank = smoothstep(0.38, 0.62, flat3(vW.xz, 0.017)), gust = smoothstep(0.36, 0.64, flat3(vW.xz + uTime * 0.35, 0.0052) * 0.7 + flat3(vW.xz - uTime * 0.2, 0.019) * 0.3);
        float d = max(vL.x, 0.0), calm = mix(0.75, 0.55 + 0.75 * gust, open); d *= mix(1.0, 0.3 + 1.25 * bank, smoothstep(0.5, 2.5, d) * (1.0 - open)); Swell w = swell(vW.xz * 1.5, uTime * 0.7, foot * 1.5); w.slope *= calm; w.rough *= calm * calm * 1.3;
        // Boats leave two arms of foam and a churned line; whoever jumps in leaves a ring.
        float foam = 0.0;
        for (int i = 0; i < 3; i++) { vec4 k = uWake[i]; if (k.w < 0.4) continue; vec2 q = vW.xz - k.xy; float s = sin(k.z), c = cos(k.z), back = q.x * s + q.y * c, side = abs(q.x * c - q.y * s), age = back / (k.w * 1.6);
          if (back > -2.6 && age < 5.0) { float open = 0.7 + max(back, 0.0) * 0.3, fade = exp(-max(age, 0.0) * 1.1) * min(1.0, k.w / 5.0); foam += fade * (smoothstep(0.55 + 0.05 * back, 0.0, abs(side - open)) * 0.9 + smoothstep(0.9, 0.1, side) * smoothstep(0.5, 2.5, back) * 0.8); w.slope += vec2(c, -s) * sin((side - open) * 5.0) * fade * 0.14 * smoothstep(2.0, 0.0, abs(side - open)); } }
        for (int i = 0; i < 6; i++) { vec4 k = uSplash[i]; if (k.z < 0.0) continue; vec2 q = vW.xz - k.xy; float r = length(q) + 1e-3, front = k.w * sqrt(k.z) * 1.3, on = (1.0 - k.z) * smoothstep(0.9, 0.0, abs(r - front)); foam += on * 0.9 + (1.0 - k.z) * (1.0 - k.z) * smoothstep(k.w * 0.6, 0.0, r); w.slope += q / r * sin((r - front) * 7.0) * on * 0.5; }
        // Close by, the small ripples that make water look sharp.
        float crisp = 1.0 - smoothstep(12.0, 55.0, dist);
        // By day they only tip the mirror a little, or it fills with blue sky: most of what they do is bend the light inside the water.
        float daylight = smoothstep(0.0, 0.8, sun.x), nearDay = crisp * daylight; vec2 rip = vec2(0.0); float thread = 0.0;
        if (crisp > 0.0) {
          // The noise is a small cube that repeats, so it is cut aslant, bent and moved through: no two spots of the sea look alike.
          vec2 far2 = texture(uNoise, vec3(vW.x * 0.031 + vW.z * 0.017, uTime * 0.006, vW.z * 0.029 - vW.x * 0.013)).rg - 0.5, p = vW.xz + far2 * 0.9; float t = uTime * 0.11;
          vec2 a = texture(uNoise, slant(p + uTime * vec2(0.09, 0.05), 0.37) + vec3(0.0, t, far2.x * 0.3)).rg, b = texture(uNoise, slant(vec2(p.y, -p.x) - uTime * vec2(0.06, 0.12), 0.83) + vec3(far2.y * 0.4, 0.4, -t * 1.4)).rg; float fineOne = smoothstep(0.35, 0.08, foot);
          rip = (vec2(a.r - 0.5, b.r - 0.5) * 0.8 + vec2(b.r - 0.5, 0.5 - a.r) * 0.45 * fineOne) * crisp * smoothstep(0.1, 2.2, d); w.slope += rip * mix(1.0, 0.3, daylight);
          thread = (smoothstep(0.045, 0.0, abs(a.r - b.r)) + smoothstep(0.03, 0.0, abs(a.r + b.r - 1.04)) * 0.7) * smoothstep(0.2, 0.04, foot) * smoothstep(0.3, 1.5, d);
        }
        vec3 N = normalize(vec3(-w.slope.x, 1.0, -w.slope.y)), diff, spec; float nv = max(dot(N, V), 0.02), wide = sqrt(w.rough); vec3 R = reflect(-V, N); R.y = abs(R.y) + wide; R = normalize(R);
        // Lamps drown in the midday sun, and far away their pools on the water are too small to see.
        float lamps = smoothstep(130.0, 95.0, dist) * smoothstep(3.0, 2.0, sun.x); diff = spec = vec3(0.0); if (lamps > 0.0) { rig(vW, N, V, 90.0, diff, spec); diff *= lamps; spec *= lamps; } diff += vec3(1.0, 0.56, 0.24) * uWarm * vL.z * 0.8; float fr = 0.02 + 0.98 * pow(1.0 - nv, 5.0) / (1.0 + 9.0 * wide);
        fr *= 1.0 - 0.28 * nearDay;
        // Pale sand with dark meadows of weed, seen through water that takes the red first.
        vec2 at = vW.xz - V.xz / max(V.y, 0.3) * d * 0.5 + (w.slope * mix(0.22, 0.045, daylight) + rip * 0.14 * daylight) * min(d, 2.5) * crisp; float weed = 0.0, stones = 0.0, fineBed = 0.5, plain = smoothstep(5.0, 7.4, d);
        if (plain < 1.0) weed = smoothstep(0.5, 0.62, flat3(at, 0.045) * 0.65 + flat3(at, 0.19) * 0.35) * smoothstep(0.7, 2.0, d) * (1.0 - plain);
        if (plain < 1.0) stones = smoothstep(0.5, 0.6, flat3(at, 0.11) * 0.55 + flat3(at, 0.42) * 0.45) * (1.0 - plain); if (dist < 60.0) fineBed = mix(flat3(at, 0.7) * 0.6 + flat3(at + w.slope * 0.8, 2.3) * 0.4, 0.5, max(plain, smoothstep(45.0, 60.0, dist)));
        vec3 bed = mix(vec3(0.6, 0.53, 0.39), vec3(0.055, 0.075, 0.035), weed * 0.9); bed = mix(bed, vec3(0.2, 0.175, 0.12), stones * 0.8) * mix(mix(0.15 + 1.7 * fineBed, 0.32 + 1.36 * fineBed, nearDay), 0.45 + 1.5 * smoothstep(0.36, 0.64, fineBed), 0.8 * (crisp - nearDay));
        float reach = crisp;
        float net = smoothstep(0.05, 0.4, d) * exp(-d * mix(0.3, 0.17, reach)) / (1.0 + dist * dist * mix(0.0012, 0.0005, reach)); net = net > 0.05 ? (net - 0.05) * caustic(at * 0.27 + rip * 0.12 * daylight + (vec2(flat3(at, 0.05), flat3(at + 31.0, 0.05)) - 0.5) * 2.2, uTime * 0.6) : 0.0;
        float onTop = sunny1(vW), below = d > 6.5 ? onTop : dist < 45.0 ? sunny(vec3(at.x, vW.y - d * 0.75, at.y)) : sunny1(vec3(at.x, vW.y - d * 0.75, at.y));
        vec3 whole = sun * max(S.y, 0.0) * 0.3183, direct = whole * mix(1.0, below, 0.85), lightIn = uSkyLight * 0.5 + direct + diff * 0.2, onBed = uSkyLight * 0.45 + direct * (0.7 + 1.6 * net) + diff * (0.3 + net); lightIn *= 1.0 - 0.6 * vL.w; onBed *= 1.0 - 0.7 * vL.w;
        vec3 body = poolColour(d, bed, mix(vec3(0.007, 0.055, 0.064), vec3(0.004, 0.028, 0.062), smoothstep(2.0, 6.5, d)) * mix(vec3(1.0), mix(vec3(0.7, 0.72, 0.85), vec3(1.3, 1.3, 1.45), bank * 0.6 + gust * 0.4), open), vec3(0.42, 0.105, 0.1), max(V.y, 0.08), lightIn, onBed); body *= 1.0 + nearDay * (0.3 + 0.7 * below) * (0.7 * net + 0.22 * thread - 0.1 + clamp(dot(rip, vec2(1.35, 1.05)), -0.2, 0.28));
        vec3 c = body * (1.0 - fr) + mirrored(vW, R, -w.slope * vec2(0.05, 0.12) / (1.0 + dist * 0.006), 0.8 + 2.0 * wide) * fr + spec * 0.55 + sun * onTop * glitter(normalize(N - vec3(rip.x, 0.0, rip.y) * 0.55 * daylight), V, S, w.rough * 2.0 + 0.003) * 0.9; if (uNight > 0.02) c += vec3(0.42, 0.5, 0.66) * uNight * glitter(N, V, MOON, w.rough * 0.6 + 0.002) * 0.022;
        if (foam > 0.001) foam *= smoothstep(0.32, 0.62, lace(vW.xz * 1.4, uTime * 1.6) + 0.35 * min(foam, 1.0));
        if (vL.y < 7.0) foam += foamAt(vW.xz, vL.y * 1.6 + 0.6, w.height * 0.4, uTime) * 0.5 * (1.0 - smoothstep(2.0 - 1.8 * nearDay, 7.0 - 5.8 * nearDay, vL.y)) / (1.0 + foot);
        c = mix(c, vec3(0.8, 0.83, 0.83) * (uSkyLight * 0.45 + whole * onTop + diff * 0.3183), clamp(foam, 0.0, 0.94));
        // Towards the sun the open sea shines, in the gusts and in single sparks.
        if (sun.x > 0.01) { float to = max(dot(-V.xz, S.xz) / max(length(V.xz) * length(S.xz), 0.001), 0.0), wash = to * smoothstep(25.0, 220.0, dist), spark = smoothstep(0.6, 0.7, flat3(vW.xz + uTime * 0.6, 0.31) * 0.5 + flat3(vW.xz - uTime * 0.5, 0.83) * 0.5) / (1.0 + foot * 1.5); c += sun * onTop * wash * (0.012 + 0.055 * gust + 0.45 * spark) * (0.35 + 0.65 * open); }
        // At the horizon the sea takes the colour of the sky over it.
        if (dist > 260.0) c = mix(c, skyAt(normalize(vec3(-V.x, 0.015, -V.z))), smoothstep(260.0, 3500.0, dist) * 0.75);
        gl_FragColor = vec4(c, 1.0);
      }` }), 8);
  // Clear water in stone basins: tiles under it, threads of light, and rings from whatever falls in.
  for (const b of w.ponds) mesh(new THREE.CircleGeometry(b.r, 64).rotateX(-Math.PI / 2).translate(b.x, b.y, b.z), new THREE.ShaderMaterial({ uniforms: { ...u, uJets: { value: b.jets.map((j) => new THREE.Vector2(j.x, j.z)) } }, vertexShader: 'varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: /* glsl */ `
      ${COMMON}
      ${CAUSTIC_GLSL}
      ${WATER_GLSL}
      varying vec3 vW; uniform vec2 uJets[${b.jets.length}];
      void main() {
        if (vW.y < uClipY) discard; vec3 V = normalize(cameraPosition - vW), diff, spec; vec2 s = (vec2(texture(uNoise, vec3(vW.xz * 0.5, uTime * 0.11)).r, texture(uNoise, vec3(vW.xz * 0.5 + 0.4, uTime * 0.11 + 0.5)).r) - 0.5) * 0.7 + (vec2(texture(uNoise, vec3(vW.xz * 1.3, uTime * 0.2)).g, texture(uNoise, vec3(vW.xz * 1.3 + 0.4, uTime * 0.2 + 0.5)).g) - 0.5) * 0.5; float froth = 0.0;
        for (int i = 0; i < ${b.jets.length}; i++) { vec2 q = vW.xz - uJets[i]; float r = length(q) + 1e-3; s += q / r * sin(r * 13.0 - uTime * 11.0) * 0.34 * exp(-r * 0.75); froth += smoothstep(0.95, 0.3, r + 0.4 * lace(vW.xz * 3.0, uTime * 3.0)); }
        vec3 N = normalize(vec3(-s.x * 0.6, 1.0, -s.y * 0.6)), R = reflect(-V, N); R.y = abs(R.y); rig(vW, N, V, 90.0, diff, spec); float shade = sunny(vW + vec3(0.0, 0.1, 0.0)), d = 0.55; vec2 at = vW.xz - V.xz / max(V.y, 0.25) * d * 0.6 + s * 0.22;
        vec2 t = abs(fract(at * 5.0) - 0.5); float joint = smoothstep(0.42, 0.47, max(t.x, t.y)), own = skyHash(floor(at * 5.0)); vec3 bed = mix(mix(vec3(0.3, 0.45, 0.42), vec3(0.4, 0.53, 0.47), own), vec3(0.5, 0.5, 0.45), joint * 0.6);
        vec3 direct = sunLight() * max(SUN.y, 0.0) * 0.3183 * shade, up = uSkyLight * 0.4 + diff * 0.22 + vec3(1.0, 0.56, 0.24) * uWarm * 0.02; float net = caustic(at * 0.55, uTime * 0.8);
        vec3 c = bed * exp(-vec3(0.62, 0.15, 0.13) * d * 1.8) * (up + direct * (0.55 + 1.7 * net) + diff * net * 0.5), Rs = reflect(-V, normalize(vec3(-s.x * 0.16, 1.0, -s.y * 0.16))); Rs.y = max(Rs.y, 0.01);
        // The picture for the sea also holds the fair: look in it for what stands about 12 m along the mirrored ray.
        vec3 sky = mirrored(vW + Rs * 12.0 / max(length(Rs.xz), 0.3), Rs, vec2(0.0), 0.6 + 2.0 * uDayMix); sky = mix(sky, skyAt(Rs), 0.65 * uDayMix); float fr = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        c = c * (1.0 - fr) + sky * fr + spec * 0.6 + sunLight() * glitter(N, V, SUN, 0.004) * 0.5 * shade; c = mix(c, vec3(0.8) * (up + direct + diff * 0.2), clamp(froth, 0.0, 0.85)); gl_FragColor = vec4(c, 1.0);
      }` }), 7);
  const lawn: { mesh: THREE.Mesh; ball: THREE.Sphere }[] = [];
  // Grass: nine blades to a tuft, moved by the wind.
  if (w.grass.length) {
    const P: number[] = [], T: number[] = []; for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.035 + 0.11 * hash(i, 1), lean = 0.12 + 0.34 * hash(i, 2), h = 0.55 + 0.45 * hash(i, 3), b = a + (hash(i, 4) - 0.5) * 2, at = (t: number, s: number) => { const k = 0.011 * (1 - t * 0.85) * s; P.push(Math.cos(a) * r + Math.cos(b) * lean * t * t + Math.cos(b + 1.57) * k, h * t * (1 - 0.18 * t), Math.sin(a) * r + Math.sin(b) * lean * t * t + Math.sin(b + 1.57) * k); T.push(t); }; for (const [t0, t1] of [[0, 0.45], [0.45, 1]]) { at(t0, -1); at(t0, 1); at(t1, -1); at(t1, -1); at(t0, 1); at(t1, 1); } }
    // One piece for each 24 m of ground, so that what is too far to see is not drawn.
    const parts = new Map<string, Vec3[]>(); for (const t of w.grass) { const k = `${Math.round(t[0] / 24)},${Math.round(t[1] / 24)}`; parts.set(k, [...(parts.get(k) ?? []), t]); }
    const at = new THREE.Float32BufferAttribute(P, 3), up = new THREE.Float32BufferAttribute(T, 1);
    const blades = new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, vertexShader: /* glsl */ `
      attribute vec4 iAt; attribute float aT, iGlow; uniform float uTime; varying vec3 vW; varying vec3 vK;
      void main() { float h = fract(sin(dot(iAt.xz, vec2(12.99, 78.23))) * 43758.5), a = h * 6.28, far = distance(iAt.xyz, cameraPosition), s = iAt.w * smoothstep(70.0, 45.0, far); vec3 p = position; p.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xz; p *= vec3(s * 1.3, s, s * 1.3); p.xz *= 1.0 + 0.02 * far; p.x += aT * aT * s * 0.22 * (sin(uTime * 1.7 + iAt.x * 0.6 + iAt.z * 0.4) + 0.5 * sin(uTime * 4.1 + h * 9.0)); vW = iAt.xyz + p; vK = vec3(aT, h, iGlow); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`, fragmentShader: /* glsl */ `
      ${COMMON}
      varying vec3 vW; varying vec3 vK;
      void main() { if (vW.y < uClipY) discard; vec3 V = normalize(cameraPosition - vW), c = mix(mix(vec3(0.05, 0.075, 0.018), vec3(0.17, 0.14, 0.05), vK.y), mix(vec3(0.17, 0.2, 0.06), vec3(0.5, 0.4, 0.2), vK.y), vK.x), diff, spec; rig(vW, vec3(0.0, 1.0, 0.0), V, 20.0, diff, spec);
        float back = pow(max(dot(-V, SUN), 0.0), 3.0); diff += ambientAt(vW) + sunLight() * (0.5 * max(SUN.y, 0.2) + 0.2 + back * 0.9) * sunny(vW + vec3(0.0, 0.08, 0.0)) + vec3(1.0, 0.56, 0.24) * uWarm * vK.z; gl_FragColor = vec4(c * diff * 0.3183 * mix(0.35, 1.0, vK.x), 1.0); }` });
    for (const list of parts.values()) {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', at); g.setAttribute('aT', up); g.instanceCount = list.length;
      g.setAttribute('iAt', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(([x, z, h]) => [x, w.land(x, z) - 0.02, z, h])), 4)); g.setAttribute('iGlow', new THREE.InstancedBufferAttribute(new Float32Array(list.map(([x, z]) => w.glow(x, z))), 1));
      const ys = list.map(([x, z]) => w.land(x, z)), box = new THREE.Box3(); list.forEach(([x, z], i) => box.expandByPoint(new THREE.Vector3(x, ys[i], z))); g.boundingSphere = box.expandByScalar(0.8).getBoundingSphere(new THREE.Sphere()); const x = mesh(g, blades, 6); x.frustumCulled = true; lawn.push({ mesh: x, ball: g.boundingSphere });
    }
  }
  let trees: Grove | undefined; void loadPlants().then((ok) => { if (!ok) return; trees = grove(u, COMMON + '#define ambientAt(P) (ambientAt(P) + uGround * 0.55)\n', w.plants); root.add(trees.root); });
  return {
    root, water, wake, splash, warm: u.uWarm as { value: number },
    update(eye?: THREE.PerspectiveCamera) { if (!eye) return; ground.geometry = eye.position.y > 26 ? rough : land; trees?.update(eye); for (const l of lawn) l.mesh.visible = l.ball.distanceToPoint(eye.position) < 70; },
  };
}
