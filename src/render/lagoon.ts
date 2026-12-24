/**
 * A pink salt lagoon under a real sun: water, dunes and the sea behind them, a floor of frosted glass,
 * and a cloud made of thick white tubes with bands of colour inside. The sun goes down while you play.
 */
import * as THREE from 'three';
import { hash, hexToLinear, smooth } from '../core/math';
import { AMBIENCES } from '../core/palettes';
import type { RGB } from '../core/types';
import { CAUSTIC_GLSL, LIGHTS_GLSL, SKY_GLSL } from './glsl';
import type { Uniforms } from './lit';
import type { Lamp, VenueScene } from './springs';

/** Thick tube along a curve; `r` is its radius at each point. */
export interface Pipe { points: THREE.Vector3[]; r: number[] }
/** Shell inside a tube: rings that shrink from the rim towards a flat focus and lie deeper and deeper. */
export interface Shell { rim: THREE.Vector3[]; focus: [number, number, number, number]; deep: number; hole: number; row: number }
export interface Lagoon {
  pipes: Pipe[]; shells: Shell[]; water: number;
  /** The lamp wall as a shade: half width, top, depth. */
  screen: [number, number, number];
  /** Glass floors: x0, z0, x1, z1. */
  floors: [number, number, number, number][];
  land(x: number, z: number): number; sea(x: number, z: number): number;
  shrubs: [number, number, number, number][];
  lights: { shell: number; p: RGB; power: number; radius: number }[];
}
const TILE = 3.1;
/** Where the sun stands; the same direction as uSunDir in the engine. */
export const SUN = new THREE.Vector3(-0.42, 0.6, 0.68).normalize();

const COMMON = /* glsl */ `
${LIGHTS_GLSL}
${SKY_GLSL}
uniform sampler2D uReflection; uniform mat4 uReflectMatrix; uniform float uPlain, uClipY; uniform vec3 uSunCol;
float n3(vec3 p) { return texture(uNoise, p).r; }
vec3 mirrored(vec3 P, vec3 R, vec2 bend, float blur) {
  vec4 q = uReflectMatrix * vec4(P, 1.0); vec2 st = q.xy / q.w * 0.5 + 0.5 + bend, e = smoothstep(vec2(0.0), vec2(0.04), st) * smoothstep(vec2(0.0), vec2(0.04), 1.0 - st);
  return mix(skyAt(normalize(vec3(R.x, max(R.y, 0.004), R.z))), min(textureLod(uReflection, clamp(st, 0.0, 1.0), blur).rgb, vec3(4.0)), e.x * e.y * (1.0 - uPlain));
}
void rig(vec3 P, vec3 N, vec3 V, float gloss, out vec3 diff, out vec3 spec) {
  diff = vec3(0.0); spec = vec3(0.0); vec3 L, E; float slot;
  FOR_LIGHTS(P, if (spotAt(li, P, N, L, E, slot)) { float nl = max(dot(N, L), 0.0); diff += E * nl; spec += E * nl * pow(max(dot(N, normalize(L + V)), 0.0), gloss); })
  for (int i = 0; i < uPointCount; i++) { E = pointAt(i, P, L); float nl = max(dot(N, L), 0.0); diff += E * nl; spec += E * nl * pow(max(dot(N, normalize(L + V)), 0.0), gloss); }
}
`;
const PLAIN = 'varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }';

