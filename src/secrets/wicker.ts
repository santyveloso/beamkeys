import * as THREE from 'three';
import { hash } from '../core/math';
import type { Here, Secret } from './index';
import { V, clamp, drift, smoothstep } from './kit';

/** Seconds of dark before the first lantern lets go, and seconds until the last one is out of sight. */
export const WAIT = 10, TRIP = 40;
const WAY = new THREE.CatmullRomCurve3([V(0, 15, 24), V(-6, 17, 15), V(4, 22, 7), V(5, 28, -4), V(-2, 27, -20), V(0, 21, -44), V(1, 17, -75), V(-3, 19, -118), V(6, 24, -170)]);

export function make(h: Here): Secret {
  const { engine } = h.show, mesh = engine.world.baskets; if (!mesh) return {};
  const N = mesh.count, m = new THREE.Matrix4(), home: { p: THREE.Vector3; r: number }[] = [], q = new THREE.Quaternion(), s = V(), now = Array.from({ length: N }, () => V()), a = V(), b = V();
  for (let i = 0; i < N; i++) { mesh.getMatrixAt(i, m); const p = V(); m.decompose(p, q, s); home.push({ p, r: s.x }); now[i].copy(p); }
  const bulbs = engine.world.lamps.filter((l) => l.r === 19 && l.g === 11).map((l) => ({ l, r: l.r, g: l.g, b: l.b })); let T = 0, gone = 0, pace = 0, clean = true;
  /** Where lantern i is, t seconds after the first one let go. */
  const fly = (i: number, t: number, o: THREE.Vector3) => {
    const { p } = home[i], late = 9 * hash(i, 61), u = t - late, k = hash(i, 62), j = hash(i, 63); if (u <= 0) return o.copy(p);
    // It drops a hand's width when the wire lets go, thinks about it, and then finds that it can float.
    const drop = -0.45 * Math.sin(Math.min(1, u / 1.1) * Math.PI) * Math.exp(-u * 0.4), lift = smoothstep(0.8, 6, u), join = smoothstep(2.5, 11, u), run = clamp((u - 5) / 26); o.copy(p); o.y += drop + lift * (2 + 2.5 * k); o.x += lift * Math.sin(u * 0.7 + k * 9) * 0.8; o.z += lift * Math.cos(u * 0.6 + j * 9) * 0.8;
    WAY.getPoint(Math.pow(run, 1.25), a); const spin = u * (0.35 + 0.25 * k) + j * 6.283, r = (2 + 6.5 * Math.sqrt(k)) * (1 - 0.45 * run); a.x += Math.cos(spin) * r; a.y += Math.sin(spin) * r * 0.55 + 0.5 * Math.sin(u * 1.7 + j * 20); a.z += Math.sin(spin * 0.8) * r; return o.lerp(a, join);
  };
  return {
    play() {
      const go = h.dark > WAIT; if (!go && T <= 0) { if (!clean) { place(); clean = true; } return; } clean = false;
      if (T >= TRIP) { if (gone === 0) { h.memory.set('swarm', Date.now()); h.memory.find('wicker'); } gone = go ? 0.01 : gone + h.dt; }
      // When the light comes back they turn around, wherever they are.
      pace = drift(pace, go ? 1 : T >= TRIP && gone < 20 ? 0 : -1.15, h.dt, 1.6); T = clamp(T + pace * h.dt, 0, TRIP); if (T < TRIP) gone = 0;
      place();
    },
    pose() {
      if (T <= 0) return; let far = 0; for (let i = 0; i < N; i++) if (T > 9 * hash(i, 61) + 3) far++; const k = 1 - far / N; for (const x of bulbs) { x.l.r = x.r * k; x.l.g = x.g * k; x.l.b = x.b * k; }
      const g = smoothstep(4, 10, T) * smoothstep(TRIP, TRIP - 8, T); if (g > 0) for (let c = 0; c < 4; c++) { b.set(0, 0, 0); const n = Math.floor(N / 4); for (let i = c * n; i < (c + 1) * n; i++) b.add(now[i]); b.divideScalar(n); engine.extra.lamps.push({ x: b.x, y: b.y, z: b.z, radius: 3, r: 105 * g, g: 50 * g, b: 15 * g }); }
    },
    dispose() { T = 0; },
  };
  function place() { for (let i = 0; i < N; i++) { fly(i, T, now[i]); const f = smoothstep(9 * hash(i, 61) + 1, 9 * hash(i, 61) + 9, T), r = home[i].r * (1 - 0.35 * f); mesh!.setMatrixAt(i, m.makeScale(r, r * 0.94, r).setPosition(now[i])); } mesh!.instanceMatrix.needsUpdate = true; }
}
