/**
 * Ribbons of thin cloth hung from winches. One mesh for all of them: the vertex shader moves the top edge
 * with the swell, and the cloth, its LED hem and the winch cables all follow the same function.
 */
import * as THREE from 'three';
import type { Winches } from '../core/winch';
import type { Uniforms } from './lit';

export interface Ribbon {
  /** Top edge at rest, from one end to the other. */
  path(u: number): [number, number, number];
  /** Height of the cloth in metres. */
  drop: number;
  /** Rank in the sea, used for the delay between neighbours. */
  row: number;
  /** Place in the palette, 0..1. */
  tint: number;
}
export interface FabricPlan { ribbons: Ribbon[]; /** Middle of the ring-shaped swell. */ centre: [number, number]; /** Where the cable of ribbon `r` at `u` comes from. */ anchor?(r: Ribbon, u: number, top: [number, number, number]): [number, number, number]; cables: number }

const SWELL = /* glsl */ `
uniform vec4 uSwell;  // amp, length, lag, lift
uniform vec4 uSwell2; // phase, ring, ripple, time
uniform vec2 uCentre;
float swell(vec3 p, float row) {
  float along = mix(p.x, length(p.xz - uCentre) * 1.7, uSwell2.y);
  float a = along * uSwell.y - uSwell2.x - row * uSwell.z;
  // Two waves of unequal length: the sum never repeats exactly, which is what makes it read as water.
  return uSwell.w + uSwell.x * (0.72 * sin(a) + 0.28 * sin(a * 1.73 + row * 1.9 + 0.6)) + uSwell2.z * sin(along * 1.3 + uSwell2.w * 3.1 + row * 2.3);
}`;
const VERT = /* glsl */ `
${SWELL}
attribute vec3 iInfo; // row, tint, seed
attribute vec4 iCloth; // u, v (0 at the winch, 1 at the hem), drop, kind: 0 cloth, 1 LED line, 2 cable
attribute vec3 iSide;
varying vec4 vCloth; varying vec3 vW, vInfo; varying float vSlope;
void main() {
  vec3 p = position; float row = iInfo.x, h = swell(p, row), e = 0.35;
  vSlope = (swell(p + iSide * e, row) - swell(p - iSide * e, row)) / (2.0 * e);
  if (iCloth.w < 1.5) {
    float v = iCloth.y, t = uSwell2.w;
    // The hem trails behind and billows; folds get deeper towards the bottom.
    vec3 out3 = normalize(vec3(-iSide.z, 0.0, iSide.x));
    float fold = sin(iCloth.x * 170.0 + iInfo.z * 9.0 + sin(iCloth.x * 31.0) * 2.0);
    float late = swell(p - iSide * (1.6 * v), row);
    p.y += mix(h, late, v * 0.55) - iCloth.z * v;
    p += out3 * (v * (0.5 * sin(p.x * 0.21 + t * 0.9 + iInfo.z * 6.0) + 0.3 * vSlope) + fold * 0.075 * v);
  } else p.y += h * iCloth.y;
  vCloth = iCloth; vInfo = iInfo; vW = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const FRAG = /* glsl */ `