const WATER = /* glsl */ `
  ${COMMON}
  ${CAUSTIC_GLSL}
  varying vec3 vW; varying float vSea, vShore, vSun;
  void main() {
    vec3 V = cameraPosition - vW; float dist = length(V); V /= dist; float far = 1.0 / (1.0 + dist * 0.02), sea = smoothstep(0.0, 6.0, vSea);
    vec2 a = texture(uNoise, vec3(vW.xz * 0.05, uTime * 0.012)).rg - 0.5, b = texture(uNoise, vec3(vW.xz * 0.31 + 0.3, uTime * 0.05)).rg - 0.5, c = texture(uNoise, vec3(vW.xz * 1.3, uTime * 0.11)).rg - 0.5, w = a * 0.5 + b * 0.55 + c * 0.35 * far;
    vec3 N = normalize(vec3(w.x * mix(0.09, 0.34, sea), 1.0, w.y * mix(0.09, 0.34, sea))), R = reflect(-V, N); R.y = abs(R.y);
    float fr = 0.02 + mix(0.55, 0.9, sea) * pow(1.0 - max(dot(N, V), 0.0), mix(4.6, 5.0, sea)), broad = n3(vec3(vW.xz * 0.0045, 0.4)), mid = n3(vec3(vW.xz * 0.021, 0.7));
    vec3 diff, spec; rig(vW, vec3(0.0, 1.0, 0.0), V, 160.0, diff, spec);
    // Algae colour the brine: coral where it is shallow, cold rose further out.
    vec3 pink = mix(vec3(0.56, 0.2, 0.26), vec3(0.52, 0.28, 0.42), smoothstep(0.35, 0.65, broad + (mid - 0.5) * 0.4)); pink = mix(pink, vec3(0.74, 0.3, 0.26), smoothstep(13.0, 1.0, vShore) * 0.8);
    vec3 body = mix(pink * (0.86 + 0.3 * mid), mix(vec3(0.008, 0.085, 0.16), vec3(0.03, 0.25, 0.29), smoothstep(24.0, 2.0, vSea)), sea);
    vec3 day = uSkyLight * mix(0.8, 1.0, vSun) + uSunCol * uSunDir.y * vSun;
    // The lake is ankle deep: ripples draw a net of light on the salt under them.
    float net = (1.0 - sea) / (1.0 + dist * dist * 0.0008); if (net > 0.02) net *= caustic((vW.xz - V.xz / max(V.y, 0.25) * 0.25 + w * 0.5) * 0.45, uTime * 0.5); else net = 0.0;
    vec3 col = body * (day * 0.3183 + uSunCol * (net * 0.3 * vSun) + diff * (0.2 + 1.2 * net)) + mirrored(vW, R, w * vec2(0.02, 0.06) * far, 0.4) * fr + spec * 0.5 + uSunCol * pow(max(dot(normalize(R), uSunDir), 0.0), 500.0) * 2.0 * vSun;
    // Salt that the wind pushes into lines, and surf on the sea side.
    float vein = abs(n3(vec3(vW.xz * 0.035 + a * 0.25, 0.2)) - 0.5) + 0.35 * abs(n3(vec3(vW.xz * 0.16, 0.6)) - 0.5), salt = smoothstep(0.03, 0.008, vein) * smoothstep(0.44, 0.62, broad + 0.25 * smoothstep(34.0, 0.0, vShore)) * (1.0 - sea) * 0.55;
    float roll = sin(vSea * 0.5 + uTime * 0.6 + 7.0 * n3(vec3(vW.xz * 0.012, 0.1))), surf = sea * smoothstep(0.52, 0.66, n3(vec3(vW.xz * 0.15, uTime * 0.03)) + 0.32 * smoothstep(0.5, 1.0, roll) * exp(-vSea * 0.05) + 0.3 * exp(-vSea * 0.3)) * exp(-vSea * 0.05);
    col = mix(col, vec3(0.82, 0.74, 0.74) * (day * 0.3183 + diff * 0.3183), clamp(salt + surf, 0.0, 0.9));
    gl_FragColor = vec4(col, 1.0);
  }`;
