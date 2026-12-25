import * as THREE from 'three';
import type { Here, Secret } from './index';
import { Replay, V, clamp, drift, pluck, record, smoothstep, tones } from './kit';

/** Seconds of one slow beam before it catches, and seconds once around. */
export const HOLD = 6, ROUND = 46;
const N = 512, SOURCE = 'loop:groove', ROWS = 'QWERTYUIOPASDFGHJKLZXCVBNM', SCALE = [0, 3, 5, 7, 10];
const FROM = V(0, 12.5, -8.5);
export function make(h: Here): Secret {
  const u = h.show.engine.shared, data = new Uint8Array(N * 4), groove = new THREE.DataTexture(data, N, 1);
  groove.wrapS = THREE.RepeatWrapping; groove.magFilter = groove.minFilter = THREE.LinearFilter; groove.needsUpdate = true;
  let held = 0, level = 0, angle = 0, last = -1; const disc = new Replay(SOURCE), d = V(), hit = [0, 0, 0, 0];
  /** One movement key alone, slowly. */
  const slow = () => { const live = new Set(h.show.voices.voices.filter((v) => v.source === 'live' && !v.releasing).map((v) => v.code)); return live.size === 1 && h.show.speed <= 0.5 && !h.show.isBlackout && 'QWERTYUIOP'.includes([...live][0].slice(3)) ? [...live][0] : ''; };
  return {
    play() {
      const key = slow(); held = key ? held + h.dt : 0;
      const on = held > HOLD * 0.35;
      if (on && level === 0) { angle = 0.62; data.fill(0); last = -1; u.uGroove.value = groove; }
      level = on ? Math.min(1, level + h.dt / 5) : Math.max(0, level - h.dt / 2.2);
      const was = angle; if (level > 0) angle -= (h.dt / ROUND) * smoothstep(0, 0.5, level);
      const v = u.uNeedle.value as THREE.Vector4; v.set(angle - Math.floor(angle), smoothstep(0, 1, level), 0, 0);
      if (held > HOLD && !disc.on && disc.start(h, record(h.show.doc.takes, h.played.filter((q) => q.code !== key), h.show.clock.beat))) h.memory.find('wave');
      if (!on) disc.stop(h);
      for (let i = 0; i < 4; i++) hit[i] = drift(hit[i], 0, h.dt, 1.5);
      const cols = tones(h.show.ambience);
      disc.play(h, (code) => { const n = Math.max(0, ROWS.indexOf(code.slice(-1))), c = cols[n % cols.length]; for (let i = 0; i < 3; i++) hit[i] = Math.min(1, hit[i] + c[i]); hit[3] = 1; pluck(h.sound, 110 * 2 ** ((SCALE[n % 5] + 12 * Math.floor((n % 15) / 5)) / 12), 0.16, 2.4, 'triangle', Math.sin(angle * 6.283)); });
      if (level > 0) {
        // Cut the groove where the needle is now.
        const x = (((angle % 1) + 1) % 1) * N, y = (((was % 1) + 1) % 1) * N, ring = disc.on ? h.show.voices.voices.reduce((m, q) => Math.max(m, q.source === SOURCE ? q.env : 0), 0) : 0;
        for (let i = Math.floor(x); i <= Math.floor(y < x ? y + N : y); i++) { const o = (i % N) * 4, base = 0.1 + 0.32 * ring; for (let c = 0; c < 3; c++) data[o + c] = 255 * clamp(hit[c] * 0.9 + base * (hit[c] + 0.25)); data[o + 3] = 255 * clamp(hit[3] * 0.8 + ring * 0.2); }
        if (Math.floor(x) !== last) { last = Math.floor(x); groove.needsUpdate = true; }
      }
    },
    mix() {
      if (level <= 0) return;
      // Everything else steps back so the one beam can be followed.
      const m = h.show.mixer, k = 1 - 0.86 * smoothstep(0, 1, level) * (1 - 0.75 * hit[3]); for (let i = 0; i < m.level.length; i++) m.level[i] *= k;
    },
    pose() {
      if (level <= 0) return;
      const a = angle * Math.PI * 2, g = 26000 * smoothstep(0, 1, level) * (0.45 + 0.55 * hit[3]); d.set(Math.sin(a), -0.12 + 0.16 * Math.sin(a * 3 + 1), Math.cos(a)).normalize();
      h.show.engine.extra.beams.push([FROM.x + d.x * 2, FROM.y, FROM.z + d.z * 2, d.x, d.y, d.z, g, g * 0.8, g * 0.56, 0.0075, 0, 0.12]);
    },
    dispose() { disc.stop(h); (u.uNeedle?.value as THREE.Vector4 | undefined)?.set(0, 0, 0, 0); u.uGroove.value = null; groove.dispose(); },
  };
}
