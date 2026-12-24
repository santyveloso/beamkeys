import * as THREE from 'three';
import { PIERCED, type Atlas } from '../atlas/atlas';
import { height } from '../atlas/land';
import { phaseOf } from '../core/daytime';
import type { Here, WorldSecret } from './index';
import { HOLES } from './board';
import { V, clamp, drift, smoothstep } from './kit';

/** Where it lies, how wide it is, and how high it goes when you pick it up. */
const REST = V(70.6, 0, 57), WIDE = 7.6, UP = 18;
function face() {
  const c = document.createElement('canvas'); c.width = 480; c.height = 700; const g = c.getContext('2d')!; g.scale(2, 2);
  const foil = g.createLinearGradient(0, 0, 228, 228); for (const [k, v] of [[0, '#ad6520'], [0.23, '#ffe99c'], [0.43, '#e9a23c'], [0.71, '#fff4b8'], [1, '#d08928']] as const) foil.addColorStop(k, v);
  g.beginPath(); g.roundRect(0, 0, 240, 350, 16); g.clip(); g.fillStyle = foil; g.fillRect(0, 0, 240, 350); g.strokeStyle = 'rgba(20,17,15,.5)'; g.lineWidth = 0.7; for (let i = 0; i < 36; i++) { g.beginPath(); g.ellipse(120, 111, 158, 38, (i * Math.PI) / 36, 0, Math.PI * 2); g.stroke(); }
  g.fillStyle = '#14110f'; g.fillRect(0, 0, 240, 55); g.fillRect(0, 151, 240, 117); for (let i = 0; i < 51; i++) g.fillRect(19 + i * 4, 291, 1 + (((i * 7) % 11) % 3), 29);
  g.fillStyle = foil; g.textAlign = 'center'; g.font = '800 21px system-ui, sans-serif'; g.fillText('Beamkeys', 120, 44); g.font = '900 96px system-ui, sans-serif'; g.fillText('VIP', 118, 231); g.strokeStyle = foil; g.lineWidth = 5; g.beginPath(); g.roundRect(2, 2, 236, 346, 15); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t;
}

