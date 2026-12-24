/**
 * Draws simulated cloth. The simulation is coarse; the vertex shader reads it from a texture, rounds it off
 * with a cubic curve and adds the fine gathers, so one mesh covers every ribbon of a venue.
 */
import * as THREE from 'three';
import { Cloth, type Sheet, type V3 } from '../core/cloth';
import type { Winches } from '../core/winch';
import { LIGHTS_GLSL } from './glsl';
import type { Uniforms } from './lit';

export interface Drape extends Sheet {
  /** Colour from the running palette (0..1), or its own dye. */
  tint?: number;
  dye?: V3;
  /** LED line along the top edge, and how strongly it lights the cloth. */
  led?: number;
  /** Rank among its neighbours, for the delay of the swell. Without it the winches leave it alone. */
  row?: number;
  /** How much of the swell reaches the points held in this row (1 if left out). */
  swell?(r: number): number;
  /** Winch cables: at which columns, and up to which point. */
  cables?: { col: number; to: V3 }[];
  /** Drawn subdivisions per simulated cell. */
  fine?: [number, number];
  /** Depth and spacing of the gathers in metres. */
  gather?: [number, number];
  opacity?: number;
}
export interface FabricPlan { drapes: Drape[]; centre: [number, number]; wind: number }
const TEX = 256;

const VERT = /* glsl */ `
${LIGHTS_GLSL}
uniform highp sampler2D uCloth;
attribute vec4 iAt;    // column, row, first texel, columns
attribute vec4 iLook;  // rows, height below the top edge in metres, kind (0 cloth, 1 LED, 2 cable), LED strength
attribute vec4 iDye;   // colour, or palette place in x when w < 0.5; opacity is in iFold.w
attribute vec4 iFold;  // depth, spacing, seed, opacity
varying vec3 vW, vN, vLight; varying vec4 vDye; varying vec4 vLook; varying float vFold;
vec3 point(float c, float r) { c = clamp(c, 0.0, iAt.w - 1.0); r = clamp(r, 0.0, iLook.x - 1.0); int i = int(iAt.z + r * iAt.w + c + 0.5); return texelFetch(uCloth, ivec2(i % ${TEX}, i / ${TEX}), 0).xyz; }
vec3 cubic(vec3 a, vec3 b, vec3 c, vec3 d, float t) { return b + 0.5 * t * (c - a + t * (2.0 * a - 5.0 * b + 4.0 * c - d + t * (3.0 * (b - c) + d - a))); }
vec3 alongRow(float c, float r) { float i = floor(c); return cubic(point(i - 1.0, r), point(i, r), point(i + 1.0, r), point(i + 2.0, r), c - i); }
vec3 surface(float c, float r) { float i = floor(r); return cubic(alongRow(c, i - 1.0), alongRow(c, i), alongRow(c, i + 1.0), alongRow(c, i + 2.0), r - i); }
void main() {
  vLook = iLook; vDye = iDye; vFold = 0.0;
  vec3 p, N = vec3(0.0, 0.0, 1.0);
  if (iLook.z > 1.5) { p = mix(position, point(iAt.x, 0.0), iAt.y) + vec3(iLook.y, 0.0, 0.0); }
  else {
    p = surface(iAt.x, iAt.y);
    vec3 T = surface(iAt.x + 0.2, iAt.y) - surface(iAt.x - 0.2, iAt.y), B = surface(iAt.x, min(iAt.y + 0.2, iLook.x - 1.0)) - surface(iAt.x, max(iAt.y - 0.2, 0.0));
    T = normalize(T + 1e-6); N = normalize(cross(T, B) + 1e-6);
    // Gathers start at the seam and open towards the hem. They wander, so no two are the same width.
    float s = iFold.z * 40.0 + position.x / iFold.y * 6.283, wob = sin(s * 0.23) * 2.1 + sin(s * 0.071 + iAt.y * 0.4) * 1.7, g = s + wob, deep = iFold.x * smoothstep(0.0, 1.0, iLook.y) * (0.45 + 0.75 * (0.5 + 0.5 * sin(s * 0.117 + 2.0)) + 0.35 * sin(s * 0.31 + iLook.y));
    float w = sin(g) + 0.35 * sin(g * 2.3 + 1.0);
    p += N * w * deep; vFold = w;
    N = normalize(N - T * (cos(g) + 0.8 * cos(g * 2.3 + 1.0)) * deep * 6.283 / iFold.y * 0.8);
    if (iLook.z > 0.5) p += (iLook.y > 0.0 ? 0.05 : -0.05) * normalize(B + 1e-6);
  }
  vLight = vec3(0.0); vec3 L;
  for (int i = 0; i < uPointCount; i++) vLight += pointAt(i, p, L) * (0.35 + 0.65 * abs(dot(L, N)));
  vW = p; vN = N;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vLook.w = iLook.w; vDye.w = iDye.w < 0.5 ? -iFold.w : iFold.w;
}`;
const FRAG = /* glsl */ `
${LIGHTS_GLSL}
varying vec3 vW, vN, vLight; varying vec4 vDye; varying vec4 vLook; varying float vFold;
uniform vec3 uColours[8]; uniform float uCount, uGlow, uClipY; uniform vec3 uSun;
void main() {
  if (vW.y < uClipY) discard;
  if (vLook.z > 1.5) { gl_FragColor = vec4(vec3(0.004) + uSkyLight * 0.01, 0.85); return; }
  vec3 c = vDye.w < 0.0 ? uColours[int(mod(floor(vDye.x * uCount + 0.01), uCount))] : vDye.rgb;
  if (vLook.z > 0.5) { gl_FragColor = vec4((c * 6.0 + 0.6) * uGlow, 1.0); return; }
  vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if (dot(N, V) < 0.0) N = -N;
  vec3 dye = mix(c, vec3(dot(c, vec3(0.3, 0.5, 0.2))), 0.06); dye = dye * dye * 0.55 + dye * 0.4 + 0.012;
  // Day: sky on the side you see, sun coming through from the other. Night: the LED line washing down from the top.
  vec3 sky = uSkyLight * (0.42 + 0.3 * N.y + 0.28 * abs(N.x));
  float back = pow(max(dot(-V, uSun), 0.0), 3.0), thru = 0.35 + 0.65 * abs(dot(N, uSun));
  vec3 day = sky * 0.42 + uSkyLight * vec3(1.4, 1.0, 0.75) * thru * (0.2 + 1.1 * back);
  float drop = max(vLook.y, 0.0), led = vLook.w * (3.4 * exp(-drop * 3.4) + 0.5 * exp(-drop * 0.8)) * (0.45 + 0.55 * abs(dot(N, V))) * (1.0 + 0.24 * vFold);
  vec3 col = dye * (day + led * uGlow + vLight * 0.32 + uAmbient * 0.7);
  // Every spotlight that crosses the cloth shows on both sides of it.
  vec3 L, E, spots = vec3(0.0); float slot;
  FOR_LIGHTS(vW, if (spotAt(li, vW, vec3(0.0), L, E, slot)) spots += E * (0.3 + 0.7 * abs(dot(L, N)));)
  col += dye * spots * 0.3183;
  float alpha = abs(vDye.w), graze = 1.0 - abs(dot(N, V));
  gl_FragColor = vec4(col, mix(alpha, 0.97, graze * graze));
}`;