const LAND = /* glsl */ `
  ${COMMON}
  varying vec3 vW, vN; varying float vBush;
  void main() {
    vec3 V = cameraPosition - vW; float dist = length(V); V /= dist; float a = n3(vW * 0.016), b = n3(vW * 0.075 + 0.3), c = n3(vW * 0.36), h = vW.y;
    vec3 N = normalize(normalize(vN) + (texture(uNoise, vW * 0.4).rgb - 0.5) * mix(0.35, 1.6, vBush)), sand = mix(vec3(0.62, 0.5, 0.36), vec3(0.78, 0.69, 0.55), b);
    sand = mix(vec3(0.72, 0.4, 0.34), sand, smoothstep(-0.7, 0.35, h));
    float grown = smoothstep(0.47, 0.55, a * 0.45 + b * 0.35 + c * 0.2 + 0.05 * smoothstep(120.0, 320.0, dist)) * smoothstep(0.5, 1.7, h);
    vec3 green = mix(vec3(0.075, 0.095, 0.035), vec3(0.19, 0.18, 0.08), c), col = mix(sand, green, max(grown, vBush));
    vec3 diff, spec; rig(vW, N, V, 8.0, diff, spec);
    col *= (uSkyLight * (0.75 + 0.25 * N.y) * mix(1.0, 0.75, vBush) + uSunCol * max(dot(N, uSunDir), 0.0) + diff) * 0.3183 * (0.75 + 0.5 * c);
    // Air between here and the hills.
    float air = 1.0 - exp(-dist * 0.0011); col = mix(col, skyAt(vec3(-V.x, 0.03, -V.z)) * 0.85, air); gl_FragColor = vec4(col, 1.0);
  }`;
const GLASS = /* glsl */ `
  ${COMMON}
  uniform vec4 uPulse[4]; varying vec3 vW;
  void main() {
    vec3 V = cameraPosition - vW; float dist = length(V); V /= dist; vec2 q = vW.xz / ${TILE.toFixed(2)}, id = floor(q), e = (0.5 - abs(fract(q) - 0.5)) * ${TILE.toFixed(2)};
    float aa = fwidth(vW.x) + fwidth(vW.z), edge = min(e.x, e.y), seam = 1.0 - smoothstep(0.045, 0.06 + aa, edge), frost = 0.8 + 0.4 * n3(vec3(vW.xz * 0.9, 0.3)), r = skyHash(id);
    vec2 w = (texture(uNoise, vec3(vW.xz * 0.5, 0.2)).rg - 0.5) * 0.02 + (vec2(r, skyHash(id + 7.0)) - 0.5) * 0.006; vec3 N = normalize(vec3(w.x, 1.0, w.y)), R = reflect(-V, N), diff, spec; rig(vW, N, V, 240.0, diff, spec);
    float fr = 0.05 + 0.75 * pow(1.0 - max(dot(N, V), 0.0), 3.2);
    vec3 day = uSkyLight + uSunCol * uSunDir.y, milk = mix(vec3(0.8, 0.7, 0.82), vec3(0.7, 0.76, 0.86), r) * frost;
    // Light travels inside every pane and leaves at its edges.
    vec3 lamp = vec3(0.0); for (int i = 0; i < 4; i++) { float d = length(id - vec2(0.0, 1.0)) * 0.12, x = uPulse[i].w - d; lamp += uPulse[i].rgb * (x < 0.0 ? 0.0 : exp(-fract(x) * 3.5)) * (0.45 + 0.55 * step(0.45, fract(r * 7.0 + float(i) * 0.37))); }
    vec3 col = milk * (day * 0.3183 * 0.34 + diff * 0.09) + mirrored(vW, R, w * 1.4, 1.2) * fr + spec * 0.35 + uSunCol * pow(max(dot(R, uSunDir), 0.0), 900.0) * 1.5 + lamp * (0.16 + 0.7 * exp(-edge * 4.0));
    float cover = clamp(0.2 + 0.1 * frost + fr * 0.8 + 0.22 * exp(-edge * 7.0), 0.0, 0.95);
    col = mix(col, vec3(0.5, 0.52, 0.55) * (day * 0.3183 + diff * 0.3183), seam); gl_FragColor = vec4(col, mix(cover, 1.0, seam));
  }`;
