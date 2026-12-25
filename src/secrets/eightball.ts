import * as THREE from 'three';
import { FINISH, ModelBuilder } from '../render/builder';
import type { Here, Secret } from './index';
import { V, clamp, drift, smoothstep } from './kit';

const AT = V(0.6, 9.6, 49), R = 1.15, LONG = 11;
export type Answer = 'yes' | 'no' | 'maybe';
/** The same keys on the same day always get the same answer. */
export function answer(codes: readonly string[], day: string): Answer { let n = 2166136261; for (const c of [...codes].sort().join() + day) n = Math.imul(n ^ c.charCodeAt(0), 16777619); n ^= n >>> 13; n = Math.imul(n, 1540483477); return (['yes', 'no', 'maybe'] as const)[((n ^ (n >>> 15)) >>> 0) % 3]; }
/** Metres the canopy moves at (x across -1..1, z along 0..1), t seconds into the answer. */
export function gesture(a: Answer, x: number, z: number, t: number): number {
  const on = smoothstep(0, 1.6, t) * smoothstep(LONG, LONG - 2.5, t);
  // Yes nods over the crowd, no rolls from side to side, and maybe lifts both shoulders and lets them fall.
  if (a === 'yes') return on * (z * 1.7 - 0.25) * -3.1 * Math.max(-0.45, Math.sin((t - 0.6) * 1.95));
  if (a === 'no') return on * x * 4.2 * Math.sin((t - 0.6) * 1.95);
  return smoothstep(0.8, 3.4, t) * smoothstep(8.2, 5.6, t) * (6.4 * x * x - 2.4);
}

export function make(h: Here): Secret {
  const { engine } = h.show, fabric = engine.fabric, look = V(), to = V(); if (!fabric) return {};
  const skin = new THREE.ShaderMaterial({ uniforms: { uSkyLight: engine.shared.uSkyLight, uK: { value: 0 } },
    vertexShader: 'varying vec3 vN, vW; varying vec2 vUv; void main() { vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 p = modelMatrix * vec4(position, 1.0); vW = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `uniform vec3 uSkyLight; uniform float uK; varying vec3 vN, vW; varying vec2 vUv; void main() { vec3 N = normalize(vN), V = normalize(cameraPosition - vW), Q = reflect(-V, N); float f = max(dot(N, V), 0.0), seam = abs(fract(vUv.x * 8.0) - 0.5) * 2.0;
      float up = smoothstep(-0.1, 0.9, Q.y); vec3 c = vec3(0.004) + (uSkyLight * 0.5 + 0.02) * (0.03 + 0.5 * pow(1.0 - f, 4.0)) * (0.3 + up) * (1.0 - 0.4 * smoothstep(0.96, 0.99, seam));
      // Stage lights far away, as small bright windows on the black skin.
      float bars = smoothstep(0.8, 0.95, cos(atan(Q.x, -Q.z) * 26.0)) * smoothstep(0.5, 0.2, abs(atan(Q.x, -Q.z))) * smoothstep(0.05, 0.02, abs(Q.y - 0.22)); c += vec3(1.0, 0.72, 0.5) * (bars * 0.9 + 1.6 * pow(max(dot(Q, normalize(vec3(-0.4, 0.8, -0.45))), 0.0), 90.0)) + vec3(0.012, 0.02, 0.07) * uK * pow(f, 6.0); gl_FragColor = vec4(c, 1.0); }` });
  const ball = new THREE.Group(), string = new ModelBuilder().tube([0, 0, 0], [0, 1, 0], 0.012, FINISH.black, 5).build(), line = new THREE.Mesh(string, engine.world.material), weight = new THREE.Mesh(new ModelBuilder().box(0.34, 0.3, 0.34, FINISH.black, [AT.x, 0.15, AT.z]).build(), engine.world.material);
  ball.add(new THREE.Mesh(new THREE.SphereGeometry(R, 48, 32).scale(1, 1.08, 1), skin), new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.16, 10).translate(0, -R * 1.08 - 0.04, 0), skin)); h.root.add(ball, line, weight);
  let said: Answer | null = null, t = 0, soft = 1;
  fabric.grip = (d, _i, _c, _r, p) => { if (said && d.row !== undefined && d.dye === undefined) { const y = d.at(_c, _r)[1], calm = smoothstep(-1.2, 1, t) * smoothstep(LONG, LONG - 2.5, t); p[1] = y + (p[1] - y) * (1 - 0.88 * calm) + gesture(said, clamp(p[0] / 24, -1, 1), clamp((p[2] - 3) / 44), t); } };
  return {
    key(code, down) {
      if (!down || code !== 'Space' || said) return;
      const cam = engine.rig.camera; cam.getWorldDirection(look); to.copy(AT).sub(cam.position).normalize(); if (look.dot(to) < 0.975) return;
      const now = new Date(), codes = h.show.voices.voices.filter((v) => v.source === 'live' && !v.releasing && v.code !== 'Space').map((v) => v.code); said = answer([...new Set(codes)], `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`); t = -1.4; h.memory.set('asked', said); h.memory.find('eightball');
    },
    play() { if (said) { t += h.dt; if (t > LONG) said = null; } soft = drift(soft, said && t > 0 ? 0.12 : 1, h.dt, 1.4); },
    mix() { if (soft < 0.995) { const m = h.show.mixer; for (let i = 0; i < m.level.length; i++) m.level[i] *= soft; } },
    pose() {
      const T = h.time, sx = 0.5 * Math.sin(T * 0.41) + 0.25 * Math.sin(T * 0.97 + 1), sz = 0.4 * Math.sin(T * 0.33 + 2), y = AT.y + 0.12 * Math.sin(T * 0.6); ball.position.set(AT.x + sx, y, AT.z + sz); ball.rotation.set(-sz * 0.12, Math.sin(T * 0.17) * 0.8, sx * 0.12);
      const len = Math.hypot(sx, y - R * 1.15 - 0.3, sz); line.position.set(AT.x, 0.3, AT.z); line.quaternion.setFromUnitVectors(V(0, 1, 0), V(sx, y - R * 1.15 - 0.3, sz).normalize()); line.scale.set(1, len, 1);
      const k = said ? smoothstep(-1.4, 0.5, t) * smoothstep(LONG, LONG - 2, t) : 0; skin.uniforms.uK.value = k;
      // While it thinks, only the cloth is lit.
      if (k > 0.01) for (const [x, z] of [[-13, 14], [13, 14], [0, 26], [-15, 38], [15, 38]]) engine.extra.lamps.push({ x, y: 8.4, z, radius: 3, r: 46 * k, g: 40 * k, b: 52 * k });
    },
    dispose() { fabric.grip = null; },
  };
}
