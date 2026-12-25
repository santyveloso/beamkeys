import * as THREE from 'three';
import { SPOTS } from '../atlas/land';
import type { Here, Secret } from './index';
import { Drone, smoothstep } from './kit';

/** Seconds of nobody doing anything. */
export const WAIT = 60;
const DOTS = 22, BEES = 5, S = SPOTS.lattice, F = SPOTS.paperbark;
/** Where the flower is, seen from here on the map. The hall lies on the map the way you stand in it. */
export const WAY = Math.atan2(F.x - S.x, F.z - S.z), RUN = 5 + Math.hypot(F.x - S.x, F.z - S.z) * 0.09;
const MID = [0.4, 8], BACK = 3.4;
/** A straight run with a shake in it, then around to the start, right and left in turn. `t` in rounds. */
export function dance(t: number): [number, number, number] {
  const n = Math.floor(t), f = t - n, s = n % 2 ? 1 : -1, sin = Math.sin(WAY), cos = Math.cos(WAY); let u: number, v: number, w = 0;
  if (f < 0.52) { const k = f / 0.52; u = (k - 0.5) * RUN; w = smoothstep(0, 0.08, k) * smoothstep(1, 0.92, k); v = 0.55 * w * Math.sin(k * 46); }
  else { const a = ((f - 0.52) / 0.48) * Math.PI; u = Math.cos(a) * RUN * 0.5; v = s * Math.sin(a) * BACK; }
  return [MID[0] + sin * u + cos * v, MID[1] + cos * u - sin * v, w];
}

export function make(h: Here): Secret {
  const { engine } = h.show, tape = engine.world.tape!, dots = Array.from({ length: DOTS + BEES }, () => new THREE.Vector4());
  const g = new THREE.BufferGeometry(); g.setAttribute('position', tape.geometry.getAttribute('position')); g.setIndex(tape.geometry.index);
  const mat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uDots: { value: dots }, uK: { value: 0 } },
    vertexShader: `uniform vec4 uDots[${DOTS + BEES}]; uniform float uK; varying vec3 vC; void main() { vec3 at = instanceMatrix[3].xyz; float l = 0.0, core = 0.0; for (int i = 0; i < ${DOTS + BEES}; i++) { vec2 d = at.xz - uDots[i].xy; float e = uDots[i].z * exp(-dot(d, d) * uDots[i].w); l += e; if (i < 2) core += e; } vC = (vec3(1.0, 0.42, 0.05) * l + vec3(1.0, 0.82, 0.5) * core * 1.2) * uK * 5.0; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position * vec3(1.0, 1.25, 1.12), 1.0); }`,
    fragmentShader: 'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.0); }',
  });
  const lines = new THREE.InstancedMesh(g, mat, tape.count); lines.instanceMatrix = tape.instanceMatrix; lines.frustumCulled = false; lines.visible = false; lines.renderOrder = 4; h.root.add(lines);
  const hum = new Drone(h.sound, [1, 1.01, 2.02], 'sawtooth'); let still = 0, k = 0, t = 0, px = 0, pz = 0;
  return {
    play() {
      const w = h.walker, moved = h.walking && w ? Math.hypot(w.x - px, w.z - pz) > 0.02 * h.dt * 60 : false; if (w) { px = w.x; pz = w.z; }
      // Standing still counts, walking under it once it has begun does not disturb it.
      still = h.show.voices.voices.some((v) => !v.releasing) || h.show.isBlackout ? 0 : k > 0.5 || !moved ? still + h.dt : Math.max(0, still - h.dt * 2);
      const on = still > WAIT; k = on ? Math.min(1, k + h.dt / 5) : Math.max(0, k - h.dt / 1.6); lines.visible = k > 0; if (k <= 0) { t = 0; hum.set(0, 180); return; }
      t += h.dt / 6.4; if (t > 3) h.memory.find('lattice');
      const [, , shake] = dance(t);
      for (let i = 0; i < DOTS; i++) { const [x, z] = dance(Math.max(0, t - i * 0.02)); dots[i].set(x, z, (i < 2 ? 1 : 0.62) * (1 - i / DOTS) ** 1.3, i < 2 ? 1.2 : 0.8 + 0.06 * i); }
      // Others crowd in around it and are drawn along.
      for (let i = 0; i < BEES; i++) { const [x, z] = dance(Math.max(0, t - 0.07 - 0.05 * i)), a = i * 2.4 + h.time * (0.5 + 0.1 * i); dots[DOTS + i].set(x + Math.sin(a) * (1.8 + 0.3 * i), z + Math.cos(a) * (1.8 + 0.3 * i), 0.3, 2.2); }
      mat.uniforms.uK.value = smoothstep(0, 1, k); hum.set(k * (0.03 + 0.06 * shake), 190 + 34 * shake, 500 + 700 * shake);
    },
    mix() { if (k > 0) { const m = h.show.mixer, q = 1 - 0.93 * smoothstep(0, 1, k); m.gate *= q; for (let i = 0; i < m.level.length; i++) m.level[i] *= q; } },
    pose() { if (k > 0) { const [x, z, s] = dance(t), q = (9 + 9 * s) * k; engine.extra.lamps.push({ x, y: 4.3, z, radius: 0.8, r: 4 * q, g: 1.8 * q, b: 0.3 * q }); } },
    dispose() { hum.stop(); lines.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(16), 16); mat.dispose(); },
  };
}