const SKIN = /* glsl */ `
  ${COMMON}
  uniform float uShellGain; varying vec3 vW, vN, vF; varying vec2 vP; varying float vSun;
  void main() {
    if (vW.y < uClipY) discard;
    vec3 V = cameraPosition - vW; float dist = length(V); V /= dist; vec2 id = floor(vP), f = 0.5 - abs(fract(vP) - 0.5); float h = skyHash(id), aa = fwidth(vP.x) + fwidth(vP.y), seam = 1.0 - smoothstep(0.006, 0.018 + aa, min(f.x, f.y * 1.4));
    // Panels are flat; together they make it round.
    vec3 N = normalize(mix(normalize(vN), normalize(vF), 0.55)); vec3 diff, spec; rig(vW, N, V, 40.0, diff, spec);
    float nl = max(dot(N, uSunDir), 0.0) * vSun, under = 0.5 + 0.5 * N.y; vec3 base = vec3(0.79, 0.765, 0.75) * (0.93 + 0.1 * h) * (1.0 - 0.24 * seam);
    vec3 pinkUp = vec3(0.62, 0.24, 0.3) * (uSkyLight + uSunCol * uSunDir.y) * (1.0 - under) * exp(-max(vW.y, 0.0) * 0.045) * 0.75;
    vec3 col = base * (uSkyLight * (0.35 + 0.65 * under) + pinkUp + uSunCol * nl + diff + uAmbient * 0.4) * 0.3183;
    float fr = 0.03 + 0.5 * pow(1.0 - max(dot(N, V), 0.0), 4.0); col += skyAt(normalize(reflect(-V, N) * vec3(1.0, 1.0, 1.0) + vec3(0.0, 0.02, 0.0))) * fr * 0.6 + spec * 0.12;
    gl_FragColor = vec4(col, 1.0);
  }`;
const SHELL = /* glsl */ `
  ${COMMON}
  uniform vec4 uShell[12]; uniform vec4 uTint[12]; uniform vec4 uRun; varying vec3 vW, vN; varying vec4 vS; varying float vSun;
  void main() {
    if (vW.y < uClipY) discard;
    vec3 V = cameraPosition - vW; float dist = length(V); V /= dist; int i = int(vS.z + 0.5); float r = vS.x, u = vS.y; vec3 N = normalize(vN); if (dot(N, V) < 0.0) N = -N;
    vec3 diff, spec; rig(vW, N, V, 30.0, diff, spec);
    float wob = r + 0.035 * sin(u * 25.0 + r * 9.0), b = wob * 8.0, id = floor(b), f = fract(b), k = fract(sin(id * 12.7 + float(i) * 3.1) * 437.5), aa = fwidth(b);
    vec3 band = k < 0.24 ? vec3(0.68, 0.23, 0.25) : k < 0.46 ? vec3(0.72, 0.44, 0.2) : k < 0.66 ? vec3(0.76, 0.5, 0.46) : k < 0.84 ? vec3(0.72, 0.27, 0.19) : vec3(0.8, 0.66, 0.56);
    // Ribs across the bands, and every band a step deeper than the last.
    float rib = 1.0 - smoothstep(0.02, 0.05 + fwidth(u * 60.0), 0.5 - abs(fract(u * 60.0) - 0.5)), shade = (0.45 + 0.55 * r) * (0.72 + 0.28 * f) * (1.0 - 0.14 * rib);
    vec3 col = band * shade * (uSkyLight * 0.75 + uSunCol * max(dot(N, uSunDir), 0.0) * vSun + diff + uAmbient * 0.3) * 0.3183 + spec * 0.05;
    // A line of light on the lip of every second band, and its glow on the steps beside it.
    float on = step(0.5, fract(id * 0.5)), lip = min(f, 1.0 - f), x = abs(vS.w) * 0.35 + u * 0.5 - uRun.x * 0.25, wave = 0.6 + 2.0 * uRun.y * exp(-fract(-x) * 4.0); vec3 c = mix(uShell[i].rgb, uTint[i].rgb, r);
    float edge = floor(b + 0.5), tube = step(0.5, fract(edge * 0.5)) * (1.0 - smoothstep(0.035, 0.045 + aa * 1.3, abs(b - edge))), spill = exp(-f * 3.5) * on + exp(-(1.0 - f) * 3.5) * (1.0 - on);
    col += (c * 5.0 + dot(c, vec3(0.33)) * 1.6) * uShell[i].a * wave * tube + band * (c + 0.12) * uShell[i].a * wave * spill * 0.7;
    gl_FragColor = vec4(col, 1.0);
  }`;

