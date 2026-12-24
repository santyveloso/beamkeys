/**
 * A sandstone bowl at night and a sculpture of mirror and amber glass that hangs in it.
 * The stripes of the rock are not painted on: every surface cuts through tilted beds of sand, as in the real place.
 */
import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { hash, hexToLinear, smooth } from '../core/math';
import { AMBIENCES } from '../core/palettes';
import type { RGB } from '../core/types';
import { LIGHTS_GLSL, SKY_GLSL } from './glsl';
import type { Uniforms } from './lit';
import { steam, type Lamp, type VenueScene } from './springs';

export interface Crystal { points: RGB[]; kind: 'mirror' | 'amber'; /** Place from left to right, -1..1. */ row: number }
export interface Shelf { /** Edge towards the audience, from one end to the other. */ line: [number, number][]; y: number; side: number }
export interface Canyon {
  /** Point on the rock wall: `u` once around the bowl, `h` from foot to rim. */
  wall(u: number, h: number): { p: RGB; open: number };
  around: number; up: number;
  /** Fixed warm lights that lie against the rock: place, colour, reach. */
  washes: { p: RGB; c: RGB; r: number }[];
  boulders: { p: RGB; s: RGB; dark: number }[];
  crystals: Crystal[];
  /** Half disc of light under the desk: centre and radius. */
  bowl: { p: RGB; r: number };
  dust: [number, number, number, number][];
  lights: { crystal: number; p: RGB; power: number; radius: number }[];
}

const ROCK = /* glsl */ `
${LIGHTS_GLSL}
${SKY_GLSL}
uniform float uLevel; uniform vec3 uGlowTone;
float n3(vec3 p) { return texture(uNoise, p).r; }
/** Depth in the old dune. Beds lean one way, then the next set of beds cuts them off and leans another. */
float bed(vec3 p) {
  float warp = (n3(p * 0.012) - 0.5) * 10.0 + (n3(p * 0.04 + 0.4) - 0.5) * 2.2, set = floor((p.y + warp * 0.55 + 3.0) / 7.5), a = 0.7 + set * 2.1;
  return p.y * 0.95 + dot(p.xz, vec2(cos(a), sin(a))) * 0.3 + warp + set * 3.7;
}
/** Colour of the bed at depth s; w = relief of the thin layers. */
vec4 sand(float s, float fine) {
  float a = n3(vec3(s * 0.045, 0.21, 0.63)), b = n3(vec3(s * 0.17, 0.57, 0.12)), c = mix(0.5, n3(vec3(s * 0.62, 0.83, 0.37)), fine), line = smoothstep(0.6, 0.7, mix(0.5, texture(uNoise, vec3(s * 0.33, 0.35, 0.71)).g, fine));
  vec3 k = mix(vec3(0.17, 0.058, 0.036), vec3(0.39, 0.155, 0.078), smoothstep(0.32, 0.6, a * 0.5 + b * 0.5));
  k = mix(k, vec3(0.47, 0.25, 0.14), smoothstep(0.55, 0.75, b)); k = mix(k, vec3(0.16, 0.045, 0.04), smoothstep(0.44, 0.3, c) * 0.6); k = mix(k, vec3(0.56, 0.39, 0.26), line * 0.4 + smoothstep(0.6, 0.78, c) * 0.35);
  return vec4(k, c * 0.7 + line * 0.3 + b * 0.5);
}`;

