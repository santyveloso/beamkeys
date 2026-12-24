import * as THREE from 'three';
import { hash } from '../core/math';
import { POOLS } from '../stages/champagne';
import type { Here, Secret } from './index';
import { V, clamp, pluck, smoothstep, tones } from './kit';

const DROPS = 640, MISTS = 22, SLOTS = 10, SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22];
/** Vents from low to high: the big springs carry the low notes. */
const VENTS = [[-11, 0.6], [9.4, 3.4], ...POOLS.slice(1).map((p) => [p.c[0][0], p.c[0][1]])].map(([x, z], i) => ({ x, z, y: i < 2 ? POOLS[0].y : POOLS[i - 1].y, k: i < 2 ? 1 : clamp(POOLS[i - 1].c[0][2] / 5.3, 0.45, 1) }));
export const ventOf = (code: string) => Math.floor(hash([...code].reduce((n, c) => n * 7 + c.charCodeAt(0), 0) % 997, 3) * VENTS.length);
/** Have you played the same rhythm in two bars running? At least three strokes, each within a sixth of a beat. */
export function twice(beats: readonly number[], now: number): boolean {
  const b = beats.filter((x) => x > now - 3.83), a = beats.filter((x) => x <= now - 3.83 && x > now - 8.3); if (b.length < 3) return false;
  return b.every((x) => a.some((y) => Math.abs(x - 4 - y) < 0.17)) && a.filter((y) => y > b[0] - 4.17).every((y) => b.some((x) => Math.abs(x - 4 - y) < 0.17));
}

