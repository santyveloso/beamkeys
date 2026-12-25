import * as THREE from 'three';
import type { Here, Secret } from './index';
import { Air, V, drift, smoothstep } from './kit';

/** Every starling watches the seven nearest to it, so what one does, seven do, and then forty-nine. */
export const CALLS = [1, 7, 49, 343, 2401];
/** Where each lot comes down: middle and half widths, metres. The first sits in the way of whoever comes in. */
export const SITES: [number, number, number, number][] = [[1.5, 149.2, 0, 0], [44, 157.5, 5, 3.6], [94, 142, 9.5, 11], [100, 92, 15, 32], [100, 44, 18, 114]];
const SHY = 7, AWAY = 50, TURN = 11;
/** Metres from a point to the edge of a lot, negative inside. */
export const gapTo = (n: number, x: number, z: number) => { const [cx, cz, a, b] = SITES[n], d = Math.hypot(x - cx, z - cz); if (!a) return d; if (d < 1e-3) return -Math.min(a, b); const u = (x - cx) / d, v = (z - cz) / d; return d - 1 / Math.hypot(u / a, v / b); };

export function make(h: Here): Secret {
  const root = h.show.engine.world.scene?.root, u = root?.children.map((c) => ((c as THREE.Mesh).material as THREE.ShaderMaterial).uniforms).find((m) => m?.uCall); if (!u) return {};
  const call = u.uCall.value as THREE.Vector4, site = u.uSite.value as THREE.Vector4[], near = u.uNear.value as THREE.Vector4, wings = new Air(h.sound), eye = V(0, 0, -14);
  let n = 0, t = -1.5, gone = 0, among = 0, turn = -1, whirl = 0, k = 0, px = 0, pz = 0, noise = 0;
  site[0].set(...SITES[0]); site[1].set(...SITES[0]); call.set(0, 1, t, 0); // Somebody has come in: one of them comes down to look.
  const move = (to: number, wait: number) => { site[0].copy(site[1]); if (to >= 0) site[1].set(...SITES[to]); call.set(call.y, to < 0 ? 0 : CALLS[to], 0, wait); n = Math.max(0, to); t = 0; gone = among = 0; };
  /** All of them, from your feet outwards; and the great bird comes down to look for who did it. */
  const burst = () => { move(-1, 0); turn = 0; h.memory.find('bando'); };
  return {
    key(code, down) { if (down && code === 'Space' && turn < 0 && n > 2 && t > 5) burst(); },
    play() {
      const w = h.walker, on = h.walking && !!w, x = on ? w.x : 0, z = on ? w.z : 1e4, step = on ? Math.hypot(x - px, z - pz) : 0; px = x; pz = z; t += h.dt; call.z = t; near.x = x; near.y = z;
      if (turn >= 0) {
        turn += h.dt; if (turn < TURN && on) eye.set(x, 0, z); if (turn > TURN + 9) { turn = -1; site[1].set(...SITES[0]); call.set(0, 1, 0, 0); n = 0; t = 0; }
      } else {
        const gap = on ? gapTo(n, x, z) : 1e4; gone = n && gap > 30 ? gone + h.dt : 0;
        if (gone > AWAY) move(0, 1);
        else if (n < CALLS.length - 1) { if (gap < (n ? SHY : 4.6) && t > (n ? 4.5 : call.x ? 5 : 7)) move(n + 1, n > 2 ? 4.5 : n > 1 ? 2.2 : 0.8); }
        else if (t > 9.5 && gap < 0) { among += step < 1 ? step : 0; if (among > 13) burst(); }
      }
      whirl = drift(whirl, turn >= 0.5 && turn < TURN ? 1 : 0, h.dt, turn >= 0 && turn < TURN ? 2.4 : 5); if (whirl < 0.002) { whirl = 0; if (turn < 0) eye.set(0, 0, -14); }
      near.z = eye.x; near.w = eye.z; k = whirl;
      const many = Math.sqrt(Math.max(call.x, call.y) / 2401), lift = smoothstep(0, 0.5, t) * smoothstep(7.5, 2.5, t); noise = drift(noise, Math.max(call.x === call.y && t > 8 ? 0 : lift * (0.08 + 0.5 * many), k), h.dt, 0.5); wings.set(on ? 0.21 * noise : 0, 420 + 700 * noise + 160 * Math.sin(h.time * 7));
    },
    pose() { if (k > 0) { const m = u.uMove.value as THREE.Vector4; m.x = Math.max(m.x, k); m.y *= 1 - k; } },
    dispose() { wings.stop(); call.set(0, 0, 0, 0); near.set(0, 1e4, 0, -14); },
  };
}
