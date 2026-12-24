import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash } from '../core/math';
import { WATER } from '../stages/lagoon';
import type { Here, Secret } from './index';
import { V, clamp, smoothstep } from './kit';

/** Seconds the flock is in the air, and how late the last one is. */
export const FLIGHT = 74, LATE = 3.6;
const FLOCK: [number, number, number, number][] = [[-47, 41, 20, 8], [-50, -14, 14, 7]];
const LOOP: [number, number, number][] = [[-50, 5, 2], [-47, 14, -24], [-26, 27, -46], [14, 34, -50], [56, 32, -34], [92, 28, 8], [84, 26, 58], [28, 25, 88], [-34, 21, 80], [-76, 12, 62]];
const WAY = FLOCK.map(([x, z], f) => new THREE.CatmullRomCurve3([V(x, WATER, z), V(x - 0.6, WATER + 0.1, z - 5), V(x - 1.5, WATER + 2.4, z - 15), ...LOOP.slice(f).map((p) => V(...p)), ...(f ? [V(-78, 7, 30), V(-64, 2.6, 4)] : []), V(x - 9, WATER + 0.7, z + (f ? 9 : 5)), V(x - 2, WATER, z + 1), V(x, WATER, z)], false, 'centripetal'));

/** One bird, a metre and a half tall, looking along +z. `aK`: which part moves; `aFar`: where the point is when it flies. */
function bird() {
  const parts: THREE.BufferGeometry[] = [], add = (g: THREE.BufferGeometry, k: number, c: number[], far?: (p: THREE.Vector3) => THREE.Vector3) => { const q = g.index ? g.toNonIndexed() : g, p = q.getAttribute('position'), n = p.count, K = new Float32Array(n).fill(k), C = new Float32Array(n * 3), F = new Float32Array(n * 3), v = V(); for (let i = 0; i < n; i++) { C.set(c, i * 3); v.fromBufferAttribute(p, i); (far ? far(v) : v).toArray(F, i * 3); } q.deleteAttribute('uv'); q.setAttribute('aK', new THREE.BufferAttribute(K, 1)); q.setAttribute('aC', new THREE.BufferAttribute(C, 3)); q.setAttribute('aFar', new THREE.BufferAttribute(F, 3)); q.computeVertexNormals(); parts.push(q); };
  const PINK = [0.98, 0.62, 0.6], PALE = [1, 0.76, 0.72], ROSE = [0.95, 0.42, 0.42], BLACK = [0.03, 0.025, 0.03], LEG = [0.85, 0.25, 0.32];
  const egg = new THREE.SphereGeometry(1, 12, 8).scale(0.15, 0.15, 0.29); { const p = egg.getAttribute('position'); for (let i = 0; i < p.count; i++) if (p.getZ(i) < 0) { const t = -p.getZ(i) / 0.29; p.setX(i, p.getX(i) * (1 - 0.45 * t)); p.setY(i, p.getY(i) * (1 - 0.4 * t) - 0.05 * t); } } add(egg.translate(0, 0.86, 0), 0, PINK);
  // The neck: an S at rest, a straight line in the air. Both are the same tube, point by point.
  const rest = new THREE.CatmullRomCurve3([V(0, 0.9, 0.2), V(0, 1.0, 0.36), V(0, 1.18, 0.33), V(0, 1.34, 0.24), V(0, 1.47, 0.29), V(0, 1.46, 0.38)]), away = new THREE.CatmullRomCurve3([V(0, 0.9, 0.2), V(0, 0.92, 0.42), V(0, 0.92, 0.62), V(0, 0.93, 0.8), V(0, 0.95, 0.98), V(0, 0.94, 1.07)]);
  const tube = (c: THREE.CatmullRomCurve3) => { const N = 16, R = 6, p: number[] = [], ix: number[] = [], a = V(), t = V(); for (let i = 0; i <= N; i++) { c.getPoint(i / N, a); c.getTangent(i / N, t); const r = 0.05 - 0.022 * (i / N); for (let j = 0; j < R; j++) { const w = (j / R) * Math.PI * 2; p.push(a.x + Math.cos(w) * r, a.y + Math.sin(w) * r * t.z, a.z - Math.sin(w) * r * t.y); } } for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { const o = i * R + j, q = i * R + ((j + 1) % R); ix.push(o, q, o + R, q, q + R, o + R); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); g.setIndex(ix); return g; };
  { const a = tube(rest).toNonIndexed(), b = tube(away).toNonIndexed().getAttribute('position'); let i = 0; add(a, 1, PALE, (v) => v.fromBufferAttribute(b, i++)); }
  const head = V(0, 1.45, 0.4), fly = V(0, 0.94, 1.1); add(new THREE.SphereGeometry(0.052, 8, 6).scale(0.8, 0.9, 1.25).translate(...head.toArray()), 1, PALE, (v) => v.sub(head).add(fly)); add(new THREE.ConeGeometry(0.032, 0.16, 6).rotateX(Math.PI * 0.72).translate(0, 1.39, 0.48), 1, BLACK, (v) => v.sub(head).applyAxisAngle(V(1, 0, 0), -0.5).add(fly));
  for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.013, 0.011, 0.82, 5).translate(s * 0.045, 0.41, -0.02), s < 0 ? 2 : 3, LEG); add(new THREE.BoxGeometry(0.05, 0.01, 0.1).translate(s * 0.045, 0.01, 0.02), s < 0 ? 2 : 3, LEG);
    // Wing in two halves: pink arm, black hand.
    const wing = (x0: number, x1: number, f0: number, f1: number, b0: number, b1: number, c: number[]) => { const g = new THREE.BufferGeometry(), p = [s * x0, 0.93, 0.13 - f0, s * x1, 0.93, 0.13 - f1, s * x1, 0.93, 0.13 - b1, s * x0, 0.93, 0.13 - b0]; g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(8), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); add(g, s < 0 ? 4 : 5, c); };
    wing(0.08, 0.42, 0, 0.0, 0.19, 0.17, ROSE); wing(0.08, 0.42, 0.19, 0.17, 0.29, 0.3, BLACK); wing(0.42, 0.62, 0, 0.03, 0.17, 0.12, ROSE); wing(0.42, 0.62, 0.17, 0.12, 0.3, 0.27, BLACK); wing(0.62, 0.8, 0.03, 0.09, 0.27, 0.2, BLACK); wing(0.8, 0.9, 0.09, 0.16, 0.2, 0.19, BLACK);
  }
  return mergeGeometries(parts, false)!;
}

