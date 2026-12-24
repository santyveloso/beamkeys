import * as THREE from 'three';
import { hash } from '../core/math';
import { FINISH, ModelBuilder } from '../render/builder';
import { HOUSE, VENUES } from '../stages';
import type { Here, Left, Secret } from './index';
import { Echo, V, smoothstep } from './kit';

/** Cups: where they stand. */
const CUPS: [number, number, number][] = [[2.62, 0.758, 2.86], [2.84, 0.758, 2.34], [2.6, 0.758, 0.62], [2.82, 0.758, 0.16], [0.92, 0.758, 2.64], [1.12, 0.758, 2.12], [-2.02, 1.13, -0.2], [-2.05, 1.13, -1.1], [-2.0, 1.13, -1.75]];
const DOOR = V(2.4, 0, -4.4), R = 0.058, HIT = 6;

/** Whatever is on downstairs can be read up here. */
export function make(h: Here): Secret {
  const left = h.memory.get<Left | null>('left:cellar', null), codes = (left?.codes ?? []).filter((c) => c.startsWith('Key')), { engine } = h.show, china = { c: [0.5, 0.47, 0.42] as [number, number, number], rough: 0.22, metal: 0 }, b = new ModelBuilder();
  for (const [x, y, z] of CUPS) {
    b.add(new THREE.LatheGeometry([[0, 0.004], [0.05, 0.004], [0.095, 0.014], [0.092, 0.017], [0.05, 0.008], [0, 0.008]].map(([p, q]) => new THREE.Vector2(p, q)), 28), china, [x, y, z]);
    b.add(new THREE.LatheGeometry([[0.03, 0.008], [0.034, 0.012], [0.056, 0.036], [0.0655, 0.066], [0.0625, 0.066], [0.053, 0.037], [0.03, 0.014]].map(([p, q]) => new THREE.Vector2(p, q)), 28), china, [x, y, z]).add(new THREE.TorusGeometry(0.019, 0.0045, 6, 14), china, [x + 0.075, y + 0.042, z], [0, 0, 0]);
  }
  h.root.add(new THREE.Mesh(b.build(), engine.world.material));
  // Coffee: a dark disc that shows the nearest bulb, and every ring that crosses it.
  const hits = Array.from({ length: HIT }, () => new THREE.Vector2(99, 0)), mat = new THREE.ShaderMaterial({
    uniforms: { uHit: { value: hits }, uBuzz: { value: new THREE.Vector2() } },
    vertexShader: 'attribute vec3 aLamp; varying vec3 vW, vL; varying vec2 vP; void main() { vec4 p = instanceMatrix * vec4(position, 1.0); vW = p.xyz; vL = aLamp; vP = position.xz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* glsl */ `
      uniform vec2 uHit[${HIT}]; uniform vec2 uBuzz; varying vec3 vW, vL; varying vec2 vP;
      void main() {
        float r = length(vP), s = 0.0; vec2 o = vP / max(r, 1e-3);
        // Rings run in from the rim and out again through the middle.
        for (int i = 0; i < ${HIT}; i++) { float t = uHit[i].x; if (t > 2.4) continue; float e = uHit[i].y * exp(-t * 1.7) * smoothstep(0.0, 0.05, t); float a = r - 1.0 + t * 0.9, q = r - t * 0.9 + 1.0; s += e * (cos(a * 17.0) * exp(-a * a * 14.0) + 0.7 * cos(q * 17.0) * exp(-q * q * 14.0)) * smoothstep(0.0, 0.2, r); }
        s += uBuzz.y * 0.5 * cos(r * 30.0) * sin(uBuzz.x * 60.0) * smoothstep(0.35, 1.0, r);
        vec3 N = normalize(vec3(o.x * s * 0.34, 1.0, o.y * s * 0.34)), V = normalize(cameraPosition - vW), H = reflect(-V, N), L = normalize(vL - vW);
        float fr = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 5.0), crema = smoothstep(0.78, 0.97, r + 0.05 * sin(atan(vP.y, vP.x) * 5.0));
        vec3 c = mix(vec3(0.012, 0.005, 0.0025), vec3(0.16, 0.08, 0.03), crema) * (0.85 + 0.15 * s);
        c += vec3(1.0, 0.58, 0.24) * (fr * (0.5 + 2.2 * max(s, 0.0)) * 0.5 + pow(max(dot(H, L), 0.0), 220.0) * 6.0 + pow(max(dot(H, L), 0.0), 14.0) * 0.12) + vec3(1.0, 0.05, 0.02) * fr * abs(s) * 0.8;
        gl_FragColor = vec4(c, 1.0);
      }` });
  const disc = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), coffee = new THREE.InstancedMesh(disc, mat, CUPS.length), m = new THREE.Matrix4(), lamps = [[-2.3, -3], [-2.3, -1.7], [-2.3, -0.4], [2.7, 2.6], [2.7, 0.4], [1, 2.4]];
  disc.setAttribute('aLamp', new THREE.InstancedBufferAttribute(Float32Array.from(CUPS.flatMap(([x, , z]) => { const l = lamps.reduce((p, q) => (Math.hypot(q[0] - x, q[1] - z) < Math.hypot(p[0] - x, p[1] - z) ? q : p)); return [l[0], 2.15, l[1]]; })), 3));
  CUPS.forEach(([x, y, z], i) => coffee.setMatrixAt(i, m.makeScale(R, 1, R).setPosition(x, y + 0.054, z))); coffee.frustumCulled = false; h.root.add(coffee);
  // Spoons on the saucers. They all come round to the same door.
  const spoon = new ModelBuilder().add(new THREE.SphereGeometry(1, 12, 8), FINISH.steel, [0, 0, -0.068], [0, 0, 0], [0.0105, 0.0035, 0.017]).tube([0, 0.001, -0.055], [0, 0.006, 0.05], 0.0022, FINISH.steel, 6).build(), spoons = new THREE.InstancedMesh(spoon, engine.world.material, CUPS.length);
  spoons.frustumCulled = false; h.root.add(spoons);
  const rest = CUPS.map((_, i) => hash(i, 3) * 6.28), aim = CUPS.map(([x, , z]) => Math.atan2(-(DOOR.x - x), -(DOOR.z - z))), q = new THREE.Quaternion(), p = V(), one = V(1.25, 1.25, 1.25), UP = V(0, 1, 0), RIGHT = V(1, 0, 0), q2 = new THREE.Quaternion();
  const lay = (k: number, buzz: number) => { CUPS.forEach(([x, y, z], i) => { const d = Math.atan2(Math.sin(aim[i] - rest[i]), Math.cos(aim[i] - rest[i])), a = rest[i] + d * smoothstep(0, 1, Math.min(1, Math.max(0, k * 1.5 - 0.5 * hash(i, 9)))) + buzz * 0.05 * Math.sin(h.time * 74 + i); p.set(x - Math.cos(a) * 0.076, y + 0.021, z + Math.sin(a) * 0.076); spoons.setMatrixAt(i, m.compose(p, q.setFromAxisAngle(UP, a).multiply(q2.setFromAxisAngle(RIGHT, buzz * 0.05 * Math.abs(Math.sin(h.time * 61 + i * 2)))), one)); }); spoons.instanceMatrix.needsUpdate = true; };
  lay(0, 0);
  if (!codes.length) return {};
  const items = VENUES.cellar.build().items, rig = new Echo(h, items, { ...VENUES.cellar.rig }, codes); let beat = Math.floor(h.show.clock.beat), next = 0, turn = 0, level = 0, buzz = 0;
  return {
    pose() {
      rig.update(h, HOUSE.cellar);
      let sum = 0; for (const l of rig.mixer.level) sum += l; const now = sum / rig.mixer.level.length, jump = now - level; level += jump * Math.min(1, h.dt * 9);
      const b0 = Math.floor(h.show.clock.beat), strong = 0.55 + Math.min(0.6, codes.length * 0.14);
      for (const v of hits) v.x += h.dt;
      // The kick comes through the floor on every beat; the light keys add their own.
      if (b0 !== beat || (jump > 0.12 && hits[(next + HIT - 1) % HIT].x > 0.18)) { hits[next].set(0, b0 !== beat ? strong * (b0 % 4 ? 0.7 : 1) : 0.45); next = (next + 1) % HIT; buzz = 1; beat = b0; }
      buzz *= Math.exp(-h.dt * 3.4); (mat.uniforms.uBuzz.value as THREE.Vector2).set(h.time, 0.12 * buzz);
      turn = Math.min(1, turn + h.dt / 9); lay(turn, buzz * turn);
      const g = 0.4 + 5 * level + 2.2 * buzz; engine.extra.lamps.push({ x: DOOR.x, y: 0.1, z: DOOR.z + 0.34, radius: 0.14, r: 1.5 * g, g: 0.06 * g, b: 0.04 * g });
      if (turn === 1) h.memory.find('cafe');
    },
  };
}