function rockMaterial(shared: Uniforms) {
  return new THREE.ShaderMaterial({
    uniforms: shared, side: THREE.DoubleSide,
    vertexShader: 'attribute vec3 aGlow; attribute vec2 aTone; varying vec3 vW, vN, vG; varying vec2 vT; void main() { vW = position; vN = normal; vG = aGlow; vT = aTone; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      ${ROCK}
      uniform float uClipY; uniform vec4 uNeedle; uniform sampler2D uGroove; varying vec3 vW, vN, vG; varying vec2 vT;
      void main() {
        if (vW.y < uClipY) discard;
        vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
        float s = bed(vW), px = fwidth(s), fine = 1.0 - smoothstep(0.12, 0.5, px); vec4 k = sand(s, fine);
        float grit = n3(vW * 0.9) * 0.6 + n3(vW.zxy * 2.9) * 0.4;
        // Thin layers stand out or wear back: relief from the colour bands themselves.
        vec3 N = normalize(vN), dx = dFdx(vW), dy = dFdy(vW), r1 = cross(dy, N), r2 = cross(N, dx); float H = k.w * 0.22 + grit * 0.3, det = dot(dx, r1);
        vec3 g = sign(det) * (dFdx(H) * r1 + dFdy(H) * r2); N = normalize(abs(det) * N - clamp(g, -1.2 * abs(det), 1.2 * abs(det)) * (0.25 + 0.75 * fine)); if (dot(N, V) < 0.0) N = normalize(N - 1.02 * dot(N, V) * V);
        vec3 base = mix(k.rgb * (0.35 + 1.2 * grit) * (0.55 + 0.9 * n3(vW * 0.05 + 0.3)), vec3(0.055, 0.032, 0.024) * (0.6 + 0.8 * grit), vT.x);
        vec3 L, E, d = vec3(0.0); float slot;
        FOR_LIGHTS(vW, if (spotAt(li, vW, N, L, E, slot)) d += E * max(dot(N, L), 0.0);)
        for (int i = 0; i < uPointCount; i++) { E = pointAt(i, vW, L); d += E * max(dot(N, L), 0.0); }
        d += vG * 0.5 * max(0.0, 1.0 + 2.6 * (dot(N, normalize(vN)) - 1.0)) * uGlowTone * (0.55 + 0.45 * uLevel);
        d += ambientAt(vW) * (0.6 + 0.4 * N.y) * vT.y + vec3(0.15, 0.15, 0.17) * max(dot(N, vec3(0.36, 0.8, 0.48)), 0.0) * vT.y;
        vec3 c = base * d * 0.3183;
        // The beds as grooves: what passed under the needle stays bright for a while.
        if (uNeedle.y > 0.0) {
          float a = atan(vW.x, vW.z + 8.5) * 0.159155, ago = fract(a - uNeedle.x); vec4 e = texture(uGroove, vec2(a, 0.5));
          float q = floor(s * 3.1), t = s * 3.1 + e.a * (0.24 * sin(a * (900.0 + 260.0 * sin(q * 1.9)) + q * 1.7) + 0.12 * sin(a * 2900.0 + q * 2.3)), w = fwidth(t), far = smoothstep(0.35, 1.1, w), ln = mix(exp(-pow((fract(t) - 0.5) / (0.055 + 0.45 * w), 2.0)), 0.14, far), some = smoothstep(0.3, 0.62, n3(vec3(floor(t) * 0.37, 0.4, a * 1.5)));
          c += (0.3 + base * 2.6) * (e.rgb * ln * (0.12 + 1.7 * some) * exp(-ago * 3.6) * smoothstep(1.0, 0.93, ago) + vec3(1.0, 0.72, 0.45) * ln * (exp(-ago * 150.0) * 1.2 + 0.05 * exp(-ago * 12.0))) * uNeedle.y * smoothstep(-0.5, 1.5, vW.y) * smoothstep(27.0, 17.0, vW.y);
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

/** Mirror and glass. A facet looks along its reflected ray at the same rock, crowd and stars that stand around it. */
const FACET_FRAG = /* glsl */ `
  ${ROCK}
  uniform float uClipY; uniform vec4 uCrystal[16]; varying vec3 vW, vN, vE; varying vec2 vA;
  vec3 around(vec3 P, vec3 R) {
    // The bowl, near enough: an oval that the walls follow.
    vec2 c = vec2(0.0, 43.0), q = vec2(30.0, 81.0), o = (P.xz - c) / q, d = R.xz / q; float a = dot(d, d) + 1e-5, b = dot(o, d), t = (-b + sqrt(max(b * b - a * (dot(o, o) - 1.0), 0.0))) / a;
    vec3 h = P + R * t; float rim = 24.0 + 9.0 * smoothstep(-20.0, 34.0, h.x) + 6.0 * n3(vec3(h.xz * 0.012, 0.3));
    if (R.y < -0.01 && -P.y / R.y < t) {
      h = P + R * (-P.y / R.y); float heads = n3(vec3(h.xz * 0.4, 0.2)); vec3 L, E, sum = ambientAt(h) + vec3(0.02);
      for (int i = 0; i < uPointCount; i++) sum += pointAt(i, h + vec3(0.0, 1.5, 0.0), L) * 0.5;
      return vec3(0.2, 0.13, 0.09) * smoothstep(0.35, 0.65, heads) * sum * 0.5;
    }
    if (h.y > rim) return skyAt(normalize(R)) * 2.0 + mix(vec3(0.075, 0.085, 0.115), vec3(0.02, 0.026, 0.045), clamp(R.y, 0.0, 1.0));
    vec3 L, E, sum = ambientAt(h) + vec3(0.03, 0.035, 0.05); float slot;
    float shelf = exp(-abs(fract(h.y / 4.7 + 0.1) - 0.5) * 3.0) * smoothstep(20.0, 6.0, h.y); sum += uGlowTone * vec3(3.4, 1.6, 0.55) * (0.3 + shelf) * (0.55 + 0.45 * uLevel) * exp(-h.y * 0.05);
    FOR_LIGHTS(h, if (spotAt(li, h, vec3(0.0), L, E, slot)) sum += E * 0.5;)
    return sand(bed(h), 1.0).rgb * sum * 0.75;
  }
  void main() {
    if (vW.y < uClipY) discard;
    vec3 N = normalize(vN), V = normalize(cameraPosition - vW); bool back = dot(N, V) < 0.0; if (back) N = -N;
    // Sheets of polished steel are never quite flat.
    vec3 w = texture(uNoise, vW * 0.1).rgb - 0.5, M = normalize(N + w * 0.055), R = reflect(-V, M); float fr = pow(1.0 - max(dot(N, V), 0.0), 4.0), edge = min(vE.x, min(vE.y, vE.z));
    vec3 L, E, spec = vec3(0.0), wash = vec3(0.0); float slot;
    FOR_LIGHTS(vW, if (spotAt(li, vW, N, L, E, slot)) { spec += E * pow(max(dot(N, normalize(L + V)), 0.0), 180.0); wash += E * max(dot(N, L), 0.0); })
    for (int i = 0; i < uPointCount; i++) { E = pointAt(i, vW, L); spec += E * pow(max(dot(N, normalize(L + V)), 0.0), 90.0); wash += E * max(dot(N, L), 0.0); }
    vec4 k = uCrystal[int(vA.x + 0.5)];
    #ifdef AMBER
      float near = exp(-edge * 2.6), cloud = 0.7 + 0.6 * n3(vW * 0.23);
      vec3 glass = k.rgb * k.a * (0.05 * cloud + 0.3 * near) * vec3(0.75, 0.45, 0.4) + k.rgb * wash * 0.05;
      gl_FragColor = vec4(glass + around(vW, R) * mix(vec3(0.42, 0.13, 0.05), vec3(1.0), fr) * (back ? 0.06 : 0.42 + 0.5 * fr) + spec * 0.2, back ? 0.6 : 0.74 + 0.2 * fr);
    #else
      float seam = smoothstep(0.02, 0.05, edge);
      gl_FragColor = vec4(around(vW, R) * vec3(0.93, 0.92, 0.9) * mix(0.3, 1.0, seam) + spec * 0.25 + wash * 0.012 + vec3(0.004, 0.0045, 0.006), 1.0);
    #endif
  }`;
const FACET_VERT = 'attribute vec3 aEdge; attribute vec2 aAt; varying vec3 vW, vN, vE; varying vec2 vA; void main() { vW = position; vN = normal; vE = aEdge; vA = aAt; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }';
const TUBE_FRAG = 'uniform vec4 uCrystal[16]; uniform vec4 uRun; uniform float uClipY; varying vec3 vW; varying vec2 vA; void main() { if (vW.y < uClipY) discard; vec4 k = uCrystal[int(vA.x + 0.5)]; float x = vA.y - uRun.x * 0.5, run = uRun.y * exp(-(1.0 - fract(x)) * 4.0); gl_FragColor = vec4((k.rgb * 4.2 + dot(k.rgb, vec3(0.33)) * 0.8) * k.a * (0.75 + 2.2 * run), 1.0); }';
const TUBE_VERT = 'attribute vec2 aAt; varying vec3 vW; varying vec2 vA; void main() { vW = position; vA = aAt; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }';

/** The solid that a set of points spans, and its edges. */
export function solid(c: Crystal) {
  const g = new ConvexGeometry(c.points.map((p) => new THREE.Vector3(...p))), e = new THREE.EdgesGeometry(g, 6).getAttribute('position'), edges: [THREE.Vector3, THREE.Vector3][] = [];
  for (let i = 0; i < e.count; i += 2) edges.push([new THREE.Vector3().fromBufferAttribute(e, i), new THREE.Vector3().fromBufferAttribute(e, i + 1)]);
  return { g, edges };
}
/** Light tubes of an amber block: some of its edges, and a few that cross inside. */
export function tubes(c: Crystal, k: number): [THREE.Vector3, THREE.Vector3][] {
  const { edges } = solid(c), mid = c.points.reduce((s, p) => s.add(new THREE.Vector3(...p)), new THREE.Vector3()).divideScalar(c.points.length), out = edges.filter((_, i) => c.points.length < 6 || hash(i, k + 3) < 0.42).map(([p, q], i): [THREE.Vector3, THREE.Vector3] => (c.points.length < 6 ? [p, q] : [p.clone().lerp(q, 0.05 + 0.3 * hash(i, 31)), q.clone().lerp(p, 0.05 + 0.3 * hash(i, 32))]));
  if (c.points.length < 6) return out;
  for (let i = 0; i < 7; i++) { const a = edges[Math.floor(hash(i, k + 11) * edges.length)], b = edges[Math.floor(hash(i, k + 17) * edges.length)], p = a[0].clone().lerp(a[1], hash(i, 21)).lerp(mid, 0.3), q = b[0].clone().lerp(b[1], hash(i, 22)).lerp(mid, 0.45); if (p.distanceTo(q) > 1) out.push([p, p.clone().lerp(q, Math.min(1, 2.2 / p.distanceTo(q)))]); }
  return out;
}

function facets(shared: Uniforms, list: readonly Crystal[], bowl: Canyon['bowl']) {
  const make = (kind: Crystal['kind']) => {
    const pos: number[] = [], nor: number[] = [], edge: number[] = [], at: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3();
    const tri = (k: number, sharp: (p: THREE.Vector3, q: THREE.Vector3) => boolean) => {
      n.crossVectors(b.clone().sub(a), d.clone().sub(a)); const area = n.length(); if (area < 1e-5) return; n.normalize(); const v = [a, b, d];
      // Distance to each real edge; seams inside a flat face do not count.
      const far = v.map((_, i) => (sharp(v[(i + 1) % 3], v[(i + 2) % 3]) ? area / v[(i + 1) % 3].distanceTo(v[(i + 2) % 3]) : 99));
      v.forEach((p, i) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); edge.push(...[0, 1, 2].map((j) => (far[j] === 99 ? 99 : i === j ? far[j] : 0))); at.push(k, 0); });
    };
    list.forEach((c, k) => {
      if (c.kind !== kind) return; const { g, edges } = solid(c), p = g.getAttribute('position'), on = (q: THREE.Vector3, r: THREE.Vector3) => edges.some(([x, y]) => (x.distanceTo(q) < 1e-3 && y.distanceTo(r) < 1e-3) || (x.distanceTo(r) < 1e-3 && y.distanceTo(q) < 1e-3));
      for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); d.fromBufferAttribute(p, i + 2); tri(k, on); }
    });
    if (kind === 'amber') for (let i = 0; i < 18; i++) { const q = (t: number) => new THREE.Vector3(bowl.p[0] - Math.cos(t) * bowl.r * 1.25, bowl.p[1] - Math.sin(t) * bowl.r * 0.75, bowl.p[2] + 0.35 * Math.sin(t)); a.set(...bowl.p); b.copy(q((i / 18) * Math.PI)); d.copy(q(((i + 1) / 18) * Math.PI)); tri(list.length, (x, y) => x.distanceTo(a) > 0.1 && y.distanceTo(a) > 0.1); }
    const g = new THREE.BufferGeometry(), f = (name: string, x: number[], c: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(x, c)); f('position', pos, 3); f('normal', nor, 3); f('aEdge', edge, 3); f('aAt', at, 2);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ defines: kind === 'amber' ? { AMBER: '' } : {}, uniforms: shared, vertexShader: FACET_VERT, fragmentShader: FACET_FRAG, side: THREE.DoubleSide, transparent: kind === 'amber', depthWrite: kind !== 'amber' })); m.frustumCulled = false; m.renderOrder = kind === 'amber' ? 11 : 4; return m;
  };
  const pos: number[] = [], at: number[] = [], idx: number[] = [];
  const tube = (p: THREE.Vector3, q: THREE.Vector3, r: number, k: number, x: number) => { const t = q.clone().sub(p).normalize(), u = new THREE.Vector3(0.3, 1, 0.2).cross(t).normalize(), w = t.clone().cross(u), o = pos.length / 3; for (const e of [p, q]) for (let h = 0; h < 6; h++) { const a = (h / 6) * 2 * Math.PI, v = e.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r); pos.push(v.x, v.y, v.z); at.push(k, x + (e === q ? 0.2 : 0)); } for (let h = 0; h < 6; h++) { const j = (h + 1) % 6; idx.push(o + h, o + j, o + 6 + j, o + h, o + 6 + j, o + 6 + h); } };
  list.forEach((c, k) => { if (c.kind === 'amber') tubes(c, k).forEach(([p, q], i) => tube(p, q, 0.055, k, hash(i, k))); });
  const rim = (t: number) => new THREE.Vector3(bowl.p[0] - Math.cos(t) * bowl.r * 1.25, bowl.p[1] - Math.sin(t) * bowl.r * 0.75, bowl.p[2] + 0.35 * Math.sin(t)); for (let i = 0; i < 18; i++) tube(rim((i / 18) * Math.PI), rim(((i + 1) / 18) * Math.PI), 0.035, list.length, 0.5);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: shared, vertexShader: TUBE_VERT, fragmentShader: TUBE_FRAG })); m.frustumCulled = false; m.renderOrder = 4;
  return [make('mirror'), make('amber'), m];
}