export function make(h: Here): Secret {
  const { engine } = h.show, burst = Array.from({ length: SLOTS }, () => new THREE.Vector4(0, 0, 0, -99)), power = new Float32Array(SLOTS), tint = Array.from({ length: SLOTS }, () => V(1, 1, 1)), g = new THREE.InstancedBufferGeometry(), n = SLOTS * (DROPS + MISTS), seed = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const s = Math.floor(i / (DROPS + MISTS)), j = i % (DROPS + MISTS); seed.set([hash(i, 1), hash(i, 2), hash(i, 3), s + (j >= DROPS ? 0.5 : 0)], i * 4); }
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iS', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = n;
  const u = { uNow: { value: 0 }, uB: { value: burst }, uP: { value: power }, uC: { value: tint }, uSkyLight: engine.shared.uSkyLight };
  const water = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      attribute vec4 iS; uniform vec3 uSkyLight; uniform float uNow, uP[${SLOTS}]; uniform vec4 uB[${SLOTS}]; uniform vec3 uC[${SLOTS}]; varying vec2 vP; varying vec4 vC; varying float vMist;
      void main() {
        int s = int(iS.w); bool mist = fract(iS.w) > 0.25; vec4 b = uB[s]; float t = uNow - b.w, P = uP[s], a = iS.x * 6.2832; vP = position.xy; vMist = mist ? 1.0 : 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vC = vec4(0.0);
        if (t < 0.0 || t > 6.5) return;
        if (mist) {
          float q = t - 0.35 - iS.y * 0.9, L = 4.8; if (q < 0.0 || q > L) return; float k = q / L, top = P * P / 19.6;
          vec3 p = b.xyz + vec3(cos(a) * (0.4 + k * 1.6) * iS.z + k * 1.5, top * (0.25 + 0.75 * iS.z) * (1.0 - 0.35 * k) + 0.3, sin(a) * (0.4 + k * 1.6) * iS.z); vec4 v = viewMatrix * vec4(p, 1.0); v.xy += position.xy * (0.5 + 2.0 * k) * (0.5 + 0.06 * P); gl_Position = projectionMatrix * v;
          vC = vec4(uC[s] * 0.05 + uSkyLight * 0.035, 0.05) * smoothstep(0.0, 0.2, k) * (1.0 - k) * (1.0 - k); return;
        }
        // The column pushes for most of a second: strong in the middle of the push, ragged at the end.
        float late = iS.y * 1.05, q = t - late; if (q < 0.0) return; float push = P * (1.0 - 0.55 * late * late) * (0.78 + 0.22 * iS.z) * smoothstep(0.0, 0.12, late + 0.06), side = 0.35 + 1.25 * hash1(iS.x * 91.0) * hash1(iS.x * 37.0);
        vec3 v0 = vec3(cos(a) * side, push, sin(a) * side), p = b.xyz + vec3(cos(a), 0.0, sin(a)) * 0.16 * iS.z + v0 * q + vec3(0.12 * q * q, -4.9 * q * q, 0.0); if (p.y < b.y - 0.05) return;
        vec3 vel = v0 - vec3(0.0, 9.8 * q, 0.0); vec4 v = viewMatrix * vec4(p, 1.0); vec2 d = (viewMatrix * vec4(vel, 0.0)).xy; float l = length(d); d = l > 0.01 ? d / l : vec2(0.0, 1.0); float w = max((0.02 + 0.055 * iS.z * iS.z) * (1.0 + q * 0.7), -v.z * 0.0011);
        v.xy += d * position.y * (w + l * 0.034 + 0.03) + vec2(d.y, -d.x) * position.x * w; gl_Position = projectionMatrix * v; float low = exp(-(p.y - b.y) * 0.16);
        vC = vec4(uC[s] * (0.1 + 0.62 * low) * (0.5 + iS.x) + uSkyLight * 0.2, 0.26) * (0.6 + 0.4 * iS.z);
      }`.replace('void main', 'float hash1(float n) { return fract(sin(n) * 43758.5); }\n      void main'),
    fragmentShader: 'varying vec2 vP; varying vec4 vC; varying float vMist; void main() { float r = dot(vP, vP); if (r > 1.0) discard; gl_FragColor = vC * (vMist > 0.5 ? (1.0 - r) * (1.0 - r) : 1.0 - r); }' }));
  water.frustumCulled = false; water.renderOrder = 12; water.visible = false; h.root.add(water);
  const rings = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vP; varying vec3 vC; void main() { vP = position.xz; vC = instanceColor; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vP; varying vec3 vC; void main() { float r = length(vP), w = smoothstep(0.1, 0.0, abs(r - 0.93)) + 0.6 * smoothstep(0.07, 0.0, abs(r - 0.7)) + 0.3 * smoothstep(0.06, 0.0, abs(r - 0.5)); if (r > 1.03) discard; gl_FragColor = vec4(vC * w, 1.0); }' }), 16);
  rings.frustumCulled = false; rings.renderOrder = 9; rings.setColorAt(0, new THREE.Color(0)); h.root.add(rings); const ring = Array.from({ length: 16 }, () => ({ v: 0, t: 99, s: 1, c: V() })), m = new THREE.Matrix4(), col = new THREE.Color();
  let nb = 0, nr = 0, on = false, began = 0, clean = true; const beats: number[] = [], due: { beat: number; code: string; voice: number }[] = [];
  const tone = (i: number) => { const c = tones(h.show.ambience); return c[i % c.length]; };
  const ripple = (v: number, s: number, c: number[]) => { Object.assign(ring[nr], { v, t: 0, s }); ring[nr].c.set(c[0], c[1], c[2]); nr = (nr + 1) % ring.length; };
  const blow = (code: string, voice: number) => {
    const base = ventOf(code), v = (base + voice * 4) % VENTS.length, w = VENTS[v], c = tone(base + voice), p = (12.6 - 1.7 * voice) * (0.72 + 0.28 * w.k); burst[nb].set(w.x, w.y - 0.05, w.z, h.time); power[nb] = p; tint[nb].set(c[0] * 0.8 + 0.12, c[1] * 0.8 + 0.12, c[2] * 0.8 + 0.12); nb = (nb + 1) % SLOTS; ripple(v, 1, c);
    pluck(h.sound, 98 * 2 ** ((SCALE[base % 10] + [0, 12, 7][voice]) / 12), 0.2 - 0.045 * voice, 3.4, 'sine', w.x / 26);
  };
  return {
    key(code, down) {
      if (!down || h.dark > 0 || !h.show.doc.keys[code]) return; const b = h.show.clock.beat; if (beats.length && b - beats.at(-1)! < 0.08) return; beats.push(b); if (beats.length > 48) beats.shift();
      // Every key wakes the water of one spring a little.
      if (!on) ripple(ventOf(code), 0.42, tone(ventOf(code)));
      if (!on && twice(beats, b)) { on = true; began = b; h.memory.find('champagne'); for (const x of h.played.filter((x) => x.beat > b - 3.9 && x.beat <= b)) if (h.show.doc.keys[x.code]) due.push({ beat: x.beat + 4, code: x.code, voice: 0 }); return; }
      if (!on) return; due.push({ beat: b + 4, code, voice: 0 }); if (b - began > 7.5) due.push({ beat: b + 6, code, voice: 1 }); if (b - began > 15.5) due.push({ beat: b + 8, code, voice: 2 });
    },
    play() {
      if (!on) return; const b = h.show.clock.beat; for (let i = due.length - 1; i >= 0; i--) if (due[i].beat <= b) { const d = due[i]; due.splice(i, 1); if (b - d.beat < 1) blow(d.code, d.voice); }
      if (!due.length && b - (beats.at(-1) ?? 0) > 9) { on = false; beats.length = 0; }
    },
    pose() {
      let live = false; for (let i = 0; i < ring.length; i++) { const r = ring[i], w = VENTS[r.v], L = 2.6 + r.s; if (r.t < L) { r.t += h.dt; live = true; } const q = clamp(r.t / L), s = r.t < L ? (0.3 + r.t * 1.05) * (0.6 + 0.6 * r.s) * (0.6 + 0.5 * w.k) : 0; rings.setMatrixAt(i, m.makeScale(s, 1, s).setPosition(w.x, w.y + 0.03, w.z)); const a = (1 - q) ** 2 * (0.16 + 0.34 * r.s) * smoothstep(0, 0.25, r.t); rings.setColorAt(i, col.setRGB(r.c.x * a, r.c.y * a, r.c.z * a)); }
      if (live || !clean) { rings.visible = live; rings.instanceMatrix.needsUpdate = true; rings.instanceColor!.needsUpdate = true; clean = !live; }
      u.uNow.value = h.time; let any = false; const lit = []; for (let i = 0; i < SLOTS; i++) { const t = h.time - burst[i].w; if (t < 6.5) { any = true; const k = smoothstep(0, 0.15, t) * Math.exp(-t * 1.1); if (k > 0.03) lit.push({ x: burst[i].x, y: burst[i].y + 1.2 + power[i] * 0.12, z: burst[i].z, radius: 1, r: 46 * k * tint[i].x, g: 46 * k * tint[i].y, b: 46 * k * tint[i].z }); } }
      water.visible = any; lit.sort((a, b) => b.r + b.g + b.b - a.r - a.g - a.b); engine.extra.lamps.push(...lit.slice(0, 6));
    },
  };
}
