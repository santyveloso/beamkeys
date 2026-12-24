/** What other places let loose, seen from above: something long that swims by at night, and birds with one behind. */
import * as THREE from 'three';
import type { Atlas } from '../atlas/atlas';
import { hash } from '../core/math';
import { phaseOf } from '../core/daytime';
import type { Here, WorldSecret } from './index';
import { V, smoothstep } from './kit';

const SWIM = 74, FLY = 46, BIRDS = 17;
const COAST = new THREE.CatmullRomCurve3([V(-82, 0.06, -104), V(-83, 0.06, -66), V(-86, 0.06, -34), V(-91, 0.06, -4), V(-97, 0.06, 32), V(-108, 0.06, 78)]);
const AIR = new THREE.CatmullRomCurve3([V(-118, 7, 40), V(-78, 13, 17), V(-34, 19, -8), V(16, 21, -14), V(66, 20, -34), V(118, 24, -78)]);

export function make(_: Here): WorldSecret {
  let on: Atlas | null = null, since = 0, whale: THREE.Mesh | null = null, flock: THREE.InstancedMesh | null = null, tw = -1, tb = -1; const at = V(), d = V(), side = V(), m = new THREE.Matrix4(), up = V(0, 1, 0), beat = { value: 0 }, big = V(1.45, 1.45, 1.45);
  return {
    map(h, a) {
      if (on !== a) { on = a; whale = flock = null; } if (h.show.atlas !== a) return; const w = h.memory.get('whale', 0), b = h.memory.get('flock', 0); if (!w && !b && tw < 0 && tb < 0) return;
      since = a.back > 0 ? 0 : since + h.dt; const hour = h.show.engine.hour, night = hour === null ? 1 : phaseOf(hour).night;
      if (w && tw < 0 && since > 5 && night > 0.7) tw = 0; if (b && tb < 0 && since > 3) tb = 0;
      if (tw >= 0) {
        if (!whale) { whale = new THREE.Mesh(new THREE.PlaneGeometry(70, 46).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uA: { value: 0 }, uAir: a.shared.uAir, uKey: a.shared.uKey }, vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: /* glsl */ `varying vec2 vP; uniform float uT, uA; uniform vec3 uAir, uKey;
            float fin(vec2 p, vec2 a, vec2 b, float r0, float r1) { vec2 d = b - a; float t = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0); return length(p - a - d * t) - mix(r0, r1, sqrt(t)); }
            void main() {
              // Head at +x. The whole back bends slowly, the tail most.
              float s = (13.5 - vP.x) / 27.0, bend = 1.5 * s * s * sin(uT * 0.75 - s * 2.6); vec2 p = vec2(vP.x, vP.y - bend); float q = clamp(s, 0.0, 1.0), wide = 3.1 * pow(q, 0.42) * pow(1.0 - q, 0.85) * 1.75 + 0.18; float a = abs(p.y) - wide; a = max(a, max(-s, s - 1.0) * 27.0);
              vec2 f = vec2(p.x, abs(p.y)); a = min(a, fin(f, vec2(5.2, 2.2), vec2(0.6, 6.6), 0.95, 0.3)); a = min(a, fin(f, vec2(-13.0, 0.0), vec2(-15.6, 3.7), 0.7, 0.22));
              float body = smoothstep(0.7, -0.7, a), wash = (0.6 * exp(-max(a, 0.0) * 0.6) * (0.6 + 0.4 * sin(a * 1.7 - uT * 1.1 + p.x * 0.4)) + 0.5 * exp(-max(a, 0.0) * 0.16) * (0.6 + 0.4 * sin(vP.y * 1.9 + sin(vP.x * 0.5 + uT * 0.4) * 1.6))) * (1.0 - body) * smoothstep(1.0, 0.55, length(vP / vec2(34.0, 22.0)));
              vec3 pale = uAir * 1.5 + uKey * 0.045; float al = max(body * 0.94, wash * 0.45) * uA; gl_FragColor = vec4(mix(pale, vec3(0.0006, 0.0012, 0.002), body), al);
            }` })); whale.frustumCulled = false; whale.renderOrder = 3; a.scene.add(whale); }
        tw += h.dt; const k = tw / SWIM, u = whale.material as THREE.ShaderMaterial; if (k >= 1) { tw = -1; since = 0; whale.visible = false; h.memory.set('whale', 0); } else { whale.visible = a.back === 0; COAST.getPointAt(k, at); COAST.getTangentAt(k, d); whale.position.copy(at); whale.rotation.y = Math.atan2(-d.z, d.x); u.uniforms.uT.value = tw; u.uniforms.uA.value = smoothstep(0, 0.06, k) * smoothstep(1, 0.94, k); }
      }
      if (tb >= 0) {
        if (!flock) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0.62, 0, 0, -0.55, 0, 0.12, -0.55, 0, -0.12, 0.2, 0, 0.05, -0.18, 0, 0.05, -0.12, 0, 1.15, 0.2, 0, -0.05, -0.12, 0, -1.15, -0.18, 0, -0.05], 3)); flock = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uT: beat, uAir: a.shared.uAir, uKey: a.shared.uKey }, vertexShader: 'uniform float uT; varying float vS; void main() { vec3 p = position; float f = sin(uT * 7.0 + instanceMatrix[3].x * 0.7 + float(gl_InstanceID) * 1.7); p.y += abs(p.z) * f * 0.62; vS = 0.75 + 0.25 * f * sign(p.z) + step(0.6, abs(p.z)) * -0.55; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(p, 1.0); }', fragmentShader: 'varying float vS; uniform vec3 uAir, uKey; void main() { gl_FragColor = vec4(vec3(0.95, 0.42, 0.42) * vS * (uAir * 4.0 + uKey * 1.5), 1.0); }' }), BIRDS); flock.frustumCulled = false; a.scene.add(flock); }
        tb += h.dt; beat.value = tb; if (tb > FLY + 9) { tb = -1; since = 0; flock.visible = false; h.memory.set('flock', 0); return; } flock.visible = a.back === 0;
        for (let i = 0; i < BIRDS; i++) { const late = i === BIRDS - 1, row = Math.ceil(i / 2), k = (tb - (late ? 6.4 : row * 0.42)) / FLY, s = late ? 0 : (i % 2 ? 1 : -1) * row * 1.7 + 0.3 * Math.sin(tb * 0.8 + i); if (k <= 0 || k >= 1) { flock.setMatrixAt(i, m.makeScale(0, 0, 0)); continue; } AIR.getPointAt(k, at); AIR.getTangentAt(k, d); side.crossVectors(d, up).normalize(); at.addScaledVector(side, s); at.y += 0.4 * Math.sin(tb * 0.9 + hash(i, 1) * 6); flock.setMatrixAt(i, m.makeBasis(d, up, side).scale(big).setPosition(at)); }
        flock.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