/** Light of the fixed lamps on a point of rock. */
function baked(w: Canyon, p: THREE.Vector3, n: THREE.Vector3): RGB {
  const out: RGB = [0, 0, 0]; for (const l of w.washes) { const x = l.p[0] - p.x, y = l.p[1] - p.y, z = l.p[2] - p.z, d2 = x * x + y * y + z * z; if (d2 > l.r * l.r) continue; const d = Math.sqrt(d2), f = Math.max(0, (x * n.x + y * n.y + z * n.z) / (d + 1e-3) * 0.85 + 0.15) * (1 - d / l.r) ** 2 / (d2 + 1.2); for (let i = 0; i < 3; i++) out[i] += l.c[i] * f; } return out;
}
/** A worn block of stone with a flat top. */
export function boulder(b: Canyon['boulders'][number], k: number) {
  const s = new THREE.IcosahedronGeometry(1, b.s[0] > 1.6 ? 5 : 3), p = s.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 0.82 + 0.2 * Math.sin(x * 3.1 + k * 2) * Math.sin(z * 2.7 + k) + 0.09 * Math.sin(y * 9 + x * 2 + k); p.setXYZ(i, b.p[0] + x * b.s[0] * f, b.p[1] + Math.min(0.92, y * f) * b.s[1], b.p[2] + z * b.s[2] * f); }
  s.computeVertexNormals(); return s;
}
function rock(g: THREE.BufferGeometry, w: Canyon, tone: (i: number) => [number, number], shade: (i: number) => number = () => 1) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), glow: number[] = [], t: number[] = [], P = new THREE.Vector3(), N = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { P.fromBufferAttribute(p, i); N.fromBufferAttribute(n, i); const s = shade(i); glow.push(...baked(w, P, N).map((v) => v * s)); t.push(...tone(i)); }
  g.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 3)); g.setAttribute('aTone', new THREE.Float32BufferAttribute(t, 2)); g.deleteAttribute('uv'); return g;
}

