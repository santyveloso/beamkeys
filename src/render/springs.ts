/**
 * Hot springs by the sea: sinter terraces, coloured water, surf, steam, and leaves of light.
 * Everything is lit by the same lamps as the rest of the show, plus a low sun that goes down while you play.
 */
import * as THREE from 'three';
import { hash, hexToLinear } from '../core/math';
import { AMBIENCES } from '../core/palettes';
import type { RGB } from '../core/types';
import type { Voice } from '../core/voices';
import { CAUSTIC_GLSL, LIGHTS_GLSL, SKY_GLSL } from './glsl';
import type { Uniforms } from './lit';
import { WATER_GLSL } from './water';
import { grove, loadPlants, type Grove, type Plant } from './plants';

export interface Lamp { x: number; y: number; z: number; radius: number; r: number; g: number; b: number }
export interface SceneFrame { dt: number; time: number; beat: number; energy: number; level: number; voices: readonly Voice[]; ambience: number; own: boolean; eye?: THREE.PerspectiveCamera }
/** A part of a venue that draws itself. */
export interface VenueScene { root: THREE.Object3D; /** What it was made from, for the model on the map. */ plan?: Springs; /** Or that model itself: triangles and bright lines. */ model?(): { t?: number[]; line?: [THREE.Vector3, THREE.Vector3]; c: RGB; kind: 'plain' | 'cloth' | 'lamp' }[]; /** Lies at the mirror or below it, so no reflection ever shows it. */ low: THREE.Object3D[]; lamps: Lamp[]; update(f: SceneFrame): void; /** Work the graphics chip does before the picture is drawn: `draw` fills a small picture with a material; `lights` is how many lamps are on. */ simulate?(draw: (m: THREE.Material, target: THREE.WebGLRenderTarget) => void, lights: number): void; dispose?(): void; /** Made once and used again on every visit: nobody throws it away. */ kept?: boolean }

const COMMON = /* glsl */ `
${LIGHTS_GLSL}
${SKY_GLSL}
uniform sampler2D uReflection; uniform mat4 uReflectMatrix; uniform float uPlain;
uniform vec3 uSunCol;
// The sun of the hour. A show without a clock keeps its own low sun over the sea.
#define SUN (uSunCol.r > 0.0 ? uSunDir : vec3(0.504, 0.075, -0.860))
vec3 sunLight() { return mix(vec3(4.6, 2.0, 0.75), vec3(4.8, 4.3, 3.6), uDayMix) * (1.0 - uNight); }
float n3(vec3 p) { return texture(uNoise, p).r; }
/** What the water sees: the drawn reflection, and the sky wherever that picture ends. */
vec3 mirrored(vec3 P, vec3 R, vec2 bend, float blur) {
  vec4 q = uReflectMatrix * vec4(P, 1.0); vec2 st = q.xy / q.w * 0.5 + 0.5 + bend;
  vec2 e = smoothstep(vec2(0.0), vec2(0.04), st) * smoothstep(vec2(0.0), vec2(0.04), 1.0 - st);
  vec3 sky = skyAt(normalize(vec3(R.x, max(R.y, 0.004), R.z)));
  return mix(sky, min(textureLod(uReflection, clamp(st, 0.0, 1.0), blur).rgb, vec3(3.0)), e.x * e.y * (1.0 - uPlain));
}
/** Every lamp of the show on a surface: x = soft light, and a highlight for wet skin. */
void rig(vec3 P, vec3 N, vec3 V, float gloss, out vec3 diff, out vec3 spec) {
  diff = vec3(0.0); spec = vec3(0.0); vec3 L, E; float slot;
  FOR_LIGHTS(P, if (spotAt(li, P, N, L, E, slot)) { float nl = max(dot(N, L), 0.0); diff += E * nl; spec += E * nl * pow(max(dot(N, normalize(L + V)), 0.0), gloss); })
  for (int i = 0; i < uPointCount; i++) { E = pointAt(i, P, L); float nl = max(dot(N, L), 0.0); diff += E * nl; spec += E * nl * pow(max(dot(N, normalize(L + V)), 0.0), gloss); }
}
`;