varying vec4 vCloth; varying vec3 vW, vInfo; varying float vSlope;
uniform vec3 uColours[8]; uniform float uCount, uGlow, uClipY; uniform vec3 uAmbient, uSkyLight;
void main() {
  if (vW.y < uClipY) discard;
  float at = vInfo.y * uCount, i = floor(at); vec3 c = uColours[int(mod(i, uCount))];
  if (vCloth.w > 1.5) { gl_FragColor = vec4(vec3(0.01) + uSkyLight * 0.05, 0.75); return; }
  if (vCloth.w > 0.5) { gl_FragColor = vec4((c * 5.5 + 0.5) * uGlow, 1.0); return; }
  float v = vCloth.y, x = vCloth.x * 170.0 + vInfo.z * 9.0 + sin(vCloth.x * 31.0) * 2.0;
  float fold = 0.5 + 0.5 * sin(x), fine = 0.5 + 0.5 * sin(x * 2.7 + 1.3);
  // Light enters at the top edge and runs down inside the weave; crests catch more of it than troughs.
  float lit = (0.2 + 1.15 * exp(-v * 2.6)) * (0.62 + 0.38 * fold * mix(1.0, fine, 0.35)) * (1.0 + 0.35 * clamp(vSlope, -1.0, 1.0));
  vec3 V = normalize(cameraPosition - vW); vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
  float graze = 1.0 - abs(dot(N, V));
  vec3 col = c * lit * uGlow * 1.25 + (c * 0.7 + 0.05) * (uAmbient * 1.6 + uSkyLight * (0.5 + 0.5 * v));
  // Thin cloth: you see the next ribbon through it, less so where it folds or turns away.
  gl_FragColor = vec4(col, mix(0.66, 0.93, max(graze, fold * 0.35)));
}`;

const STEPS = 150, ROWS = 6;
export class Fabric {
  readonly mesh: THREE.Mesh;
  private u: Uniforms;
  constructor(shared: Uniforms, plan: FabricPlan) {
    const pos: number[] = [], info: number[] = [], cloth: number[] = [], side: number[] = [], idx: number[] = [];
    // Drawn from back to front as seen from the audience, because see-through cloth needs an order.
    const list = [...plan.ribbons].sort((a, b) => a.path(0.5)[2] - b.path(0.5)[2]);
    list.forEach((r, n) => {
      const seed = (n * 0.618) % 1, put = (p: readonly number[], s: THREE.Vector3, u: number, v: number, kind: number) => { pos.push(p[0], p[1], p[2]); info.push(r.row, r.tint, seed); cloth.push(u, v, r.drop * (0.86 + 0.14 * Math.sin(u * 9 + n)), kind); side.push(s.x, s.y, s.z); return pos.length / 3 - 1; };
      const tangent = (u: number) => { const a = r.path(Math.max(0, u - 0.004)), b = r.path(Math.min(1, u + 0.004)); return new THREE.Vector3(b[0] - a[0], 0, b[2] - a[2]).normalize(); };
      const cols: number[][] = [], led: number[][] = [];
      for (let i = 0; i <= STEPS; i++) {
        const u = i / STEPS, p = r.path(u), s = tangent(u);
        cols.push(Array.from({ length: ROWS + 1 }, (_, j) => put(p, s, u, j / ROWS, 0)));
        led.push([put([p[0], p[1] + 0.07, p[2]], s, u, 0, 1), put([p[0], p[1] - 0.05, p[2]], s, u, 0, 1)]);
      }
      for (let i = 0; i < STEPS; i++) {
        for (let j = 0; j < ROWS; j++) { const a = cols[i][j], b = cols[i + 1][j], c = cols[i + 1][j + 1], d = cols[i][j + 1]; idx.push(a, b, c, a, c, d); }
        idx.push(led[i][0], led[i + 1][0], led[i + 1][1], led[i][0], led[i + 1][1], led[i][1]);
      }
      if (plan.anchor) for (let i = 0; i < plan.cables; i++) {
        const u = (i + 0.5) / plan.cables, p = r.path(u), a = plan.anchor(r, u, p), s = tangent(u), w = 0.014;
        const q = [put([a[0] - w, a[1], a[2]], s, u, 0, 2), put([a[0] + w, a[1], a[2]], s, u, 0, 2), put([p[0] + w, p[1], p[2]], s, u, 1, 2), put([p[0] - w, p[1], p[2]], s, u, 1, 2)];
        idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('iInfo', new THREE.Float32BufferAttribute(info, 3));
    g.setAttribute('iCloth', new THREE.Float32BufferAttribute(cloth, 4)); g.setAttribute('iSide', new THREE.Float32BufferAttribute(side, 3));
    g.setIndex(idx);
    this.u = { uSwell: { value: new THREE.Vector4() }, uSwell2: { value: new THREE.Vector4() }, uCentre: { value: new THREE.Vector2(...plan.centre) }, uColours: { value: Array.from({ length: 8 }, () => new THREE.Vector3(1, 1, 1)) }, uCount: { value: 1 }, uGlow: { value: 1 }, uAmbient: shared.uAmbient, uSkyLight: shared.uSkyLight, uClipY: shared.uClipY };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10; // after the sky, before the haze pass
  }
  update(w: Winches, time: number, colours: readonly (readonly number[])[], glow: number) {
    const s = w.now;
    this.u.uSwell.value.set(s.amp, s.length, s.lag, s.lift);
    this.u.uSwell2.value.set(w.phase % (Math.PI * 200), s.ring, s.ripple, time);
    this.u.uCount.value = Math.min(8, colours.length); this.u.uGlow.value = glow;
    colours.slice(0, 8).forEach((c, i) => this.u.uColours.value[i].set(c[0], c[1], c[2]));
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
