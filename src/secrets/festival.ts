import * as THREE from 'three';
import type { Item } from '../core/types';
import { RIBS } from '../stages/festival';
import type { Here, Secret } from './index';
import { Drone, V, clamp, drift, smoothstep, tones } from './kit';

/** Seconds of slow playing before it wakes, and the length of one breath. */
export const SLOW = 9, BREATH = 8.6;
const DEG = Math.PI / 180;
/** Lungs: a long way in, a short hold, a longer way out, and a rest. 0..1. */
export const lungs = (t: number) => { const u = (((t % BREATH) + BREATH) % BREATH) / BREATH; return smoothstep(0, 0.34, u) * smoothstep(0.9, 0.4, u); };

export function make(h: Here): Secret {
  const { engine } = h.show, w = engine.world, L = w.loose; if (!L) return {};
  // The rig is built rib after rib, so everything after a truss belongs to it.
  const own = new Map<Item, number>(); let n = -1; for (const it of h.show.doc.stage.items) { if (it.group === 'rib-truss') n++; if (['rib-truss', 'ribs', 'strobes'].includes(it.group)) own.set(it, n); }
  const ribs = Array.from({ length: 7 }, (_, i) => { const k = i ? Math.ceil(i / 2) : 0, s = i ? (i % 2 ? -1 : 1) : 0; return { k, s, foot: V((s || 1) * RIBS[k][0], RIBS[k][3], -11.5), m: new THREE.Matrix4() }; });
  const lamps = h.show.mixer.items, tip = new Map<Item, number>(); for (let i = 0; i < 7; i++) { const mine = lamps.filter((it) => own.get(it) === i && it.group === 'ribs').sort((a, b) => a.p[1] - b.p[1]); mine.forEach((it, j) => tip.set(it, j / Math.max(1, mine.length - 1))); }
  const e = new THREE.Euler(), q = new THREE.Quaternion(), one = V(1, 1, 1), b = new THREE.Matrix4(), wind = new Drone(h.sound, [1, 1.01, 1.5], 'sawtooth');
  let slow = 0, k = 0, awake = false, was = false, at = 0, sigh = 22, air = 0, keep: Float32Array[] | null = null;
  return {
    play() {
      if (keep) { const m = h.show.mixer; if (keep[0].length === m.yaw.length) { m.yaw.set(keep[0]); m.pitch.set(keep[1]); m.level.set(keep[2]); } keep = null; }
      const held = h.show.voices.voices.some((v) => v.source === 'live' && !v.releasing), calm = h.show.speed <= 0.5 && held; slow = calm ? slow + h.dt : Math.max(0, slow - h.dt * 1.5);
      if (slow > SLOW && !awake) { awake = true; at = 0; h.memory.find('festival'); h.memory.set('whale', Date.now()); } if (slow <= 0) awake = false; if (slow > SLOW + 6) slow = SLOW + 6;
      k = drift(k, awake ? 1 : calm ? 0.16 : 0, h.dt, awake ? 14 : 5); if (k < 0.002) k = 0;
      // Nobody playing: every now and then one shallow breath, for whoever happens to be looking.
      if (!awake && !held && h.idle > 0) { sigh -= h.dt; if (sigh < 0 && k === 0) { at = 0; sigh = 45; } } else if (sigh < 20) sigh = 20;
      at += h.dt; const deep = Math.max(k, !awake && !held && at < BREATH && sigh > 45 - BREATH ? 0.2 : 0); air = deep;
      if (!deep) { if (was) { was = false; w.shift((_, __, o) => o.identity()); engine.moved(); wind.set(0, 50); } return; }
      for (const r of ribs) {
        // The middle rib lifts; the others swing out like the handle of a bucket, the far ones a little later.
        const a = lungs(at - 0.26 * r.k) * deep, Z = r.k ? -r.s * (0.13 + 0.055 * r.k) * a : 0, X = -(r.k ? 0.12 : 0.24) * a; q.setFromEuler(e.set(X, r.s * 0.03 * a, Z));
        r.m.compose(r.foot, q, one).multiply(b.makeTranslation(-r.foot.x, -r.foot.y, -r.foot.z));
      }
      w.shift((it, _f, o) => { o.copy(ribs[clamp(own.get(it) ?? 0, 0, 6)].m); }); was = true; engine.moved();
      const v = lungs(at), rate = v - lungs(at - 0.1); wind.set(0.16 * k * (0.25 + 9 * Math.abs(rate)), 41, 300 + 700 * v);
    },
    mix() {
      if (k <= 0) return; const m = h.show.mixer; keep = [m.yaw.slice(), m.pitch.slice(), m.level.slice()];
      // However bright the show is, it goes quiet around the ribs, and their own lamps become the breath: folded low over the crowd, then opened wide to the sky.
      lamps.forEach((it, i) => {
        const o = own.get(it); if (o === undefined || it.group !== 'ribs') { m.level[i] *= 1 - 0.9 * k; return; }
        const r = ribs[clamp(o, 0, 6)], v = lungs(at - 0.26 * r.k - 0.1), u = tip.get(it)!, up = lungs(at - 0.26 * r.k - 0.55 * u);
        m.level[i] += (0.1 + 0.8 * up - m.level[i]) * k; m.yaw[i] += (r.s * (-20 + (34 + 13 * r.k) * v) * DEG - m.yaw[i]) * k; m.pitch[i] += ((-9 + 6 * u + (r.k ? 46 : 74) * v) * DEG - m.pitch[i]) * k;
      });
    },
    pose() {
      if (air <= 0) return; const v = lungs(at) * air, c = tones(h.show.ambience); // Warm air behind the ribs.
      for (const [x, y, z, g, j] of [[0, 9, -8, 1, 0], [-9, 7, -7, 0.7, 1], [9, 7, -7, 0.7, 1]] as const) { const t = c[j % c.length], p = 190 * g * v; engine.extra.lamps.push({ x, y, z, radius: 3.4, r: p * (0.3 + t[0]), g: p * (0.12 + t[1]), b: p * (0.06 + t[2]) }); }
    },
    dispose() { wind.stop(); },
  };
}