/** Rock, sinter, earth and leaves. `aLook`: wetness, kind (0 mineral, 1 leaves), openness. */
function groundMaterial(shared: Uniforms) {
  return new THREE.ShaderMaterial({
    uniforms: shared,
    vertexShader: /* glsl */ `
      attribute vec3 aAlbedo, aLook; varying vec3 vW, vN, vC, vL;
      void main() {
        vec4 p = vec4(position, 1.0); vec3 n = normal; vC = aAlbedo; vL = aLook;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
          float h = fract(sin(dot(instanceMatrix[3].xz, vec2(12.99, 78.23))) * 43758.5); vC *= mix(vec3(0.6, 0.75, 0.7), vec3(1.5, 1.25, 0.8), h);
        #endif
        vW = p.xyz; vN = n; gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      ${COMMON}
      precision highp sampler2DArray;
      uniform sampler2DArray uRelief;
      varying vec3 vW, vN, vC, vL;
      void main() {
        vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
        float leaf = vL.y, near = 1.0 / (1.0 + dist * 0.05), f = mix(0.9, 2.3, leaf);
        // Small relief: ripples left by running water, or bunches of leaves.
        vec3 a1 = texture(uNoise, vW * f * 0.5).rgb - 0.5, a2 = texture(uNoise, vW.zxy * f * 0.9 + 0.3).rgb - 0.5, g = vec3(a1.r, a2.r, a1.b * 0.35), g2 = vec3(a2.b, a1.g, a2.g) * 0.55;
        vec3 N = normalize(normalize(vN) + g * mix(1.3 - 1.0 * vL.x, 2.6, leaf) + g2 * mix(0.6 * (1.0 - 0.7 * vL.x), 2.6, leaf) * near);
        float grain = 0.5 + a1.r * 0.6 + a2.r * 0.4;
        vec3 base = vC;
        if (leaf < 0.5) {
          // Baked stratified rock relief on coastal rock & sinter ledges.
          bool top = abs(vN.y) > 0.65;
          vec3 rT = top ? vec3(1, 0, 0) : (abs(vN.x) > 0.7 ? vec3(0, 0, 1) : vec3(1, 0, 0));
          vec3 rB = top ? vec3(0, 0, 1) : vec3(0, 1, 0);
          vec2 rp = top ? vW.xz : vec2(abs(vN.x) > 0.7 ? vW.z : vW.x, vW.y);
          vec4 rk = texture(uRelief, vec3(rp * (1.0 / 3.2), 8.0));
          float rNear = 1.0 - smoothstep(10.0, 48.0, dist), dryRock = 1.0 - 0.6 * vL.x;
          vec2 rsl = (rk.rg - 0.5) * (2.6 * dryRock);
          N = normalize(mix(N, normalize(N - rT * rsl.x - rB * rsl.y), rNear));
          base *= mix(1.0, (0.68 + 0.64 * rk.b) * rk.a, rNear * (0.55 + 0.45 * dryRock));
          // Sinter grows in scales: thin pale lips around little basins of rust, mustard and grey.
          float skin = smoothstep(0.1, 0.3, vL.x) * smoothstep(0.55, 0.9, vN.y);
          if (skin > 0.01) {
          float m = (n3(vW * vec3(0.3, 0.0, 0.3)) * 0.55 + n3(vW * vec3(0.8, 0.0, 0.8) + 0.2) * 0.3 + n3(vW * vec3(2.1, 0.0, 2.1)) * 0.15) * 9.0, t = fract(m), aa = clamp(fwidth(m), 0.02, 1.0), k = fract(sin(floor(m) * 12.99) * 437.58);
          float lipLine = smoothstep(0.7 - aa, 0.86, t) * (1.0 - smoothstep(0.93, 1.0 + aa * 0.5, t)) * (1.0 - smoothstep(0.4, 1.0, aa));
          vec3 tone = k < 0.3 ? vec3(0.44, 0.15, 0.03) : k < 0.55 ? vec3(0.5, 0.3, 0.07) : k < 0.8 ? vec3(0.52, 0.42, 0.29) : vec3(0.24, 0.25, 0.09);
          base = mix(base, mix(mix(base, tone, 0.6), vec3(0.78, 0.64, 0.44), lipLine * 0.75), skin);
          N = normalize(N + vec3(g.x, 0.0, g.z) * lipLine * skin * 1.5);
          }
        }
        vec3 c = base * mix(0.55 + 0.9 * grain, 0.25 + 1.6 * grain * grain * 1.3, leaf);
        vec3 diff, spec; rig(vW, N, V, mix(12.0, 90.0, vL.x), diff, spec);
        float s = max(dot(N, SUN), 0.0), back = pow(max(dot(-V, SUN), 0.0), 3.0);
        diff += (ambientAt(vW) * (0.85 + 0.25 * N.y) + bounceAt(vW, N) + sunLight() * (s + leaf * back * 0.5)) * vL.z;
        vec3 col = c * diff * 0.3183 + spec * vL.x * 0.35;
        if (vL.x > 0.02) {
          // A skin of water runs over the terraces.
          vec3 Nw = normalize(vec3(g.x * 0.12, 1.0, g.z * 0.12) + (normalize(vN) - vec3(0.0, 1.0, 0.0)) * 0.6), R = reflect(-V, Nw);
          float fr = 0.03 + 0.97 * pow(1.0 - max(dot(Nw, V), 0.0), 4.0);
          vec4 q = uReflectMatrix * vec4(vW, 1.0); vec2 st = clamp(q.xy / q.w * 0.5 + 0.5 + g.xz * 0.05, 0.0, 1.0);
          col += min(textureLod(uReflection, st, 2.5).rgb, vec3(3.0)) * fr * vL.x * 0.75 * smoothstep(0.5, 0.95, vN.y);
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

/** Springs and sea. `aLook`: depth in metres (springs) or distance from the shore (sea), kind (0 spring, 1 sea), blueness. */
function waterMaterial(shared: Uniforms) {
  return new THREE.ShaderMaterial({
    uniforms: shared,
    vertexShader: 'attribute vec3 aLook; varying vec3 vW, vL; void main() { vW = position; vL = aLook; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      ${COMMON}
      ${CAUSTIC_GLSL}
      varying vec3 vW, vL;
      ${WATER_GLSL}
      vec2 slope(vec2 p, float t) { return (texture(uNoise, vec3(p, t)).rg - vec2(0.5, 0.52)); }
      void main() {
        vec3 V = cameraPosition - vW, sun = sunLight(), S = SUN; float dist = length(V), foot = max(length(dFdx(vW.xz)), length(dFdy(vW.xz))); V /= dist;
        if (vL.y > 0.5) {
          float d = vL.x, shelf = exp(-d * 0.09); Swell w = swell(vW.xz, uTime * 0.8, foot); w.slope *= mix(1.0, 0.6, shelf);
          vec3 N = normalize(vec3(-w.slope.x, 1.0, -w.slope.y)), diff, spec; float nv = max(dot(N, V), 0.02), wide = sqrt(w.rough);
          // Seen flat, only the sides of the waves that face the eye are visible, and they mirror a higher part of the sky.
          vec3 R = reflect(-V, N); R.y = abs(R.y) + wide * 1.3; R = normalize(R); rig(vW, N, V, 120.0, diff, spec);
          float fr = 0.02 + 0.98 * pow(1.0 - nv, 5.0) / (1.0 + 14.0 * wide);
          vec3 light = (uSkyLight * 1.4 + sun * (max(S.y, 0.0) * 0.9 + 0.04)) * 0.3183;
          vec3 body = mix(vec3(0.006, 0.045, 0.075), vec3(0.03, 0.17, 0.17), shelf); body += vec3(0.01, 0.075, 0.06) * smoothstep(0.0, 0.4, w.height) * (0.5 + 0.9 * pow(max(dot(-V, S), 0.0), 3.0));
          vec3 col = body * (light + diff * 0.1) * (1.0 - fr) + skyAt(R) * fr + spec * 0.5 + sun * glitter(N, V, S, w.rough * 2.0 + 0.0014) * 0.5;
          float foam = foamAt(vW.xz, d, w.height, uTime) / (1.0 + foot * 0.35);
          col = mix(col, vec3(0.74, 0.78, 0.78) * (light + diff * 0.3183), clamp(foam, 0.0, 0.94));
          gl_FragColor = vec4(col, 1.0); return;
        }
        float near = 1.0 / (1.0 + dist * 0.05), d = max(vL.x, 0.0) + (n3(vW * vec3(0.32, 0.0, 0.32) + 0.1) - 0.5) * 0.24 * smoothstep(0.02, 0.3, vL.x);
        vec2 r = slope(vW.xz * 0.6, uTime * 0.05) + 0.6 * slope(vW.xz * 1.9, uTime * 0.09);
        // The bed is seen where the bent ray meets it, so its marks slide under the surface as the eye moves.
        vec2 at = vW.xz - V.xz / max(V.y, 0.3) * d * 0.55 + r * 0.12 * min(d, 1.0);
        float mott = n3(vec3(at.x, 0.2, at.y) * 0.55), crust = n3(vec3(at.x, 0.5, at.y) * 2.3), grit = n3(vec3(at.x, 0.8, at.y) * 7.0);
        // Antimony and arsenic: a burnt orange crust on the shelf, thinning to grey silica as it goes down.
        vec3 bed = mix(vec3(0.66, 0.235, 0.045), vec3(0.42, 0.12, 0.022), smoothstep(0.42, 0.62, mott)); bed = mix(bed, vec3(0.72, 0.47, 0.2), smoothstep(0.52, 0.72, crust) * 0.55);
        bed = mix(vec3(0.7, 0.58, 0.42), bed, smoothstep(0.0, 0.07, d + (grit - 0.5) * 0.06)); bed = mix(bed, mix(vec3(0.42, 0.37, 0.22), vec3(0.5, 0.52, 0.46), vL.z), smoothstep(0.35, 1.2, d + (mott - 0.5) * 0.8)); bed *= 0.55 + 0.9 * mix(0.5, grit * 0.5 + crust * 0.5, 0.4 + 0.6 * near);
        vec3 murk = mix(vec3(0.115, 0.215, 0.15), vec3(0.035, 0.26, 0.3), vL.z), take = mix(vec3(1.25, 0.62, 0.95), vec3(1.5, 0.42, 0.36), vL.z);
        // Champagne: threads of gas that rise and burst.
        vec2 cell = vW.xz * 2.6, id = floor(cell); float h = skyHash(id), age = fract(uTime * (0.35 + 0.5 * h) + h * 9.0), rad = length(fract(cell) - 0.5 - 0.25 * vec2(sin(h * 40.0), cos(h * 60.0)));
        float ring = smoothstep(0.05, 0.0, abs(rad - age * 0.24)) * (1.0 - age) * step(0.62, h) * smoothstep(0.25, 0.9, d) / (1.0 + dist * 0.06);
        vec3 N = normalize(vec3(r.x * 0.16 * near, 1.0, r.y * 0.16 * near)), R = reflect(-V, N), diff, spec; rig(vW, vec3(0.0, 1.0, 0.0), V, 200.0, diff, spec);
        float fr = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0), net = smoothstep(0.03, 0.25, d) * exp(-d * 0.35) / (1.0 + dist * dist * 0.0006);
        if (net > 0.02) net *= caustic(at * 0.42, uTime * 0.55); else net = 0.0;
        vec3 direct = sun * max(S.y, 0.0) * 0.3183, lightIn = uSkyLight * 0.5 + direct + diff * 0.42, onBed = uSkyLight * 0.5 + direct * (0.72 + 1.5 * net) + diff * (0.42 + 1.2 * net);
        vec3 col = poolColour(d, bed, murk, take, max(V.y, 0.05), lightIn, onBed) * (1.0 - fr) + diff * net * 0.08 + mirrored(vW, R, r * vec2(0.02, 0.05) * near, 0.6) * fr + spec * 0.6 + sun * glitter(N, V, S, 0.0016) * 0.4;
        col += ring * (uSkyLight * 0.35 + direct * 0.4 + diff * 0.12);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

/** Steam: soft cards that rise, lean with the wind and take the light of the beams they cross. */
export function steam(shared: Uniforms, at: readonly [number, number, number, number][]) {
  const g = new THREE.InstancedBufferGeometry(), N = at.length;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = N;
  g.setAttribute('iAt', new THREE.InstancedBufferAttribute(new Float32Array(at.flat()), 4));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      ${LIGHTS_GLSL}
      attribute vec4 iAt; uniform float uNight; varying vec2 vP; varying vec4 vC; varying float vS; varying vec3 vW;
      void main() {
        float seed = fract(iAt.x * 0.137 + iAt.z * 0.291), t = fract(uTime * (0.045 + 0.02 * seed) + seed * 7.0);
        vec3 c = iAt.xyz + vec3(-3.2 * t * t - 0.6 * sin(uTime * 0.4 + seed * 9.0) * t, t * (4.5 + 3.5 * seed), 1.0 * t * t); float s = iAt.w * (0.55 + 1.7 * t);
        vec3 L, E, sum = uSkyLight * 0.75 + vec3(0.5, 0.2, 0.08) * (1.0 - uNight) * 0.7; float slot;
        for (int i = 0; i < uPointCount; i++) sum += pointAt(i, c, L) * 0.55;
        FOR_LIGHTS(c, if (spotAt(li, c, vec3(0.0), L, E, slot)) sum += E * 0.05;) sum = sum / (1.0 + 0.12 * max(sum.r, max(sum.g, sum.b)));
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(0.0, 1.0, 0.0);
        vP = position.xy; vS = seed; vW = c + (right * position.x + up * position.y * 1.15) * s; vC = vec4(sum * 0.3183, sin(3.1416 * pow(t, 0.6)) * smoothstep(1.5, 6.0, distance(c, cameraPosition)));
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      precision highp sampler3D; uniform sampler3D uNoise; uniform float uTime, uClipY; varying vec2 vP; varying vec4 vC; varying float vS; varying vec3 vW;
      void main() {
        if (vW.y < uClipY) discard;
        vec3 q = vW * vec3(0.075, 0.05, 0.075) - vec3(0.0, uTime * 0.045, 0.0); vec2 w1 = texture(uNoise, q * 1.3 + vS).rg, b = vP + 0.9 * (w1 - 0.5);
        float r = dot(b, b), n = w1.r * 0.55 + texture(uNoise, q * 3.4).r * 0.45, soft = max(0.0, 1.0 - r);
        gl_FragColor = vec4(vC.rgb, vC.a * soft * soft * smoothstep(1.0, 0.7, dot(vP, vP)) * smoothstep(0.38, 0.66, n) * 0.62);
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = 12;
  return m;
}

/** A leaf of stretched film inside a frame. `s` runs from the foot to the tip, `v` from edge to edge (-1..1). */
export interface Leaf { at(s: number, v: number): THREE.Vector3; colour: RGB; tip: RGB; width: number; /** Place in the row, -1..1. */ row: number; neon: number; ribs: number; rows: number; cols: number }
const LEAF_FRAG = /* glsl */ `
  ${LIGHTS_GLSL}
  uniform vec4 uLeaf[16]; uniform vec3 uTip[16]; uniform float uClipY, uNight; uniform vec4 uWave; varying vec3 vW, vN; varying vec4 vA; varying float vRibs;
  float wave(float s, float row) { float x = s * 0.75 - uWave.x * 0.5 + abs(row) * uWave.z; return uWave.y * exp(-(1.0 - fract(x)) * 4.5); }
  void main() {
    if (vW.y < uClipY) discard;
    int i = int(vA.z + 0.5); vec4 k = uLeaf[i]; float s = vA.x, e = vA.y, lift = k.a * (1.0 + 2.6 * wave(s, vA.w));
    vec3 c = mix(k.rgb, uTip[i], smoothstep(0.15, 1.0, s));
    #ifdef NEON
      gl_FragColor = vec4((c * 5.2 + dot(c, vec3(0.33)) * 0.9) * lift, 1.0);
    #else
      vec3 N = normalize(vN), V = normalize(cameraPosition - vW); if (dot(N, V) < 0.0) N = -N;
      // Film lit from its edge: bright beside the tube, thinner in the middle, creased at every rib.
      float edge = 1.0 - abs(e), q = fract(s * vRibs - 0.6 * (1.0 - e * e)), rib = smoothstep(0.045, 0.0, min(q, 1.0 - q)), puff = sin(3.1416 * q);
      float glow = 1.5 * exp(-edge * 5.0) + 0.42 + 0.16 * puff;
      vec3 L, E, spots = vec3(0.0); float slot;
      FOR_LIGHTS(vW, if (spotAt(li, vW, vec3(0.0), L, E, slot)) spots += E * (0.3 + 0.7 * abs(dot(L, N)));)
      vec3 film = vec3(0.5, 0.47, 0.44), col = c * glow * lift * (1.0 - 0.45 * rib) + film * (c * 0.7 + 0.3) * (spots * 0.12 + uSkyLight * (0.12 + 0.1 * puff) + uAmbient * 0.3);
      float sheen = pow(1.0 - abs(dot(N, V)), 3.0); col += uSkyLight * sheen * 0.25;
      gl_FragColor = vec4(col, mix(0.74 + 0.16 * exp(-edge * 5.0), 0.94, max(rib * 0.8, sheen)));
    #endif
  }`;
const LEAF_VERT = 'attribute vec4 aLeaf; attribute float aRibs; varying vec3 vW, vN; varying vec4 vA; varying float vRibs; void main() { vW = position; vN = normal; vA = aLeaf; vRibs = aRibs; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }';

function leafMeshes(shared: Uniforms, leaves: readonly Leaf[]) {
  const film: number[] = [], filmN: number[] = [], filmA: number[] = [], filmR: number[] = [], filmI: number[] = [], neon: number[] = [], neonA: number[] = [], neonI: number[] = [];
  leaves.forEach((l, k) => {
    const o = film.length / 3, d = 0.01, S = (i: number) => i / l.rows, X = (j: number) => (j / l.cols) * 2 - 1;
    for (let i = 0; i <= l.rows; i++) for (let j = 0; j <= l.cols; j++) {
      const s = S(i), v = X(j), p = l.at(s, v), a = l.at(Math.min(1, s + d), v).sub(l.at(Math.max(0, s - d), v)), b = l.at(s, Math.min(1, v + d)).sub(l.at(s, Math.max(-1, v - d))), n = b.cross(a);
      if (n.lengthSq() < 1e-12) n.set(0, 0, 1); n.normalize();
      film.push(p.x, p.y, p.z); filmN.push(n.x, n.y, n.z); filmA.push(s, v, k, l.row); filmR.push(l.ribs);
    }
    for (let i = 0; i < l.rows; i++) for (let j = 0; j < l.cols; j++) { const a = o + i * (l.cols + 1) + j, b = a + l.cols + 1; filmI.push(a, a + 1, b + 1, a, b + 1, b); }
    // The tube: a ring of six points carried around the edge.
    const line = outline(l, 60), q = neon.length / 3, M = line.length;
    line.forEach(({ p, s }, i) => {
      const t = line[(i + 1) % M].p.clone().sub(line[(i + M - 1) % M].p).normalize(), u = new THREE.Vector3(0, 0, 1).cross(t).normalize(), w = t.clone().cross(u);
      for (let h = 0; h < 6; h++) { const a = (h / 6) * 2 * Math.PI, r = l.neon; neon.push(p.x + (u.x * Math.cos(a) + w.x * Math.sin(a)) * r, p.y + (u.y * Math.cos(a) + w.y * Math.sin(a)) * r, p.z + (u.z * Math.cos(a) + w.z * Math.sin(a)) * r); neonA.push(s, 0, k, l.row); }
    });
    for (let i = 0; i < M; i++) for (let h = 0; h < 6; h++) { const a = q + i * 6 + h, b = q + i * 6 + ((h + 1) % 6), c = q + ((i + 1) % M) * 6 + h, e = q + ((i + 1) % M) * 6 + ((h + 1) % 6); neonI.push(a, b, e, a, e, c); }
  });
  const make = (pos: number[], nor: number[] | null, a: number[], r: number[], idx: number[], tube: boolean) => {
    const g = new THREE.BufferGeometry(), f = (n: string, x: number[], c: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(x, c));
    f('position', pos, 3); f('normal', nor ?? pos, 3); f('aLeaf', a, 4); f('aRibs', r, 1); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ defines: tube ? { NEON: '' } : {}, uniforms: shared, vertexShader: LEAF_VERT, fragmentShader: LEAF_FRAG, side: THREE.DoubleSide, transparent: !tube, depthWrite: tube }));
    m.frustumCulled = false; m.renderOrder = tube ? 4 : 11;
    return m;
  };
  return [make(film, filmN, filmA, filmR, filmI, false), make(neon, null, neonA, new Array(neon.length / 3).fill(0), neonI, true)];
}
/** Once around a leaf: up one edge, over the tip and down the other. */
export function outline(l: Leaf, n: number): { p: THREE.Vector3; s: number; side: number }[] {
  const up = Array.from({ length: n + 1 }, (_, i) => { const s = 1 - (1 - i / n) ** 1.35; return { p: l.at(s, 1), s, side: 1 }; }), down = Array.from({ length: n - 1 }, (_, i) => { const s = 1 - ((i + 1) / n) ** 1.35; return { p: l.at(s, -1), s, side: -1 }; });
  return [...up, ...down];
}

export interface Look { h: number; c: RGB; wet: number; open?: number }
export interface Springs {
  /** Ground: height, colour and wetness at a point. */
  ground(x: number, z: number): Look;
  fine: { box: [number, number, number, number]; cell: number };
  wide: { box: [number, number, number, number]; cell: number };
  /** Spring at a point: surface height and blueness, or nothing. */
  spring(x: number, z: number): { y: number; blue: number } | null;
  /** Metres from the shore, positive out at sea. */
  sea(x: number, z: number): number;
  seaLevel: number;
  trees: { x: number; y: number; z: number; size: number }[];
  /** The same bush in real leaves, shown as soon as they have loaded. */
  plants?: Plant[];
  steam: [number, number, number, number][];
  leaves: Leaf[];
  /** Which leaves light their surroundings, from where, and how strongly. */
  lights: { leaf: number; at: [number, number, number]; power: number; radius: number }[];
}

function landMesh(w: Springs, box: [number, number, number, number], cell: number, drop: number, skip?: [number, number, number, number]) {
  const nx = Math.round((box[2] - box[0]) / cell) + 1, nz = Math.round((box[3] - box[1]) / cell) + 1, n = nx * nz, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), look = new Float32Array(n * 3), idx: number[] = [], H = new Float32Array(n);
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) { const x = box[0] + i * cell, z = box[1] + j * cell, q = w.ground(x, z); H[k] = q.h; pos.set([x, q.h - drop, z], k * 3); col.set(q.c, k * 3); look.set([q.wet, 0, q.open ?? 1], k * 3); }
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    const l = H[i ? k - 1 : k], r = H[i < nx - 1 ? k + 1 : k], u = H[j ? k - nx : k], d = H[j < nz - 1 ? k + nx : k], v = new THREE.Vector3(l - r, 2 * cell, u - d).normalize(); nor.set([v.x, v.y, v.z], k * 3);
    // Folds between the terraces stay darker than their edges.
    look[k * 3 + 2] *= Math.min(1.15, Math.max(0.45, 1 - ((l + r + u + d) / 4 - H[k]) * 5));
    if (i === nx - 1 || j === nz - 1) continue;
    const x = box[0] + i * cell, z = box[1] + j * cell;
    if (skip && x > skip[0] && x + cell < skip[2] && z > skip[1] && z + cell < skip[3]) continue;
    idx.push(k, k + nx, k + 1, k + 1, k + nx, k + nx + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aAlbedo', new THREE.BufferAttribute(col, 3)); g.setAttribute('aLook', new THREE.BufferAttribute(look, 3)); g.setIndex(idx);
  return g;
}
function waterMesh(w: Springs) {
  const pos: number[] = [], look: number[] = [], idx: number[] = [];
  const quad = (x: number, z: number, c: number, y: number, at: (x: number, z: number) => [number, number, number]) => { const o = pos.length / 3; for (const [a, b] of [[0, 0], [0, c], [c, c], [c, 0]]) { pos.push(x + a, y, z + b); look.push(...at(x + a, z + b)); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const { box, cell } = w.fine;
  for (let z = box[1]; z < box[3]; z += cell) for (let x = box[0]; x < box[2]; x += cell) { const s = w.spring(x + cell / 2, z + cell / 2); if (s && w.ground(x + cell / 2, z + cell / 2).h < s.y + 0.16) quad(x, z, cell, s.y, (a, b) => [s.y - w.ground(a, b).h, 0, s.blue]); }
  const near = [-90, -84, 90, 60];
  for (const [c, x0, z0, x1, z1] of [[3, ...near], [30, -420, -414, 420, 300]]) for (let z = z0; z < z1; z += c) for (let x = x0; x < x1; x += c) {
    if (c > 3 && x >= near[0] && x < near[2] && z >= near[1] && z < near[3]) continue;
    if (Math.max(w.sea(x, z), w.sea(x + c, z), w.sea(x, z + c), w.sea(x + c, z + c)) > -4) quad(x, z, c, w.seaLevel, (a, b) => [Math.max(0, w.sea(a, b)), 1, 0]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aLook', new THREE.Float32BufferAttribute(look, 3)); g.setIndex(idx);
  return g;
}
/** A round coastal tree: five clumps of leaves on a short trunk. */
function treeShape() {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], look: number[] = [];
  for (let k = 0; k < 26; k++) {
    const g = new THREE.IcosahedronGeometry(1, 0), p = g.getAttribute('position'), a = k * 2.4, e = 1 - (k + 0.5) / 26 * 1.25, r = Math.sqrt(1 - e * e) * 0.66, c = [Math.cos(a) * r, 0.72 + 0.5 * e, Math.sin(a) * r], s = 0.24 + 0.14 * hash(k, 4);
    for (let i = 0; i < p.count; i++) { const q = 1 + 0.35 * (hash(Math.round(p.getX(i) * 40) + k * 9, Math.round(p.getY(i) * 40 + p.getZ(i) * 90)) - 0.5); pos.push(c[0] + p.getX(i) * s * q, c[1] + p.getY(i) * s * 0.8 * q, c[2] + p.getZ(i) * s * q); nor.push(p.getX(i), p.getY(i) + 0.25, p.getZ(i)); col.push(0.075, 0.105, 0.03); look.push(0, 1, 0.3 + 0.7 * Math.min(1, Math.max(0, (c[1] + p.getY(i) * s - 0.35) / 0.95))); }
  }
  const g = new THREE.BufferGeometry(), f = (n: string, x: number[]) => g.setAttribute(n, new THREE.Float32BufferAttribute(x, 3));
  f('position', pos); f('normal', nor); f('aAlbedo', col); f('aLook', look);
  return g;
}

/** Builds the place once; after an edit of the rig the same meshes are used again. */
export function springs(shared: Uniforms, w: Springs): VenueScene {
  const u: Uniforms = { ...shared, uLeaf: { value: w.leaves.map(() => new THREE.Vector4()) }, uTip: { value: w.leaves.map(() => new THREE.Vector3()) }, uWave: { value: new THREE.Vector4() } };
  while (u.uLeaf.value.length < 16) { u.uLeaf.value.push(new THREE.Vector4()); u.uTip.value.push(new THREE.Vector3()); }
  const root = new THREE.Group(), ground = groundMaterial(shared), add = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.renderOrder = order; root.add(x); };
  const f = w.fine.box, c = w.wide.cell;
  add(landMesh(w, f, w.fine.cell, 0), ground, 6); add(landMesh(w, w.wide.box, c, 0.12, f), ground, 7); add(waterMesh(w), waterMaterial(shared), 8);
  const wood = new THREE.InstancedMesh(treeShape(), ground, w.trees.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  w.trees.forEach((t, i) => wood.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, t.y, t.z), q.setFromAxisAngle(Y, i * 1.7), new THREE.Vector3(t.size, t.size * (0.85 + 0.4 * hash(i, 6)), t.size))));
  wood.frustumCulled = false; wood.renderOrder = 6; root.add(wood, ...leafMeshes(u, w.leaves), steam(shared, w.steam));
  let bush: Grove | undefined; if (w.plants) void loadPlants().then((ok) => { if (!ok) return; bush = grove(shared, COMMON, w.plants!); root.add(bush.root); wood.visible = false; });
  const lamps: Lamp[] = w.lights.map((l) => ({ x: l.at[0], y: l.at[1], z: l.at[2], radius: l.radius, r: 0, g: 0, b: 0 })), level = w.leaves.map(() => 0.6);
  return {
    root, plan: w, lamps, low: [...root.children.slice(0, 3), root.children[root.children.length - 1]],
    update(x) {
      if (x.eye) bush?.update(x.eye);
      const pal = AMBIENCES[x.ambience].colors.map((h) => hexToLinear(h)), held = x.voices.filter((v) => v.env > 0.01).slice(-4);
      w.leaves.forEach((l, i) => {
        // Each key lights the flower in its own order: across, from the heart outwards, every other leaf, or all at once.
        let hit = 0;
        for (const v of held) {
          const way = Math.floor(hash(v.code.charCodeAt(v.code.length - 1), 5) * 4), t = v.travel, at = way === 0 ? l.row * 0.5 : way === 1 ? Math.abs(l.row) * 0.6 : way === 2 ? (i % 2) * 0.5 : 0, p = t - at;
          hit = Math.max(hit, v.env * (p < 0 ? 0 : Math.exp(-(p - Math.floor(p)) * 2.6)));
        }
        const want = x.level * (0.62 + 0.25 * x.energy + 1.5 * hit); level[i] += (want - level[i]) * Math.min(1, x.dt * (want > level[i] ? 22 : 7));
        const a = x.own ? l.colour : pal[i % pal.length], b = x.own ? l.tip : pal[(i + 1) % pal.length];
        u.uLeaf.value[i].set(a[0], a[1], a[2], level[i]); u.uTip.value[i].set(b[0], b[1], b[2]);
      });
      u.uWave.value.set(x.beat, Math.min(1, x.energy * 1.4), 0.35, 0);
      w.lights.forEach((l, i) => { const k = u.uLeaf.value[l.leaf] as THREE.Vector4, p = l.power * k.w; lamps[i].r = k.x * p; lamps[i].g = k.y * p; lamps[i].b = k.z * p; });
    },
  };
}