export function make(_: Here): WorldSecret {
  let mesh: THREE.Mesh | null = null, on: Atlas | null = null, lift = 0, held = false, was = false, known = -1, glint = 0; const at = V(), want = V(), ray = V(), scr = V(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), X = V(), Y = V(), N = V(), eu = new THREE.Euler();
  const ground = Math.max(...[-4, 0, 4].flatMap((x) => [-6, 0, 6].map((z) => height(REST.x + x, REST.z + z)))) + 0.35;
  const build = (a: Atlas) => {
    const s = a.shared; mesh = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, (WIDE * 350) / 240), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uFace: { value: face() }, uHole: s.uHole, uAir: s.uAir, uKey: s.uKey, uLit: { value: 0 }, uGlint: { value: 0 } },
      vertexShader: 'varying vec2 vP; varying vec3 vN, vW; void main() { vP = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 p = modelMatrix * vec4(position, 1.0); vW = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: /* glsl */ `varying vec2 vP; varying vec3 vN, vW; uniform sampler2D uFace; uniform vec3 uHole[${PIERCED}], uAir, uKey; uniform float uLit, uGlint;
        void main() {
          vec2 c = (vP - 0.5) * vec2(240.0, 350.0), e = abs(c) - vec2(104.0, 159.0); float a = length(max(e, 0.0)) - 16.0; if (a > 0.0) discard;
          vec3 t = texture2D(uFace, vP).rgb; t *= t; vec3 v = normalize(cameraPosition - vW), n = vN * sign(dot(vN, v)); float sheen = exp(-pow((c.x + c.y * 0.35) / 34.0 - 6.0 + uGlint * 12.0, 2.0));
          vec3 o = t * (uAir * 5.0 + uKey * 0.9 * (0.35 + 0.65 * max(n.y, 0.0))) * (1.0 - 0.55 * uLit) + t * vec3(1.5, 1.2, 0.7) * sheen;
          // Light behind it comes through the holes and catches their rims.
          for (int i = 0; i < ${PIERCED}; i++) if (uHole[i].z > 0.0) { float d = length(c - uHole[i].xy); o = mix(o, vec3(0.004) + vec3(3.2, 2.7, 1.9) * uLit, smoothstep(5.0, 4.0, d)); o += vec3(1.0, 0.8, 0.5) * uLit * 0.3 * exp(-d * 0.16); }
          o += vec3(0.9, 0.7, 0.42) * uLit * smoothstep(-2.6, 0.0, a); gl_FragColor = vec4(o, 1.0);
        }` }));
    mesh.frustumCulled = false; mesh.renderOrder = 4; a.scene.add(mesh); at.copy(REST).setY(ground); on = a;
  };
  return {
    map(h, a) {
      if (!h.walker?.vip) return; if (!mesh || on !== a) build(a); const m = mesh!, s = a.shared, u = (m.material as THREE.ShaderMaterial).uniforms;
      if (known !== h.memory.count) { known = h.memory.count; HOLES.forEach((o, i) => (s.uHole.value as THREE.Vector3[])[i].set(o.x, o.y, h.memory.has(o.id) ? 4.1 : 0)); }
      // Under the pointer?
      scr.copy(at).project(a.camera); const dx = (scr.x - a.pointer.x) * a.camera.aspect, dy = scr.y + a.pointer.y, near = a.back < 0.05 && Math.hypot(dx, dy) < 0.16; if (a.grip && !was && near) held = true; was = a.grip; if (!a.grip || a.back > 0.05) held = false; if (held) a.over = null;
      const hour = h.show.engine.hour, night = hour === null ? 1 : phaseOf(hour).night; lift += ((held ? 1 : 0) - lift) * (1 - Math.exp(-h.dt * (held ? 2.6 : 2))); if (lift < 1e-3) lift = 0;
      // It hangs from the hand: the pointer leads, the card follows with its weight.
      if (held) { ray.set(a.pointer.x, -a.pointer.y, 0.5).unproject(a.camera).sub(a.camera.position).normalize(); want.copy(a.camera.position).addScaledVector(ray, (UP - a.camera.position.y) / ray.y); } else want.copy(REST).setY(ground + (near ? 1.1 : 0));
      const px = at.x, pz = at.z; at.set(drift(at.x, want.x, h.dt, held ? 0.9 : 1.6), drift(at.y, want.y, h.dt, held ? 1.3 : 1.7), drift(at.z, want.z, h.dt, held ? 0.9 : 1.6)); const vx = (at.x - px) / Math.max(h.dt, 1e-3), vz = (at.z - pz) / Math.max(h.dt, 1e-3);
      const k = smoothstep(0, 1, lift); qa.setFromEuler(eu.set(-Math.PI / 2, 0, 0.3)); qb.setFromEuler(eu.set(-1.22 + clamp(vz * 0.006, -0.3, 0.3), clamp(vx * 0.008, -0.4, 0.4), clamp(-vx * 0.006, -0.3, 0.3) + 0.03 * Math.sin(h.time * 0.9))); m.position.copy(at); m.quaternion.copy(qa).slerp(qb, k); m.updateMatrixWorld();
      glint += h.dt / (near && !held ? 1.6 : 9); if (glint > 1) glint -= 1; u.uGlint.value = clamp(glint * (near ? 1 : 5)); u.uLit.value = k * (0.25 + 0.75 * night);
      // The light stands above and behind it, so what the holes draw falls towards you, larger than the card.
      const w = s.uCard.value as THREE.Vector4; if (k < 0.02) { w.w = 0; return; }
      m.matrixWorld.extractBasis(X, Y, N); const p = 240 / WIDE; (s.uCardX.value as THREE.Vector3).copy(X).multiplyScalar(p); (s.uCardY.value as THREE.Vector3).copy(Y).multiplyScalar(p); w.set(at.x, at.y, at.z, k * (0.12 + 0.88 * night)); (s.uCardL.value as THREE.Vector3).set(at.x, at.y + 4, at.z - 1.5);
      if (k > 0.8 && night > 0.6 && h.memory.count > 0) h.memory.find('pass');
    },
  };
}
