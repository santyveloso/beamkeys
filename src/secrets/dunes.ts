import * as THREE from 'three';
import { hash } from '../core/math';
import { lanterns } from '../render/world';
import { BARE } from '../stages/dunes';
import type { Here, Secret } from './index';
import { Drone, V, clamp, smoothstep } from './kit';

type Step = [x: number, z: number, yaw: number];
const MANY = 700, PACE = 0.68, FALL = 24, FRESH = 12 * 60000;
/** A spiral walked inwards: almost two turns the same way, tighter and tighter. Points a hand apart, newest last; returns its middle. */
export function spiral(p: readonly (readonly number[])[]): [number, number] | null {
  let turn = 0, best = 0, last = NaN; const at: number[] = [];
  for (let i = p.length - 1; i > 0; i--) {
    const a = Math.atan2(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (!Number.isNaN(last)) turn += Math.atan2(Math.sin(last - a), Math.cos(last - a)); last = a;
    best = Math.max(best, Math.abs(turn)); if (Math.abs(turn) < best - 0.8) return null; at.push(i);
    if (best < Math.PI * 3.5) continue;
    const near = p.slice(at[Math.floor(at.length * 0.3)]), cx = near.reduce((n, q) => n + q[0], 0) / near.length, cz = near.reduce((n, q) => n + q[1], 0) / near.length, wide = (from: number, to: number) => { const l = p.slice(i + Math.floor(at.length * from), i + Math.ceil(at.length * to)); return l.reduce((n, q) => n + Math.hypot(q[0] - cx, q[1] - cz), 0) / l.length; };
    return wide(0, 0.25) > 1.5 && wide(0, 0.25) > 1.7 * wide(0.75, 1) ? [cx, cz] : null;
  }
  return null;
}
const IN = new THREE.CatmullRomCurve3([V(2, 27, 12), V(1, 20, 11), V(-7, 14.5, 8), V(-12, 10, 16), V(-3, 7.6, 25), V(9, 7, 19), V(11, 7.4, 7), V(2, 8, 4), V(-7, 7, 12), V(0, 5.4, 25), V(12, 3.4, 31), V(19, 2.4, 39), V(26, 2.2, 50)]);

export function make(h: Here): Secret {
  const { engine } = h.show, w = h.walker, steps = h.memory.get<Step[]>('steps', []).slice(-MANY), drone = new Drone(h.sound, [1, 2.01, 3, 4.02, 6.01], 'sine');
  const sole = new THREE.PlaneGeometry(0.34, 0.44).rotateX(-Math.PI / 2), prints = new THREE.InstancedMesh(sole, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uAmbient: engine.shared.uAmbient },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz / vec2(0.17, 0.22); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vP; void main() { vec2 p = vP; float a = length((p - vec2(0.05, -0.38)) / vec2(0.42, 0.5)), b = length((p - vec2(-0.03, 0.55)) / vec2(0.32, 0.32)), w = length((p - vec2(0.08, 0.1)) / vec2(0.24, 0.45)), d = min(min(a, b), w); float in_ = smoothstep(1.0, 0.72, d), rim = smoothstep(1.45, 1.05, d) * smoothstep(0.86, 1.02, d) * (0.5 - 0.5 * p.y); vec3 c = mix(vec3(0.42, 0.28, 0.2) * 0.42, vec3(0.012, 0.007, 0.006), in_); gl_FragColor = vec4(c, max(in_ * 0.78, rim * 0.3)); }' }), MANY);
  prints.frustumCulled = false; prints.renderOrder = 7; h.root.add(prints); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = V(0, 1, 0), one = V(1, 1, 1), at = V();
  const press = (i: number) => { const [x, z, yaw] = steps[i], s = i % 2 ? 1 : -1; prints.setMatrixAt(i, m.compose(at.set(x + Math.cos(yaw) * 0.13 * s, 0.014, z - Math.sin(yaw) * 0.13 * s), q.setFromAxisAngle(Y, yaw), one.set(s, 1, 1))); };
  steps.forEach((_, i) => press(i)); prints.count = steps.length;
  const pit = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 9.6).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { uT: { value: 0 }, uK: { value: 0 }, uMark: { value: 1 } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uT, uK, uMark; varying vec2 vP;
      float h2(vec2 p) { return fract(sin(dot(p, vec2(12.9, 78.2))) * 4375.8); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + 1.0), f.x), f.y); }
      void main() {
        float r = length(vP), a = atan(vP.y, vP.x), R = 4.5 * uK, hole = 0.5 * uK;
        if (r > R) {
          // Before anything happens: a groove the wind left, half blown over.
          float w = fract(r / 1.05 - a / 6.2832 + 0.04 * sin(a * 3.0 + r * 2.0)) - 0.5, groove = smoothstep(0.16, 0.03, abs(w)), bank = smoothstep(0.16, 0.05, abs(w - 0.2)), k = 0.62 * uMark * smoothstep(4.5, 3.4, r) * smoothstep(0.1, 0.4, r) * (0.45 + 0.55 * n2(vP * 0.9 + 4.0));
          gl_FragColor = vec4(mix(vec3(0.3, 0.19, 0.12), vec3(0.008, 0.005, 0.004), groove), k * max(0.62 * groove, 0.2 * bank)); return;
        }
        // Sand slides towards the middle, faster the nearer it is, in arms that lag behind.
        float l = log(max(r, 0.05)), s = a + 2.6 * l + uT * 0.25, flow = l * 3.2 + uT * 1.5; vec2 u = vec2(cos(s), sin(s));
        float g = n2(vec2(u.x * 3.0 + 7.0, flow * 1.3) + u.y * 2.0) * 0.55 + n2(vec2(u.y * 9.0 + 3.0, flow * 3.1) + u.x * 5.0) * 0.45, arm = 0.5 + 0.5 * sin(s * 3.0 + g * 2.0);
        float grain = h2(floor(vP * 90.0) + floor(uT * 14.0)), slope = smoothstep(R, hole, r);
        vec3 sand = vec3(0.46, 0.27, 0.165) * (0.1 + 0.34 * g + 0.2 * arm * slope) * (0.85 + 0.3 * grain) * (1.0 - 0.72 * slope * slope);
        float lit = exp(-max(r - hole, 0.0) * 1.7); sand += vec3(1.0, 0.45, 0.13) * lit * (0.16 + 0.6 * g * g);
        vec3 c = mix(vec3(1.5, 0.72, 0.22) * (0.5 + 0.5 * smoothstep(0.0, hole, r)), sand, smoothstep(hole - 0.05, hole + 0.03, r));
        gl_FragColor = vec4(c, smoothstep(R, R * 0.72, r) * 0.95);
      }` })); pit.position.set(BARE.x, 0.016, BARE.z); pit.renderOrder = 8; h.root.add(pit);
  let walked = 0, px = 0, pz = 0, t = -1, C: [number, number] = [0, 0], from = 0, count = 0, trail: [number, number][] = [], tx = 0, tz = 0;
  // The swarm that left the canyon comes by.
  const came = h.memory.get('swarm', 0), swarm = Date.now() - came < FRESH ? 44 : 0; let bee = -5; const flock = swarm ? lanterns(Array.from({ length: swarm }, (_, i) => new THREE.Vector4(0, 60 + i, 0, 0.14 + 0.12 * hash(i, 5))), Array.from({ length: swarm }, (_, i) => 0.9 + 0.5 * hash(i, 6))) : null; if (flock) { flock.visible = false; h.root.add(flock); }
  return {
    play() {
      if (flock && bee < 46) {
        bee += h.dt; flock.visible = bee > 0 && bee < 46; if (bee >= 46) h.memory.set('swarm', 0);
        if (flock.visible) { for (let i = 0; i < swarm; i++) { const k = hash(i, 7), j = hash(i, 8), u = clamp((bee - 7 * k) / 38), r = (0.7 + 2.3 * Math.sqrt(j)) * (1 - 0.55 * smoothstep(0.8, 1, u)), a = bee * (0.7 + 0.5 * k) + j * 6.28, s = 0.14 + 0.12 * hash(i, 5); IN.getPoint(u, at); flock.setMatrixAt(i, m.makeScale(s, s * 0.94, s).setPosition(at.x + Math.cos(a) * r, at.y + Math.sin(a * 1.3) * r * 0.6, at.z + Math.sin(a) * r)); } flock.instanceMatrix.needsUpdate = true; }
      }
      if (t >= 0) {
        t += h.dt; const k = smoothstep(0, 3.5, t) * smoothstep(FALL, FALL - 5, t); const u = (pit.material as THREE.ShaderMaterial).uniforms; u.uT.value = h.time; u.uK.value = k; u.uMark.value = 1 - smoothstep(0, 3, t) * smoothstep(FALL, FALL - 1, t); drone.set(0.17 * k, 58, 700);
        // Twelve hours back, slowly at first, and every step you took goes with them.
        if (h.show.day) h.show.day.hour = (((from - 12 * smoothstep(1, FALL - 3, t)) % 24) + 24) % 24; prints.count = Math.round(count * (1 - smoothstep(1, FALL - 4, t)));
        if (t > FALL) { t = -1; steps.length = 0; prints.count = 0; trail = []; h.memory.set('steps', steps); drone.set(0, 58); }
        return;
      }
      if (!w || !h.walking || w.y > 0.2) return;
      if (Math.hypot(w.x - tx, w.z - tz) > 0.28) { tx = w.x; tz = w.z; trail.push([tx, tz]); if (trail.length > 170) trail.shift(); const c = Math.hypot(tx - BARE.x, tz - BARE.z) < 3.4 ? spiral(trail) : null; if (c) { C = [BARE.x, BARE.z]; t = 0; from = h.show.day?.hour ?? 0; count = steps.length; h.memory.find('dunes'); return; } }
      const d = Math.hypot(w.x - px, w.z - pz); if (d > 3) { px = w.x; pz = w.z; trail = []; return; } walked = d; if (walked < PACE) return;
      const yaw = Math.atan2(-(w.x - px), -(w.z - pz)); px = w.x; pz = w.z; const s: Step = [+w.x.toFixed(2), +w.z.toFixed(2), +yaw.toFixed(2)];
      if (steps.length >= MANY) { steps.splice(0, 100); steps.forEach((_, i) => press(i)); } steps.push(s); press(steps.length - 1); prints.count = steps.length; prints.instanceMatrix.needsUpdate = true; h.memory.set('steps', steps);
    },
    mix() { if (t >= 0) { const x = h.show.mixer, k = 1 - 0.8 * smoothstep(0, 3, t) * smoothstep(FALL, FALL - 4, t); for (let i = 0; i < x.level.length; i++) x.level[i] *= k; } },
    pose() {
      const { extra } = engine;
      if (flock?.visible) { const g = smoothstep(0, 6, bee) * smoothstep(46, 40, bee); for (const o of [0.02, 0.09]) { IN.getPoint(clamp((bee - 3.5) / 38 - o + 0.05), at); extra.lamps.push({ x: at.x, y: at.y, z: at.z, radius: 1.6, r: 34 * g, g: 16 * g, b: 5 * g }); } }
      if (t < 0) return; const k = smoothstep(0, 4, t) * smoothstep(FALL, FALL - 5, t), u = smoothstep(1, FALL - 3, t);
      extra.lamps.push({ x: C[0], y: 0.5, z: C[1], radius: 0.5, r: 16 * k, g: 7 * k, b: 2 * k });
      // The sun through the skylight crosses the floor the wrong way.
      const a = (u - 0.5) * 2, x = 15 * a, z = 13 - 6 * (1 - a * a), day = 1 - Math.abs(a), c = [1, 0.42 + 0.3 * day, 0.13 + 0.36 * day]; at.set(x, 0, z).sub(V(0, 21.5, 11)).normalize(); const g = 21000 * k * (0.5 + 0.5 * day); extra.beams.push([-at.x * 6, 21.5 - at.y * 6, 11 - at.z * 6, at.x, at.y, at.z, c[0] * g, c[1] * g, c[2] * g, 0.085, 60, 0.5]);
    },
    dispose() { drone.stop(); if (t >= 0) h.memory.set('steps', []); },
  };
}
