import * as THREE from 'three';
import { hash } from '../core/math';
import { WATER } from '../stages/lagoon';
import type { Here, Secret } from './index';
import { V, clamp, smoothstep } from './kit';
import { WADER_FRAG, WADER_VERT, wader } from './wader';

/** Seconds the flock is in the air, and how late the last one is. */
export const FLIGHT = 74, LATE = 3.6;
const FLOCK: [number, number, number, number][] = [[-47, 41, 20, 8], [-50, -14, 14, 7]];
const LOOP: [number, number, number][] = [[-50, 5, 2], [-47, 14, -24], [-26, 27, -46], [14, 34, -50], [56, 32, -34], [92, 28, 8], [84, 26, 58], [28, 25, 88], [-34, 21, 80], [-76, 12, 62]];
const WAY = FLOCK.map(([x, z], f) => new THREE.CatmullRomCurve3([V(x, WATER, z), V(x - 0.6, WATER + 0.1, z - 5), V(x - 1.5, WATER + 2.4, z - 15), ...LOOP.slice(f).map((p) => V(...p)), ...(f ? [V(-78, 7, 30), V(-64, 2.6, 4)] : []), V(x - 9, WATER + 0.7, z + (f ? 9 : 5)), V(x - 2, WATER, z + 1), V(x, WATER, z)], false, 'centripetal'));

export function make(h: Here): Secret {
  const { engine } = h.show, N = FLOCK.reduce((n, f) => n + f[2], 0), geo = wader(), state = new Float32Array(N * 4), birds = Array.from({ length: N }, (_, i) => { const f = i < FLOCK[0][2] ? 0 : 1, [x, z, , r] = FLOCK[f], a = hash(i, 1) * 6.283, q = Math.sqrt(hash(i, 2)) * r; return { f, home: V(x + Math.cos(a) * q * 1.5, WATER - 0.12, z + Math.sin(a) * q), yaw: 0.5 + 1.5 * (hash(i, 3) - 0.5) + (hash(i, 4) < 0.25 ? 3 : 0), size: 1.25 + 0.3 * hash(i, 5), wait: 0.15 + 1.5 * hash(i, 6), off: V((hash(i, 7) - 0.5) * 11, 2.6 * (hash(i, 8) - 0.5), (hash(i, 9) - 0.5) * 11), odd: hash(i, 10) }; });
  // The one that is always late stands a little apart and looks the other way.
  const last = 3; Object.assign(birds[last], { home: V(-37.5, WATER - 0.12, 38), yaw: 2.6, wait: 1.6 + LATE, size: 1.42 });
  geo.setAttribute('iM', new THREE.InstancedBufferAttribute(state, 4)); const mesh = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uSkyLight: engine.shared.uSkyLight, uSunDir: engine.shared.uSunDir, uSunCol: engine.shared.uSunCol, uShow: { value: V() } },
    vertexShader: WADER_VERT, fragmentShader: WADER_FRAG }), N);
  mesh.frustumCulled = false; mesh.renderOrder = 6; h.root.add(mesh);
  const m = new THREE.Matrix4(), e = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), s = V(), a = V(), b = V(), c = V(); let t = -1, cooled = 0, flap = birds.map((x) => x.odd * 9); void s;
  return {
    key(code, down) { if (down && code === 'Space' && t < 0 && cooled <= 0) { t = 0; h.memory.find('lagoon'); h.memory.set('flock', Date.now()); } },
    play() {
      cooled -= h.dt; if (t >= 0) { t += h.dt; if (t > FLIGHT + LATE + 3) { t = -1; cooled = 25; } }
      const beat = h.show.clock.beat, live = h.idle < 20 || h.show.voices.voices.length > 0, sh = (mesh.material as THREE.ShaderMaterial).uniforms.uShow.value as THREE.Vector3, g = 0.05 + 0.32 * h.show.mixer.energy * h.show.mixer.gate; sh.set(g, g * 0.62, g * 0.72);
      birds.forEach((x, i) => {
        const L = i === last ? FLIGHT - 2 : FLIGHT, u = t < 0 ? -1 : t - x.wait, go = u > 0 && u < L; let air = 0, open = 0, foot = 0; a.copy(x.home); let yaw = x.yaw, pitch = 0, roll = 0;
        if (!go) {
          // They change feet on the beat, the late one a little after everybody else.
          const slow = i === last ? 0.55 : 0.12 * x.odd, k = Math.floor((beat - slow) / 2), r = (beat - slow) / 2 - k, to = k % 2 ? 1 : -1, w = smoothstep(0, 0.16, r); foot = live ? to * (2 * w - 1) : x.odd < 0.5 ? 1 : -1;
          yaw += 0.12 * Math.sin(h.time * 0.3 + i * 2); if (t >= 0 && u <= 0 && i === last) yaw += 2.5 * smoothstep(-1.5, -0.3, u) * -1; if (live) a.y += 0.02 * Math.sin(beat * Math.PI + i);
        } else {
          const k = u / L, run = smoothstep(0, 0.045, k), home = smoothstep(1, 0.955, k), w = WAY[x.f], sp = k < 0.06 ? 0.5 * k * k / 0.06 : k > 0.94 ? 0.94 + (1 - 0.94) - 0.5 * (1 - k) ** 2 / 0.06 - 0 : (k - 0.03), n = clamp(k < 0.06 ? sp : k > 0.94 ? 1 - 0.5 * (1 - k) ** 2 / 0.06 : 0.03 + ((k - 0.06) / 0.88) * 0.94);
          w.getPointAt(n, b); w.getPointAt(Math.min(1, n + 0.006), c); const base = w.getPointAt(0, V()), join = smoothstep(0.02, 0.16, k) * smoothstep(0.99, 0.86, k); a.copy(x.home).sub(base).multiplyScalar(1 - join).add(b).addScaledVector(x.off, join * (i === last ? 0.2 : 1)); if (i === last) a.y -= 1.2 * join;
          c.sub(b); const lift = smoothstep(0.035, 0.075, k) * smoothstep(0.985, 0.94, k); yaw = Math.atan2(c.x, c.z); if (k < 0.03) yaw = x.yaw + Math.atan2(Math.sin(yaw - x.yaw), Math.cos(yaw - x.yaw)) * smoothstep(0, 0.02, k); pitch = -Math.atan2(c.y, Math.hypot(c.x, c.z)) * 0.7 * lift; roll = 0.12 * Math.sin(h.time * 0.5 + i);
          air = lift; open = smoothstep(0.004, 0.014, k) * smoothstep(0.998, 0.985, k); a.y += 0.25 * Math.sin(flap[i]) * 0.3 * air + (0.5 - 0.2 * run) * 0;
          // Heavy birds: quick strokes to get up, long ones once they are high. The late one works harder.
          const hard = Math.max(1 - smoothstep(0.1, 0.24, k), smoothstep(0.93, 0.97, k)); flap[i] += h.dt * (i === last ? 1.3 : 1) * (9 + 7 * hard + 1.5 * x.odd); air = Math.max(air, open * 0.02 * home); foot = 0;
        }
        q.setFromEuler(e.set(pitch, yaw, roll * air)); b.set(x.size, x.size, x.size); mesh.setMatrixAt(i, m.compose(a, q, b)); state.set([air, flap[i], foot, open], i * 4);
      });
      mesh.instanceMatrix.needsUpdate = true; geo.getAttribute('iM').needsUpdate = true;
    },
  };
}