/** How much sun reaches a point past the tubes and the lamp wall, with a soft edge that widens with distance. */
function sunlit(w: Lagoon) {
  const S = SUN, balls = w.pipes.flatMap((p) => along(p, 0.9)), [hw, top, depth] = w.screen;
  return (x: number, y: number, z: number) => {
    let v = 1; const k = (depth - z) / S.z, sx = x + S.x * k, sy = y + S.y * k; if (k > 0.2) v = 1 - smooth(hw + 0.3, hw - 0.3, Math.abs(sx)) * smooth(top + 0.3, top - 0.3, sy);
    for (const { p, r } of balls) { const a = p.x - x, b = p.y - y, c = p.z - z, t = a * S.x + b * S.y + c * S.z; if (t < r * 0.6) continue; const d = Math.sqrt(Math.max(0, a * a + b * b + c * c - t * t)) - r; if (d > 0.1 + t * 0.03) continue; v = Math.min(v, smooth(-0.2 - t * 0.02, 0.1 + t * 0.03, d)); if (v <= 0) return 0; }
    return v;
  };
}
const attr = (g: THREE.BufferGeometry, name: string, x: number[], n: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(x, n));
/** Even samples along a pipe, with radius and direction. */
export function along(p: Pipe, step = 1.05) {
  const c = new THREE.CatmullRomCurve3(p.points, false, 'centripetal'), n = Math.max(8, Math.round(c.getLength() / step));
  return Array.from({ length: n + 1 }, (_, i) => { const t = c.getUtoTmapping(i / n, 0), k = t * (p.r.length - 1), j = Math.min(p.r.length - 2, Math.floor(k)); return { p: c.getPoint(t), t: c.getTangent(t), r: THREE.MathUtils.lerp(p.r[j], p.r[j + 1], smooth(0, 1, k - j)) }; });
}
function pipeMesh(pipes: readonly Pipe[]) {
  const pos: number[] = [], nor: number[] = [], flat: number[] = [], at: number[] = [], SIDES = 14, Z = new THREE.Vector3(0, 0, 1);
  pipes.forEach((q, k) => {
    const s = along(q), ring = s.map(({ p, t, r }) => { const u = Z.clone().cross(t).normalize(), w = t.clone().cross(u); return Array.from({ length: SIDES + 1 }, (_, h) => { const a = (h / SIDES) * 2 * Math.PI, n = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a)); return { p: p.clone().addScaledVector(n, r), n }; }); });
    for (let i = 0; i < s.length - 1; i++) for (let h = 0; h < SIDES; h++) {
      const A = ring[i][h], B = ring[i][h + 1], C = ring[i + 1][h + 1], D = ring[i + 1][h], f = A.n.clone().add(B.n).add(C.n).add(D.n).normalize(), P = [i + k * 97, h];
      for (const [v, x, y] of [[A, 0, 0], [B, 0, 1], [C, 1, 1], [A, 0, 0], [C, 1, 1], [D, 1, 0]] as [typeof A, number, number][]) { pos.push(v.p.x, v.p.y, v.p.z); nor.push(v.n.x, v.n.y, v.n.z); flat.push(f.x, f.y, f.z); at.push(P[0] + x * 0.9999, P[1] + y * 0.9999); }
    }
    for (const [e, i] of [[s[0], 0], [s[s.length - 1], s.length - 1]] as const) for (let h = 0; h < SIDES; h++) { const A = ring[i][h].p, B = ring[i][h + 1].p, n = e.t.clone().multiplyScalar(i ? 1 : -1); for (const v of [e.p, A, B]) { pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); flat.push(n.x, n.y, n.z); at.push(0.5, 0.5); } }
  });
  const g = new THREE.BufferGeometry(); attr(g, 'position', pos, 3); attr(g, 'normal', nor, 3); attr(g, 'aFlat', flat, 3); attr(g, 'aAt', at, 2); return g;
}
/** Point of a shell: `i` along the rim, `r` from the focus (0) to the rim (1). */
function shellAt(s: Shell, i: number, r: number) { const a = s.rim[i], [x0, y0, x1, y1] = s.focus, fx = Math.min(x1, Math.max(x0, a.x)), fy = Math.min(y1, Math.max(y0, a.y)), k = s.hole + (1 - s.hole) * r; return new THREE.Vector3(fx + (a.x - fx) * k, fy + (a.y - fy) * k, a.z - s.deep * (1 - r) ** 1.3); }
function shellMesh(shells: readonly Shell[]) {
  const pos: number[] = [], at: number[] = [], idx: number[] = [], R = 14;
  shells.forEach((s, k) => { const o = pos.length / 3, n = s.rim.length; for (let j = 0; j <= R; j++) for (let i = 0; i < n; i++) { const p = shellAt(s, i, j / R); pos.push(p.x, p.y, p.z); at.push(j / R, i / (n - 1), k, s.row); } for (let j = 0; j < R; j++) for (let i = 0; i < n - 1; i++) { const a = o + j * n + i; idx.push(a, a + 1, a + n + 1, a, a + n + 1, a + n); } });
  const g = new THREE.BufferGeometry(); attr(g, 'position', pos, 3); attr(g, 'aShell', at, 4); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export function lagoon(shared: Uniforms, w: Lagoon): VenueScene {
  const n = w.shells.length, vec = (k: number) => ({ value: Array.from({ length: k }, () => new THREE.Vector4()) }), u: Uniforms = { ...shared, uShell: vec(12), uTint: vec(12), uRun: { value: new THREE.Vector4() }, uPulse: vec(4) }, root = new THREE.Group(), light = sunlit(w);
  const add = (g: THREE.BufferGeometry, vertexShader: string, fragmentShader: string, order: number, o: Partial<THREE.ShaderMaterialParameters> = {}) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader, fragmentShader, ...o })); m.frustumCulled = false; m.renderOrder = order; root.add(m); return m; };
  // Water: fine near the stage and the shore, coarse out to the horizon.
  { const sun: number[] = [], pos: number[] = [], sea: number[] = [], shore: number[] = [], idx: number[] = [], near = [-120, -200, 180, 120], dark = [-30, -45, 50, 5], quad = (x: number, z: number, c: number) => { const o = pos.length / 3; for (const [a, b] of [[0, 0], [0, c], [c, c], [c, 0]]) { const X = x + a, Z = z + b; pos.push(X, w.water, Z); sun.push(X >= dark[0] && X <= dark[2] && Z >= dark[1] && Z <= dark[3] ? light(X, w.water, Z) : 1); sea.push(Math.max(0, w.sea(X, Z))); shore.push(Math.max(0, (w.water - w.land(X, Z)) * 9)); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
    for (const [c, x0, z0, x1, z1] of [[1, ...dark], [5, ...near], [60, -1200, -1400, 1200, 400]]) for (let z = z0; z < z1; z += c) for (let x = x0; x < x1; x += c) if (c === 5 ? !(x >= dark[0] && x < dark[2] && z >= dark[1] && z < dark[3]) : c < 9 || !(x >= near[0] && x < near[2] && z >= near[1] && z < near[3])) quad(x, z, c);
    const g = new THREE.BufferGeometry(); attr(g, 'position', pos, 3); attr(g, 'aSea', sea, 1); attr(g, 'aShore', shore, 1); attr(g, 'aSun', sun, 1); g.setIndex(idx);
    add(g, 'attribute float aSea, aShore, aSun; varying vec3 vW; varying float vSea, vShore, vSun; void main() { vSun = aSun; vW = position; vSea = aSea; vShore = aShore; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', WATER, 8); }
  // Land.
  const LANDV = 'varying vec3 vW, vN; varying float vBush; void main() { vec4 p = vec4(position, 1.0); vN = normal; vBush = 0.0;\n#ifdef USE_INSTANCING\n p = instanceMatrix * p; vN = mat3(instanceMatrix) * normal; vBush = 1.0;\n#endif\n vW = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }';
  { const pos: number[] = [], idx: number[] = [], grid = (x0: number, z0: number, x1: number, z1: number, c: number, skip?: number[]) => { const nx = Math.round((x1 - x0) / c) + 1, nz = Math.round((z1 - z0) / c) + 1, o = pos.length / 3; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * c, z = z0 + j * c; pos.push(x, w.land(x, z), z); }
      for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const x = x0 + i * c, z = z0 + j * c, a = o + j * nx + i; if (skip && x >= skip[0] && x < skip[2] && z >= skip[1] && z < skip[3]) continue; if (Math.max(...[a, a + 1, a + nx, a + nx + 1].map((k) => pos[k * 3 + 1])) > w.water - 0.4) idx.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1); } };
    const f = [40, -260, 176, 124]; grid(f[0], f[1], f[2], f[3], 2); grid(-116, -40, -40, 100, 3); grid(-1160, -1220, 1216, 364, 24, [40, -260, 160, 100]);
    const g = new THREE.BufferGeometry(); attr(g, 'position', pos, 3); g.setIndex(idx); g.computeVertexNormals(); add(g, LANDV, LAND, 7);
    const s = new THREE.IcosahedronGeometry(1, 1), p = s.getAttribute('position'); for (let i = 0; i < p.count; i++) { const k = 0.8 + 0.4 * hash(Math.round(p.getX(i) * 50), Math.round(p.getY(i) * 50 + p.getZ(i) * 90)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
    const bush = new THREE.InstancedMesh(s, (root.children[1] as THREE.Mesh).material as THREE.ShaderMaterial, w.shrubs.length), m = new THREE.Matrix4(); w.shrubs.forEach(([x, y, z, r], i) => bush.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i), new THREE.Vector3(r * 1.3, r * 0.7, r)))); bush.frustumCulled = false; bush.renderOrder = 6; root.add(bush); }
  { const g = new THREE.BufferGeometry(), pos: number[] = []; for (const [a, b, c, d] of w.floors) pos.push(a, 0, b, a, 0, d, c, 0, d, a, 0, b, c, 0, d, c, 0, b); attr(g, 'position', pos, 3); add(g, PLAIN, GLASS, 9, { transparent: true, depthWrite: false }); }
  const low = [...root.children], skin = pipeMesh(w.pipes), shells = shellMesh(w.shells);
  for (const g of [skin, shells]) { const p = g.getAttribute('position'), n = g.getAttribute('normal'), s: number[] = []; for (let i = 0; i < p.count; i++) s.push(n.getX(i) * SUN.x + n.getY(i) * SUN.y + n.getZ(i) * SUN.z < -0.05 && g === skin ? 0 : light(p.getX(i), p.getY(i), p.getZ(i))); attr(g, 'aSun', s, 1); }
  add(skin, 'attribute vec3 aFlat; attribute vec2 aAt; attribute float aSun; varying float vSun; varying vec3 vW, vN, vF; varying vec2 vP; void main() { vSun = aSun; vW = position; vN = normal; vF = aFlat; vP = aAt; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', SKIN, 3);
  add(shells, 'attribute vec4 aShell; attribute float aSun; varying float vSun; varying vec3 vW, vN; varying vec4 vS; void main() { vSun = aSun; vW = position; vN = normal; vS = aShell; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', SHELL, 4, { side: THREE.DoubleSide });
  const lamps: Lamp[] = w.lights.map((l) => ({ x: l.p[0], y: l.p[1], z: l.p[2], radius: l.radius, r: 0, g: 0, b: 0 })), level = w.shells.map(() => 0.5), A: RGB = [1, 0.34, 0.1], B: RGB = [1, 0.2, 0.26];
  return {
    root, lamps, low,
    model() {
      const out: ReturnType<NonNullable<VenueScene['model']>> = [], quads = (g: THREE.BufferGeometry, c: (i: number) => RGB, kind: 'plain' | 'cloth') => { const p = g.getAttribute('position'), ix = g.index, N = ix ? ix.count : p.count; for (let i = 0; i < N; i += 3) { const id = [0, 1, 2].map((k) => (ix ? ix.getX(i + k) : i + k)); out.push({ t: id.flatMap((k) => [p.getX(k), p.getY(k), p.getZ(k)]), c: c(id[0]), kind }); } };
      quads(skin, () => [0.86, 0.83, 0.82], 'plain'); const s = shells.getAttribute('aShell'), C: RGB[] = [[0.8, 0.25, 0.28], [0.9, 0.5, 0.2], [0.85, 0.5, 0.46]]; quads(shells, (i) => C[Math.floor(s.getX(i) * 6) % 3], 'plain');
      for (const [a, b, c, d] of w.floors) out.push({ t: [a, 0, b, a, 0, d, c, 0, d], c: [0.66, 0.6, 0.72], kind: 'plain' }, { t: [a, 0, b, c, 0, d, c, 0, b], c: [0.66, 0.6, 0.72], kind: 'plain' });
      return out;
    },
    update(x) {
      const pal = AMBIENCES[x.ambience].colors.map((h) => hexToLinear(h)), held = x.voices.filter((v) => v.env > 0.01).slice(-4);
      for (let i = 0; i < n; i++) {
        let hit = 0; for (const v of held) { const way = Math.floor(hash(v.code.charCodeAt(v.code.length - 1), 5) * 3), q = v.travel - (way === 0 ? (w.shells[i].row + 1) * 0.25 : way === 1 ? Math.abs(w.shells[i].row) * 0.5 : 0); hit = Math.max(hit, v.env * (q < 0 ? 0 : Math.exp(-(q - Math.floor(q)) * 2.6))); }
        const want = x.level * (0.55 + 0.3 * x.energy + 1.4 * hit); level[i] += (want - level[i]) * Math.min(1, x.dt * (want > level[i] ? 22 : 7));
        const a = x.own ? A : pal[i % pal.length], b = x.own ? B : pal[(i + 1) % pal.length]; u.uShell.value[i].set(a[0], a[1], a[2], level[i]); u.uTint.value[i].set(b[0], b[1], b[2], 0);
      }
      for (let i = 0; i < 4; i++) { const v = held[i], c = pal[i % pal.length], k = v ? v.env * x.level * 1.6 : 0; u.uPulse.value[i].set(c[0] * k, c[1] * k, c[2] * k, v ? v.travel : 0); }
      u.uRun.value.set(x.beat, Math.min(1, x.energy * 1.4), 0, 0);
      w.lights.forEach((l, i) => { const k = u.uShell.value[l.shell] as THREE.Vector4, p = l.power * k.w; lamps[i].r = k.x * p; lamps[i].g = (k.y + 0.06) * p; lamps[i].b = (k.z + 0.04) * p; });
    },
  };
}