export class Fabric {
  readonly mesh: THREE.Mesh;
  /** Last word on where a held point is: `p` can be changed. */
  grip: ((d: Drape, i: number, c: number, r: number, p: V3) => void) | null = null;
  readonly cloth: Cloth;
  private u: Uniforms;
  private data: Float32Array;
  private tex: THREE.DataTexture;
  private time = 0;
  /** Where each drape's triangles start, and the order they are drawn in: translucent cloth must go back to front. */
  private spans: number[] = [0];
  private index: Uint32Array;
  private sorted: Uint32Array;
  private order = '';
  private wait = 0;
  constructor(shared: Uniforms, readonly plan: FabricPlan) {
    const cloth = (this.cloth = new Cloth(plan.drapes)), pos: number[] = [], at: number[] = [], look: number[] = [], dye: number[] = [], fold: number[] = [], idx: number[] = [];
    plan.drapes.forEach((d, n) => {
      const [fu, fv] = d.fine ?? [4, 2], first = cloth.start[n], seed = (n * 0.618) % 1, [depth, space] = d.gather ?? [0.05, 0.4];
      const col: number[] = [0], row: number[] = [0], P = (c: number, r: number) => new THREE.Vector3(...d.at(c, r));
      for (let c = 1; c < d.cols; c++) col.push(col[c - 1] + P(c, 0).distanceTo(P(c - 1, 0)));
      for (let r = 1; r < d.rows; r++) row.push(row[r - 1] + P(0, r).distanceTo(P(0, r - 1)));
      const mix = (a: number[], t: number) => { const i = Math.min(a.length - 2, Math.floor(t)); return a[i] + (a[i + 1] - a[i]) * (t - i); };
      const put = (c: number, r: number, kind: number, y: number, p: V3 = [mix(col, c), 0, 0]) => { pos.push(...p); at.push(c, r, first, d.cols); look.push(d.rows, y, kind, d.led ?? 0); if (d.dye) dye.push(...d.dye, 1); else dye.push(d.tint ?? 0, 0, 0, 0); fold.push(depth, space, seed, d.opacity ?? 0.8); return pos.length / 3 - 1; };
      const C = (d.cols - 1) * fu, R = (d.rows - 1) * fv, base = pos.length / 3;
      for (let j = 0; j <= R; j++) for (let i = 0; i <= C; i++) put(i / fu, j / fv, 0, mix(row, j / fv));
      for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const a = base + j * (C + 1) + i, b = a + C + 1; idx.push(a, a + 1, b + 1, a, b + 1, b); }
      if (d.led) for (let i = 0; i < C; i++) { const q = [put(i / fu, 0, 1, -1), put((i + 1) / fu, 0, 1, -1), put((i + 1) / fu, 0, 1, 1), put(i / fu, 0, 1, 1)]; idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
      for (const k of d.cables ?? []) { const q = [put(k.col, 0, 2, -0.018, k.to), put(k.col, 0, 2, 0.018, k.to), put(k.col, 1, 2, 0.018, k.to), put(k.col, 1, 2, -0.018, k.to)]; idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
      this.spans.push(idx.length);
    });
    const g = new THREE.BufferGeometry(), f = (name: string, a: number[], n: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    f('position', pos, 3); f('iAt', at, 4); f('iLook', look, 4); f('iDye', dye, 4); f('iFold', fold, 4); this.index = Uint32Array.from(idx); this.sorted = this.index.slice(); g.setIndex(new THREE.BufferAttribute(this.sorted, 1));
    const h = Math.ceil(cloth.count / TEX);
    this.data = new Float32Array(TEX * h * 4);
    this.tex = new THREE.DataTexture(this.data, TEX, h, THREE.RGBAFormat, THREE.FloatType);
    this.u = { ...shared, uCloth: { value: this.tex }, uColours: { value: Array.from({ length: 8 }, () => new THREE.Vector3(1, 1, 1)) }, uCount: { value: 1 }, uGlow: { value: 1 }, uSun: { value: new THREE.Vector3(-0.35, 0.16, -0.92).normalize() } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10; // after the sky, before the haze pass
    this.upload();
  }
  update(dt: number, w: Winches, colours: readonly (readonly number[])[], glow: number) {
    const [cx, cz] = this.plan.centre, step = Math.min(dt, 1 / 30), n = step > 1 / 45 ? 2 : 1;
    for (let k = 0; k < n && step > 0; k++) {
      this.time += step / n;
      this.plan.drapes.forEach((d, i) => {
        if (d.row === undefined) return;
        for (let r = 0; r < d.rows; r += d.rows - 1) for (let c = 0; c < d.cols; c++) if (d.pinned(c, r)) { const p = d.at(c, r); p[1] += (d.swell?.(r) ?? 1) * w.height(p[2] - cz, d.row, Math.hypot(p[0] - cx, p[2] - cz), this.time); this.grip?.(d, i, c, r, p); this.cloth.hold(i, c, r, p[0], p[1], p[2]); }
      });
      this.cloth.step(step / n, this.time, this.plan.wind);
    }
    this.upload();
    this.u.uCount.value = Math.min(8, colours.length); this.u.uGlow.value = glow;
    colours.slice(0, 8).forEach((c, i) => this.u.uColours.value[i].set(c[0], c[1], c[2]));
  }
  /** Called with the eye of the main camera. Reorders only when the order has changed, four times a second at most. */
  sort(eye: THREE.Vector3, dt: number) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.25;
    const p = this.cloth.pos, far = this.plan.drapes.map((d, i) => {
      let near = 1e9; const a = this.cloth.start[i], n = d.cols * d.rows, step = Math.max(1, Math.floor(n / 24));
      for (let k = 0; k < n; k += step) { const o = (a + k) * 3; near = Math.min(near, Math.hypot(p[o] - eye.x, p[o + 1] - eye.y, p[o + 2] - eye.z)); }
      return Math.round(near * 2);
    }), rank = far.map((_, i) => i).sort((a, b) => far[b] - far[a] || a - b), key = rank.join();
    if (key === this.order) return;
    this.order = key;
    let at = 0; for (const i of rank) { this.sorted.set(this.index.subarray(this.spans[i], this.spans[i + 1]), at); at += this.spans[i + 1] - this.spans[i]; }
    this.mesh.geometry.index!.needsUpdate = true;
  }
  private upload() { const p = this.cloth.pos, d = this.data; for (let i = 0, a = 0, b = 0; i < this.cloth.count; i++, a += 3, b += 4) { d[b] = p[a]; d[b + 1] = p[a + 1]; d[b + 2] = p[a + 2]; } this.tex.needsUpdate = true; }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.tex.dispose(); }
}
