import * as THREE from 'three';
import { hash } from '../core/math';
import type { Item } from '../core/types';
import { RINGS } from '../stages/arena';
import type { Here, Secret } from './index';
import { V, clamp, drift, pluck, smoothstep, span, tones } from './kit';

/** Seconds of standing still and looking into the rings. */
export const STARE = 5;
const MID = V(0, 12.9, -0.4), FIBRES = 56;
/** Your eyes rest inside the smallest ring. */
export const stares = (p: THREE.Vector3, look: THREE.Vector3) => look.dot(MID.clone().sub(p).normalize()) > 0.985;

export function make(h: Here): Secret {
  const { engine } = h.show, w = engine.world, L = w.loose; if (!L) return {};
  const rest = RINGS.map((r) => ({ at: V(0, r.y, r.z), q: new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(0, -Math.cos(r.tilt), Math.sin(r.tilt))) })), by = RINGS.map(() => new THREE.Matrix4()), motors = [...new Set(L.parts.flatMap((p) => p.list.filter((x) => x.item.group === 'motors').map((x) => x.item)))];
  const ringOf = (it: Item) => (it.group === 'motors' ? Math.floor(motors.indexOf(it) / 4) : RINGS.findIndex((r) => it.group.startsWith(r.group))), foot = motors.map((_, i) => { const r = RINGS[Math.floor(i / 4)], a = ((i % 4) / 4) * Math.PI * 2 + 0.4; return V(Math.cos(a) * r.r, r.y + Math.sin(a) * r.r * Math.sin(r.tilt), r.z + Math.sin(a) * r.r * Math.cos(r.tilt)); });
  let calm = 1, px = 0, pz = 0, held = 0, awake = false, k = 0, yaw = 0, pitch = -0.3, lid = 1, pupil = 1, still = 0, was = false; const at = V(), look = V(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), n = V(), m = new THREE.Matrix4(), a = V(), b = V();
  return {
    play() {
      const cam = engine.rig.camera; at.copy(cam.position); cam.getWorldDirection(look); const on = h.walking && Math.hypot(at.x - px, at.z - pz) < 0.3 * h.dt && stares(at, look); px = at.x; pz = at.z;
      if (!awake) { held = on ? held + h.dt : Math.max(0, held - h.dt * 2); if (held > STARE) { awake = true; still = 0; h.memory.find('arena'); pluck(h.sound, 49, 0.3, 6, 'sawtooth'); } }
      still = h.walking ? 0 : still + h.dt; if (awake && (still > 90 || h.played.at(-1)?.code === 'Space' && h.time - h.played.at(-1)!.time < 0.1)) { awake = false; held = 0; }
      k = awake ? Math.min(1, k + h.dt / 7) : k > 0.13 ? k - h.dt / 5 : clamp(k + (held > 1.5 ? h.dt / 28 : -h.dt / 12), 0, 0.13); if (k <= 0) { if (was) { was = false; w.shift((_, __, o) => o.identity()); engine.moved(); } return; }
      // It looks where you are, a little late, as heavy things do.
      const tx = Math.atan2(at.x - MID.x, at.z - MID.z), ty = Math.atan2(at.y - MID.y, Math.hypot(at.x - MID.x, at.z - MID.z)); yaw += Math.atan2(Math.sin(tx - yaw), Math.cos(tx - yaw)) * (1 - Math.exp(-h.dt * 1.1)); pitch = drift(pitch, clamp(ty, -1.35, 0.5), h.dt, 2.6);
      // It only ever closes when the lights go out.
      const d = h.dark; lid = d > 0 && d < 2.2 ? 1 - 0.95 * smoothstep(0, 0.45, d) * (1 - smoothstep(0.75, 2.1, d)) : drift(lid, 1, h.dt, 0.5);
      let top = 0; for (const l of h.show.mixer.level) if (l > top) top = l; pupil = drift(pupil, 1.12 - 0.3 * top * h.show.mixer.gate + (d > 0 ? 0.12 : 0), h.dt, 1.6);
      const s = smoothstep(0, 1, k);
      RINGS.forEach((_, i) => {
        // The outer ring is the socket: it opens, but it does not follow all the way.
        const part = i === 0 ? 0.42 : 1, r = rest[i], z = [0, 0.5, 1.2][i]; e.set(-pitch * part - (i === 0 ? -0.62 : 0), yaw * (i === 0 ? 0.3 : 1), 0); q.copy(r.q).slerp(new THREE.Quaternion().setFromEuler(e), s); n.set(0, 0, z).applyQuaternion(q);
        a.copy(r.at).lerp(MID, s).addScaledVector(n, s); const size = i === 2 ? 1 + (pupil - 1) * s : 1; b.set(size, size * (1 - (1 - lid) * s * (i === 0 ? 0.25 : 1)), 1);
        by[i].compose(a, q, b).multiply(m.compose(r.at, r.q, V(1, 1, 1)).invert());
      });
      const ends = foot.map((f, i) => f.clone().applyMatrix4(by[Math.floor(i / 4)]));
      w.shift((it, _f, out) => { const i = ringOf(it); if (it.group !== 'motors') { out.copy(by[i]); return; } const j = motors.indexOf(it), f = foot[j]; span(f, V(f.x, 23.6, f.z), ends[j], V(f.x, 23.6, f.z), out); });
      was = true; engine.moved();
    },
    mix() { if (k <= 0.13) return; const x = h.show.mixer, live = h.show.voices.voices.some((v) => !v.releasing), f = 1 - (live ? 0.45 : 0.9) * smoothstep(0.13, 0.8, k); calm = drift(calm, f, h.dt, 1.5); for (let i = 0; i < x.level.length; i++) x.level[i] *= calm; },
    pose() {
      if (k <= 0.13) return;
      const cols = tones(h.show.ambience), s = smoothstep(0.55, 1, k), { extra } = engine, m1 = by[1], m2 = by[2], r1 = RINGS[1], r2 = RINGS[2], on = (r: (typeof RINGS)[number], t: number, g: number, o: THREE.Vector3) => o.set(Math.cos(t) * r.r * g, r.y + Math.sin(t) * r.r * g * Math.sin(r.tilt), r.z + Math.sin(t) * r.r * g * Math.cos(r.tilt));
      if (s <= 0) return;
      // Threads of light between the two inner rings.
      for (let i = 0; i < FIBRES; i++) {
        const t = ((i + 0.4 * hash(i, 3)) / FIBRES) * Math.PI * 2; on(r2, t, 0.98, a).applyMatrix4(m2); on(r1, t + 0.05 * Math.sin(i * 2.3), 0.95, b).applyMatrix4(m1); b.sub(a); const len = b.length(), c = cols[Math.floor(hash(i, 8) * cols.length)], g = (900 + 1900 * hash(i, 5)) * s * (0.82 + 0.18 * Math.sin(h.time * 0.9 + i)) * (0.35 + 0.65 * lid); b.divideScalar(len);
        extra.beams.push([a.x, a.y, a.z, b.x, b.y, b.z, c[0] * g + g * 0.12, c[1] * g + g * 0.12, c[2] * g + g * 0.12, 0.022, len * (0.72 + 0.28 * hash(i, 6)), 0.5]);
      }
      a.copy(MID).applyAxisAngle(V(0, 1, 0), 0); n.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); extra.lamps.push({ x: a.x + n.x * 3, y: a.y + n.y * 3, z: a.z + n.z * 3, radius: 3, r: 26 * s * cols[0][0], g: 26 * s * cols[0][1], b: 26 * s * cols[0][2] });
      // One wet point of light, high on one side, where an eye has it.
      on(r2, 0.9, 0.62, a).applyMatrix4(m2); extra.flares.push([a.x + n.x, a.y + n.y, a.z + n.z, 1.3 * s * lid, 1.4 * s * lid, 1.6 * s * lid, 0.8]);
    },
  };
}
