
import type { Here, Secret } from './index';
import { Drone, clamp, smoothstep } from './kit';

/** Seconds of quiet, and seconds the flower takes to close around you. */
export const QUIET = 40, CLOSE = 34;
const CZ = 11, night = (hour: number) => hour > 20.3 || hour < 5;

export function make(h: Here): Secret {
  const { engine } = h.show, fabric = engine.fabric; if (!fabric) return {};
  let still = 0, k = 0, px = 0, pz = 0, shut = false; const drone = new Drone(h.sound, [1, 1.5, 2.25], 'sine');
  fabric.grip = (d, _i, _c, r, p) => {
    if (k <= 0 || d.swell === undefined) return; const x = p[0], z = p[2] - CZ, R = Math.hypot(x, z), a = Math.atan2(x, z), hem = r > 0;
    // The petals do not move together: each waits for its neighbour, the way a flower folds.
    const turn = (a / (Math.PI * 2) + 1) % 1, petal = Math.abs(((turn * 10) % 1) - 0.5) * 2, e = smoothstep(0, 1, clamp(k * 1.45 - 0.3 * turn - 0.12 * petal)); if (e <= 0) return;
    const row = R < 4.5 ? 0 : R < 9 ? 1 : R < 14.5 ? 2 : R < 20 ? 3 : 4; let nr = R, y = p[1];
    if (row === 4) { nr = 18.4 - 1.1 * petal; y = 0.25 + 0.35 * petal; } else if (row === 3) { nr = 17.6; y = 8.3 + 0.5 * petal; } else if (row === 2) { nr = 12.2; y = 11.3; } else if (row === 1) y = 9.9; else y = 12.1;
    void hem; const m = (R + (nr - R) * e) / R, breath = 0.12 * Math.sin(h.time * 0.55 + row) * e; p[0] = x * m; p[2] = CZ + z * m; p[1] += (y + breath - p[1]) * e;
  };
  return {
    play() {
      const w = h.walker, hour = h.show.day?.hour ?? 0, near = !h.walking || (!!w && Math.hypot(w.x, w.z - CZ) < 17), moved = h.walking && w ? Math.hypot(w.x - px, w.z - pz) > 0.4 * h.dt : false; if (w) { px = w.x; pz = w.z; }
      if (!night(hour)) { still = 0; shut = false; } else if (!shut) { still = h.idle > 0 && near && !moved ? still + h.dt : Math.max(0, still - h.dt * 3); if (still > QUIET) { shut = true; } }
      // Once it has made up its mind it stays closed until morning.
      k = clamp(k + (shut ? h.dt / CLOSE : -h.dt / (CLOSE * 0.8))); if (k === 1) h.memory.find('paperbark'); drone.set(0.07 * k, 98, 420);
    },
    mix() { if (k > 0) { const m = h.show.mixer, live = h.show.voices.voices.some((v) => !v.releasing), q = 1 - (live ? 0 : 0.85) * smoothstep(0, 1, k); quietly += (q - quietly) * (1 - Math.exp(-h.dt * 1.5)); for (let i = 0; i < m.level.length; i++) m.level[i] *= quietly; } else quietly = 1; },
    pose() {
      if (k <= 0.05) return; const g = smoothstep(0.05, 1, k), { extra } = engine;
      // A moon walks around outside, and the petals are thin.
      for (const [o, y, s, c] of [[0, 6.5, 1, [0.72, 0.8, 1]], [2.3, 4, 0.55, [1, 0.62, 0.72]], [4.3, 5.4, 0.55, [0.75, 0.66, 1]]] as const) { const a = h.time * 0.045 + o, q = 330 * g * s; extra.lamps.push({ x: Math.sin(a) * 22.5, y, z: CZ + Math.cos(a) * 22.5, radius: 5, r: q * c[0], g: q * c[1], b: q * c[2] }); }
      extra.lamps.push({ x: 0, y: 14.5, z: CZ, radius: 3, r: 60 * g, g: 66 * g, b: 84 * g });
    },
    dispose() { fabric.grip = null; drone.stop(); },
  };
}
let quietly = 1;