export function canyon(shared: Uniforms, w: Canyon): VenueScene {
  shared.uNeedle ??= { value: new THREE.Vector4() }; shared.uGroove ??= { value: null };
  const n = w.crystals.length + 1, u: Uniforms = { ...shared, uCrystal: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) }, uRun: { value: new THREE.Vector4() }, uLevel: { value: 1 }, uGlowTone: { value: new THREE.Vector3(1, 1, 1) } }, stone = rockMaterial(u), root = new THREE.Group();
  const add = (g: THREE.BufferGeometry, order: number) => { const m = new THREE.Mesh(g, stone); m.frustumCulled = false; m.renderOrder = order; root.add(m); };
  // The wall, once around.
  const pos: number[] = [], open: number[] = [], idx: number[] = [], A = w.around, B = w.up;
  for (let j = 0; j <= B; j++) for (let i = 0; i < A; i++) { const q = w.wall(i / A, j / B); pos.push(...q.p); open.push(q.open); }
  for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = j * A + i, b = j * A + ((i + 1) % A); idx.push(a, b, b + A, a, b + A, a + A); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // Normals look into the bowl.
  { const p = g.getAttribute('position'), nn = g.getAttribute('normal'); let s = 0; for (let i = 0; i < p.count; i += 7) s += -nn.getX(i) * p.getX(i) + nn.getZ(i) * (43 - p.getZ(i)); if (s < 0) for (let i = 0; i < nn.count; i++) nn.setXYZ(i, -nn.getX(i), -nn.getY(i), -nn.getZ(i)); }
  add(rock(g, w, (i) => [0, open[i]]), 6);
  const floor = new THREE.PlaneGeometry(100, 180, 125, 225).rotateX(-Math.PI / 2).translate(0, 0, 43), fp = floor.getAttribute('position');
  // Boulders darken the ground they lie on.
  const lie = (i: number) => w.boulders.reduce((s, b) => { const d = Math.hypot((fp.getX(i) - b.p[0]) / (b.s[0] + 0.25), (fp.getZ(i) - b.p[2]) / (b.s[2] + 0.25)); return d < 1.5 ? s * (0.22 + 0.78 * smooth(0.8, 1.45, d)) : s; }, 1);
  add(rock(floor, w, (i) => [0, lie(i)], lie), 7);
  for (const [k, b] of w.boulders.entries()) { const s = boulder(b, k), y = s.getAttribute('position'); add(rock(s, w, () => [b.dark, 0.8], (i) => smooth(-0.15, 0.6, y.getY(i)) * 0.8 + 0.2), 6); }
  root.add(...facets(u, w.crystals, w.bowl), steam(shared, w.dust));
  const lamps: Lamp[] = w.lights.map((l) => ({ x: l.p[0], y: l.p[1], z: l.p[2], radius: l.radius, r: 0, g: 0, b: 0 })), level = Array.from({ length: n }, () => 0.6), GOLD: RGB = [1, 0.27, 0.035];
  return {
    root, lamps, low: [],
    model() {
      const out: ReturnType<NonNullable<VenueScene['model']>> = [], BANDS: RGB[] = [[0.3, 0.09, 0.045], [0.42, 0.14, 0.06], [0.5, 0.2, 0.09], [0.36, 0.11, 0.05], [0.62, 0.37, 0.22], [0.4, 0.13, 0.055], [0.24, 0.07, 0.045]];
      const M = 120, K = 27, q = (i: number, j: number) => w.wall((i % M) / M, j / K).p; for (let j = 0; j < K; j++) for (let i = 0; i < M; i++) { const a = q(i, j), b = q(i + 1, j), c = q(i + 1, j + 1), d = q(i, j + 1); if ((a[2] + b[2]) / 2 > 30) continue; const col = BANDS[Math.floor(j * 1.3 + 0.9 * Math.sin(j * 1.7)) % 7]; out.push({ t: [...a, ...b, ...c], c: col, kind: 'plain' }, { t: [...a, ...c, ...d], c: col, kind: 'plain' }); }
      w.crystals.forEach((c, k) => { const p = solid(c).g.getAttribute('position'); for (let i = 0; i < p.count; i += 3) { const t: number[] = []; for (let v = 0; v < 3; v++) t.push(p.getX(i + v), p.getY(i + v), p.getZ(i + v)); out.push({ t, c: c.kind === 'amber' ? [1, 0.25, 0.03] : [0.7, 0.62, 0.58], kind: c.kind === 'amber' ? 'cloth' : 'plain' }); } if (c.kind === 'amber') for (const [a, b] of tubes(c, k)) out.push({ line: [a, b], c: [1, 0.5, 0.12], kind: 'lamp' }); });
      return out;
    },
    update(x) {
      const pal = AMBIENCES[x.ambience].colors.map((h) => hexToLinear(h)), held = x.voices.filter((v) => v.env > 0.01).slice(-4);
      for (let i = 0; i < n; i++) {
        const row = w.crystals[i]?.row ?? 0; let hit = 0;
        for (const v of held) { const way = Math.floor(hash(v.code.charCodeAt(v.code.length - 1), 5) * 3), p = v.travel - (way === 0 ? (row + 1) * 0.25 : way === 1 ? Math.abs(row) * 0.5 : 0); hit = Math.max(hit, v.env * (p < 0 ? 0 : Math.exp(-(p - Math.floor(p)) * 2.6))); }
        const want = x.level * (0.6 + 0.25 * x.energy + 1.5 * hit); level[i] += (want - level[i]) * Math.min(1, x.dt * (want > level[i] ? 22 : 7));
        const c = x.own ? GOLD : pal[i % pal.length]; u.uCrystal.value[i].set(c[0], c[1], c[2], level[i]);
      }
      u.uRun.value.set(x.beat, Math.min(1, x.energy * 1.4), 0, 0); u.uLevel.value = x.level * (0.8 + 0.5 * x.energy);
      w.lights.forEach((l, i) => { const k = u.uCrystal.value[l.crystal] as THREE.Vector4, p = l.power * k.w; lamps[i].r = k.x * p; lamps[i].g = (k.y + 0.12) * p; lamps[i].b = (k.z + 0.02) * p; });
    },
  };
}