export function make(h: Here): Secret {
  const { engine } = h.show, N = FLOCK.reduce((n, f) => n + f[2], 0), geo = bird(), state = new Float32Array(N * 4), birds = Array.from({ length: N }, (_, i) => { const f = i < FLOCK[0][2] ? 0 : 1, [x, z, , r] = FLOCK[f], a = hash(i, 1) * 6.283, q = Math.sqrt(hash(i, 2)) * r; return { f, home: V(x + Math.cos(a) * q * 1.5, WATER - 0.12, z + Math.sin(a) * q), yaw: 0.5 + 1.5 * (hash(i, 3) - 0.5) + (hash(i, 4) < 0.25 ? 3 : 0), size: 1.25 + 0.3 * hash(i, 5), wait: 0.15 + 1.5 * hash(i, 6), off: V((hash(i, 7) - 0.5) * 11, 2.6 * (hash(i, 8) - 0.5), (hash(i, 9) - 0.5) * 11), odd: hash(i, 10) }; });
  // The one that is always late stands a little apart and looks the other way.
  const last = 3; Object.assign(birds[last], { home: V(-37.5, WATER - 0.12, 38), yaw: 2.6, wait: 1.6 + LATE, size: 1.42 });
  geo.setAttribute('iM', new THREE.InstancedBufferAttribute(state, 4)); const mesh = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uSkyLight: engine.shared.uSkyLight, uSunDir: engine.shared.uSunDir, uSunCol: engine.shared.uSunCol, uShow: { value: V() } },
    vertexShader: /* glsl */ `
      attribute float aK; attribute vec3 aC, aFar; attribute vec4 iM; varying vec3 vC, vW;
      // iM: in the air 0..1, wing angle, which leg is up (-1..1), how far the wings are open.
      void main() {
        vec3 p = mix(position, aFar, iM.x); vC = aC; int k = int(aK + 0.5);
        if (k == 0 || k == 1) p.x += iM.z * 0.035;
        if (k == 2 || k == 3) {
          float up = max(0.0, k == 2 ? -iM.z : iM.z) * (1.0 - iM.x), back = 1.45 * iM.x, run = iM.x > 0.0 && iM.x < 1.0 ? sin(iM.y * 1.0 + (k == 2 ? 0.0 : 3.14)) * 0.6 * (1.0 - iM.x) : 0.0; float d = p.y - 0.82; d *= 1.0 - 0.42 * up; float a = back + run; p.y = 0.82 + d * cos(a); p.z += d * sin(a) - 0.12 * iM.x;
          // A lifted leg bends at the knee.
          p.z -= up * 0.16 * smoothstep(0.75, 0.4, position.y) * smoothstep(-0.1, 0.4, position.y);
        }
        if (k > 3) {
          float s = k == 4 ? -1.0 : 1.0, x = abs(p.x) - 0.08, arm = min(x, 0.34), hand = max(x - 0.34, 0.0), a = 0.95 * sin(iM.y) + 0.12, b = a + 0.75 * sin(iM.y - 0.9); vec3 o = vec3(s * (0.08 + arm * cos(a) + hand * cos(b)), 0.93 + arm * sin(a) + hand * sin(b), p.z);
          // Folded: along the back, black tips hidden.
          vec3 f = vec3(s * (0.135 + 0.02 * x), 0.93 - 0.34 * (0.13 - p.z) - 0.02, -0.02 - x * 0.36 + (p.z - 0.13) * 0.25); if (iM.w < 0.1) vC = vec3(0.97, 0.5, 0.5); p = mix(f, o, iM.w);
        }
        vec4 w = instanceMatrix * vec4(p, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: 'uniform vec3 uSkyLight, uSunDir, uSunCol, uShow; varying vec3 vC, vW; uniform float uClipY; void main() { vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); vec3 c = vC * vC * 0.85; vec3 l = uSkyLight * (0.75 + 0.35 * n.y) + uSunCol * (0.3 * max(dot(n, uSunDir), 0.0) + 0.1) + uShow; gl_FragColor = vec4(c * l, 1.0); }'.replace(' uniform float uClipY;', '') }), N);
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
