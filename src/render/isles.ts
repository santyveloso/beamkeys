/** Rocky islands in a clear sea, for any place: the land from a height function, turquoise shallows, surf, wakes, splashes and trees with real leaves. */
import * as THREE from 'three';
import type { RGB } from '../core/types';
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
  box: [number, number, number, number]; cell: number; plants: Plant[];
}
/** What the place tells its surfaces about light. The sun comes with the hour. */
const COMMON = /* glsl */ `
${LIGHTS_GLSL}
${SKY_GLSL}
uniform sampler2D uReflection; uniform mat4 uReflectMatrix; uniform float uPlain, uClipY; uniform vec3 uSunCol; uniform float uWarm; uniform mat4 uSunMatrix;
uniform highp sampler2DShadow uSunEdge;
#define SUN uSunDir
vec3 sunLight() { return uSunCol; }
float n3(vec3 p) { return texture(uNoise, p).r; }
/** 1 in the sun, 0 behind a house. */
float sunny(vec3 P) { vec3 c = (uSunMatrix * vec4(P, 1.0)).xyz * 0.5 + 0.5; if (min(c.x, c.y) < 0.004 || max(c.x, c.y) > 0.996) return 1.0; return 0.25 * (texture(uSunEdge, vec3(c.xy, c.z - 0.0012)) + texture(uSunEdge, vec3(c.xy + vec2(0.0007, 0.0003), c.z - 0.0012)) + texture(uSunEdge, vec3(c.xy + vec2(-0.0004, 0.0007), c.z - 0.0012)) + texture(uSunEdge, vec3(c.xy + vec2(-0.0003, -0.0007), c.z - 0.0012))); }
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
  const u: Uniforms = { ...shared, uScans: { value: scans }, uWarm: { value: 0 }, uWake: { value: wake }, uSplash: { value: splash } }; void loadScans();
  const root = new THREE.Group(), [x0, z0, x1, z1] = w.box, c = w.cell, nx = Math.round((x1 - x0) / c) + 1, nz = Math.round((z1 - z0) / c) + 1;
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.renderOrder = order; x.userData.owned = x.userData.skin = true; root.add(x); return x; };

  // Land: a grid, without the parts nobody could ever see.
  const H = new Float32Array(nx * nz); for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) H[k] = w.land(x0 + i * c, z0 + j * c);
  const at = new Int32Array(nx * nz).fill(-1), pos: number[] = [], nor: number[] = [], col: number[] = [], look: number[] = [], lit: number[] = [], idx: number[] = [], n = new THREE.Vector3();
  const point = (i: number, j: number) => {
    const k = j * nx + i; if (at[k] >= 0) return at[k];
    n.set(H[i ? k - 1 : k] - H[i < nx - 1 ? k + 1 : k], 2 * c, H[j ? k - nx : k] - H[j < nz - 1 ? k + nx : k]).normalize();
    const x = x0 + i * c, z = z0 + j * c, [a, soft] = w.paint(x, z, H[k], 1 - n.y); pos.push(x, H[k], z); nor.push(n.x, n.y, n.z); col.push(...a); look.push(soft); lit.push(w.glow(x, z)); return (at[k] = pos.length / 3 - 1);
  };
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const k = j * nx + i; if (Math.max(H[k], H[k + 1], H[k + nx], H[k + nx + 1]) < w.sea - 0.5) continue; const a = point(i, j), b = point(i + 1, j), d = point(i, j + 1), e = point(i + 1, j + 1); idx.push(a, d, b, b, d, e); }
  const land = new THREE.BufferGeometry(); for (const [name, a, size] of [['position', pos, 3], ['normal', nor, 3], ['aAlbedo', col, 3], ['aSoft', look, 1], ['aGlow', lit, 1]] as const) land.setAttribute(name, new THREE.Float32BufferAttribute(a, size)); land.setIndex(idx);
  mesh(land, new THREE.ShaderMaterial({ uniforms: u,
    vertexShader: 'attribute vec3 aAlbedo; attribute float aSoft, aGlow; varying vec3 vW, vN, vC; varying float vS, vG; void main() { vG = aGlow; vW = position; vN = normal; vC = aAlbedo; vS = aSoft; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      ${COMMON}
      ${SCAN_GLSL}
      varying vec3 vW, vN, vC; varying float vS, vG;
      void main() {
        if (vW.y < uClipY) discard;
        vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
        vec3 N = normalize(vN), Nr = N, Ns = N, K = vec3(1.0), C = vec3(1.0); float soft = smoothstep(0.35, 0.65, vS + (n3(vW * 0.35) - 0.5) * 0.7);
        if (soft < 0.99) K = scan(1, vW, Nr, 4.6, 1.5);
        if (soft > 0.01) C = scan(0, vW, Ns, 2.2, 0.45);
        N = normalize(mix(Nr, Ns, soft)); float lum = dot(mix(K, C, soft), vec3(0.3, 0.55, 0.15));
        // A dark wet band, and weed, where the sea reaches.
        float wet = smoothstep(${(w.sea + 0.75).toFixed(2)}, ${(w.sea + 0.1).toFixed(2)}, vW.y + (n3(vW * 0.5) - 0.5) * 0.7);
        vec3 c = vC * mix(1.0, lum, mix(0.95, 0.45, soft)) * mix(1.0, 0.42, wet * (1.0 - 0.45 * soft)), diff, spec; rig(vW, N, V, 40.0, diff, spec);
        diff += ambientAt(vW) * (0.8 + 0.3 * N.y) + sunLight() * max(dot(N, SUN), 0.0) * sunny(vW + N * 0.12) + uSunCol * 0.05 + vec3(1.0, 0.56, 0.24) * uWarm * vG * (0.55 + 0.45 * N.y);
        gl_FragColor = vec4(c * diff * 0.3183 + spec * wet * 0.2, 1.0);
      }` }), 6);

  // Sea: fine near the islands, coarse out to the horizon. aLook: depth, metres to the coast.
  const P: number[] = [], L: number[] = [], I: number[] = [], S = 2, map = new Map<string, number>(), far = 860;
  const v = (x: number, z: number, near: boolean) => { const key = `${x},${z}`; let k = map.get(key); if (k === undefined) { k = P.length / 3; map.set(key, k); P.push(x, w.sea, z); L.push(near ? Math.max(-0.5, w.sea - w.land(x, z)) : 7.9, near ? w.shore(x, z) : 90, near ? w.glow(x, z) : 0); } return k; };
  const quad = (x: number, z: number, s: number, near: boolean) => { const a = v(x, z, near), b = v(x + s, z, near), d = v(x, z + s, near), e = v(x + s, z + s, near); if (near && Math.max(L[a * 3], L[b * 3], L[d * 3], L[e * 3]) <= -0.4) return; I.push(a, d, b, b, d, e); };
  const N0 = 120; for (let x = -N0; x < N0; x += S) for (let z = -N0; z < N0; z += S) quad(x, z, S, true);
  for (let x = -far + (far % 40); x < far; x += 40) for (let z = -far + (far % 40); z < far; z += 40) if (x < -N0 || x >= N0 || z < -N0 || z >= N0) quad(x, z, 40, false);
  const sea = new THREE.BufferGeometry(); sea.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sea.setAttribute('aLook', new THREE.Float32BufferAttribute(L, 3)); sea.setIndex(I);
  const water = mesh(sea, new THREE.ShaderMaterial({ uniforms: u,
    vertexShader: 'attribute vec3 aLook; varying vec3 vW; varying vec3 vL; void main() { vW = position; vL = aLook; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      ${COMMON}
      ${CAUSTIC_GLSL}
      ${WATER_GLSL}
      uniform vec4 uWake[3], uSplash[6]; varying vec3 vW, vL;
      void main() {
        vec3 V = cameraPosition - vW, sun = sunLight(), S = SUN; float dist = length(V), foot = max(length(dFdx(vW.xz)), length(dFdy(vW.xz))); V /= dist;
        float d = max(vL.x, 0.0), calm = mix(0.2, 0.62, smoothstep(6.0, 60.0, vL.y)); Swell w = swell(vW.xz * 1.5, uTime * 0.7, foot * 1.5); w.slope *= calm;
        // Boats leave two arms of foam and a churned line; whoever jumps in leaves a ring.
        float foam = 0.0;
        for (int i = 0; i < 3; i++) { vec4 k = uWake[i]; if (k.w < 0.4) continue; vec2 q = vW.xz - k.xy; float s = sin(k.z), c = cos(k.z), back = q.x * s + q.y * c, side = abs(q.x * c - q.y * s), age = back / (k.w * 1.6);
          if (back > -2.6 && age < 5.0) { float open = 0.7 + max(back, 0.0) * 0.3, fade = exp(-max(age, 0.0) * 1.1) * min(1.0, k.w / 5.0); foam += fade * (smoothstep(0.55 + 0.05 * back, 0.0, abs(side - open)) * 0.9 + smoothstep(0.9, 0.1, side) * smoothstep(0.5, 2.5, back) * 0.8); w.slope += vec2(c, -s) * sin((side - open) * 5.0) * fade * 0.14 * smoothstep(2.0, 0.0, abs(side - open)); } }
        for (int i = 0; i < 6; i++) { vec4 k = uSplash[i]; if (k.z < 0.0) continue; vec2 q = vW.xz - k.xy; float r = length(q) + 1e-3, front = k.w * sqrt(k.z) * 1.3, on = (1.0 - k.z) * smoothstep(0.9, 0.0, abs(r - front)); foam += on * 0.9 + (1.0 - k.z) * (1.0 - k.z) * smoothstep(k.w * 0.6, 0.0, r); w.slope += q / r * sin((r - front) * 7.0) * on * 0.5; }
        vec3 N = normalize(vec3(-w.slope.x, 1.0, -w.slope.y)), diff, spec; float nv = max(dot(N, V), 0.02), wide = sqrt(w.rough); vec3 R = reflect(-V, N); R.y = abs(R.y) + wide; R = normalize(R);
        // Lamps drown in the midday sun, and far away their pools on the water are too small to see.
        float lamps = smoothstep(130.0, 95.0, dist) * smoothstep(3.0, 2.0, sun.x); diff = spec = vec3(0.0); if (lamps > 0.0) { rig(vW, N, V, 90.0, diff, spec); diff *= lamps; spec *= lamps; } diff += vec3(1.0, 0.56, 0.24) * uWarm * vL.z * 0.8; float fr = 0.02 + 0.98 * pow(1.0 - nv, 5.0) / (1.0 + 9.0 * wide);
        // Pale sand with dark meadows of weed, seen through water that takes the red first.
        vec2 at = vW.xz - V.xz / max(V.y, 0.3) * d * 0.5; float weed = smoothstep(0.5, 0.62, n3(vec3(at.x, 0.3, at.y) * 0.045) * 0.65 + n3(vec3(at.x, 0.1, at.y) * 0.19) * 0.35) * smoothstep(0.7, 2.0, d);
        vec3 bed = mix(vec3(0.62, 0.52, 0.36), vec3(0.09, 0.13, 0.07), weed * 0.85) * (0.75 + 0.5 * n3(vec3(at.x, 0.0, at.y) * 0.7));
        float net = smoothstep(0.05, 0.4, d) * exp(-d * 0.3) / (1.0 + dist * dist * 0.0004); net = net > 0.05 ? (net - 0.05) * caustic(at * 0.3, uTime * 0.6) : 0.0;
        vec3 direct = sun * max(S.y, 0.0) * 0.3183, lightIn = uSkyLight * 0.5 + direct + diff * 0.2, onBed = uSkyLight * 0.45 + direct * (0.7 + 1.6 * net) + diff * (0.3 + net);
        vec3 body = poolColour(d, bed, mix(vec3(0.012, 0.19, 0.22), vec3(0.004, 0.052, 0.1), smoothstep(3.0, 9.0, d)), vec3(0.72, 0.105, 0.075), max(V.y, 0.08), lightIn, onBed);
        vec3 c = body * (1.0 - fr) + mirrored(vW, R, -w.slope * vec2(0.05, 0.12) / (1.0 + dist * 0.006), 0.8 + 2.0 * wide) * fr + spec * 0.55 + sun * glitter(N, V, S, w.rough * 2.0 + 0.002) * 0.35;
        foam = foam * smoothstep(0.32, 0.62, lace(vW.xz * 1.4, uTime * 1.6) + 0.35 * min(foam, 1.0)) + foamAt(vW.xz, vL.y * 1.6 + 0.6, w.height * 0.4, uTime) * 0.75 * smoothstep(7.0, 2.0, vL.y) / (1.0 + foot);
        c = mix(c, vec3(0.8, 0.83, 0.83) * (uSkyLight * 0.45 + direct + diff * 0.3183), clamp(foam, 0.0, 0.94));
        // At the horizon the sea takes the colour of the sky over it.
        if (dist > 200.0) c = mix(c, skyAt(normalize(vec3(-V.x, 0.015, -V.z))), smoothstep(200.0, 800.0, dist) * 0.96);
        gl_FragColor = vec4(c, 1.0);
      }` }), 8);
  let trees: Grove | undefined; void loadPlants().then((ok) => { if (!ok) return; trees = grove(u, COMMON, w.plants); root.add(trees.root); });
  return {
    root, water, wake, splash, warm: u.uWarm as { value: number },
    update(eye?: THREE.PerspectiveCamera) { if (eye) trees?.update(eye); },
  };
}
