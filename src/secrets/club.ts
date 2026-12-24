import type { Here, Secret } from './index';
import { pluck } from './kit';

/** A string you walked through: where it was cut, and how long ago. */
interface Cut { t: number; x: number; z: number; force: number }
const SCALE = [0, 3, 5, 7, 10], SLOW = 0.5;
export const pitch = (i: number, n: number) => { const k = Math.round((i / Math.max(1, n - 1)) * 14); return 146.83 * 2 ** ((SCALE[k % 5] + 12 * Math.floor(k / 5)) / 12); };
/** Which side of a line you are on, and whether you are within its length. */
export const side = (ax: number, az: number, bx: number, bz: number, x: number, z: number) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, u = ((x - ax) * dx + (z - az) * dz) / l2; return { s: Math.sign((x - ax) * dz - (z - az) * dx), u }; };

export function make(h: Here): Secret {
  const cuts = new Map<number, Cut>(); let was: number[] = [], ox = 0, oz = 0, plucked = 0; const { engine } = h.show;
  engine.onLaser = (L) => {
    const w = h.walker, still = h.show.speed <= SLOW, fan = h.show.voices.voices.some((v) => v.anim.laser === 'fan' && !v.releasing);
    if (!w || !fan) { was = []; return; }
    const { iFrom: F, iTo: T, iColor: C } = L.arrays, n = L.count, step = Math.hypot(w.x - ox, w.z - oz), pace = h.dt > 0 ? step / h.dt : 0; ox = w.x; oz = w.z;
    const now: number[] = [];
    for (let i = 0; i < n; i++) {
      const o = i * 3, { s, u } = side(F[o], F[o + 2], T[o], T[o + 2], w.x, w.z); now[i] = u > 0 && u < 1 ? s : 0;
      // Your raised hand cuts it: only while you walk, and never twice in a row.
      if (h.walking && pace > 0.25 && pace < 9 && was[i] && now[i] && was[i] !== now[i] && h.time - (cuts.get(i)?.t ?? -9) > 0.35) {
        cuts.set(i, { t: h.time, x: w.x, z: w.z, force: Math.min(1, pace / 4) }); pluck(h.sound, pitch(i % 16, 16) * (i >= 32 ? 2 : 1), 0.1 + 0.12 * Math.min(1, pace / 4), still ? 3.4 : 1.8, 'triangle', (T[o] - w.x) / 10);
        if (++plucked >= 5) h.memory.find('club');
      }
    }
    was = now;
    for (const [i, c] of cuts) {
      const age = h.time - c.t, o = i * 3; if (age > 3.2 || i >= n) { cuts.delete(i); continue; }
      const { u } = side(F[o], F[o + 2], T[o], T[o + 2], c.x, c.z), k = Math.max(0.02, Math.min(1, u)), dark = age < 0.32 ? 0 : Math.min(1, (age - 0.32) / 0.5), ring = c.force * Math.exp(-age * 1.5), full = [T[o], T[o + 1], T[o + 2]], col = [C[o], C[o + 1], C[o + 2]];
      // Out beyond the hand, brighter before it; then it swings like a string until it is one line again.
      if (dark < 1) for (let a = 0; a < 3; a++) T[o + a] = F[o + a] + (full[a] - F[o + a]) * (k + (1 - k) * dark * dark);
      const dx = full[0] - F[o], dz = full[2] - F[o + 2], len = Math.hypot(dx, dz) || 1, N = 8, swing = 0.34 * ring * Math.sin(age * 34);
      for (let a = 0; a < 3; a++) C[o + a] = col[a] * (dark < 1 ? 1.6 : 0.25 + 0.75 * (1 - ring));
      if (dark > 0 && ring > 0.03) for (let j = 0; j < N && L.count < L.capacity - 1; j++) for (const s of [1, -1]) {
        const p = (q: number) => { const t = q / N, b = Math.sin(Math.PI * t) * swing * s; return [F[o] + dx * t + (dz / len) * b, F[o + 1] + (full[1] - F[o + 1]) * t + b * 0.25, F[o + 2] + dz * t - (dx / len) * b]; }, g = (0.4 + 1.9 * ring) * dark;
        if (L.count < L.capacity) { F.set(p(j), L.count * 3); T.set(p(j + 1), L.count * 3); C.set(col.map((v) => v * g), L.count++ * 3); }
      }
      if (age < 0.5) { const y = F[o + 1] + (full[1] - F[o + 1]) * k, g = 5 * (1 - age / 0.5); engine.extra.lamps.push({ x: c.x, y, z: c.z, radius: 0.4, r: col[0] * g, g: col[1] * g, b: col[2] * g }); }
    }
  };
  return { dispose() { engine.onLaser = null; } };
}
