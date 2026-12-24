import * as THREE from 'three';
import { FINISH, ModelBuilder } from '../render/builder';
import { HOOK } from '../stages/warehouse';
import type { Here, Secret } from './index';
import { Mirrors, V, tones } from './kit';

const R = 0.72, AT = V(HOOK[0], HOOK[1] - R - 0.14, HOOK[2]);

export function make(h: Here): Secret {
  const third = h.memory.has('shards') ? new Mirrors(620, R, h.show.engine.shared) : null, body = new THREE.Group();
  if (third) {
    third.ball();
    body.add(third.mesh, new THREE.Mesh(new ModelBuilder().add(new THREE.SphereGeometry(R * 0.965, 32, 20), FINISH.black).add(new THREE.CylinderGeometry(0.07, 0.09, 0.08, 14), FINISH.steel, [0, R + 0.02, 0]).add(new THREE.TorusGeometry(0.06, 0.012, 6, 14), FINISH.steel, [0, R + 0.1, 0]).build(), h.show.engine.world.material));
    body.position.copy(AT); h.root.add(body);
  }
  let spin = 0; const d = V();
  return {
    pose() {
      if (!third) return;
      spin += h.dt * 0.14; body.rotation.y = spin; body.updateMatrixWorld(true);
      const m = h.show.mixer; let top = 0; for (const l of m.level) if (l > top) top = l; top *= m.gate;
      third.light(h.show.ambience, 0.2 + top);
      if (top < 0.01) return;
      const cols = tones(h.show.ambience);
      for (let i = 0; i < 18; i++) { const y = 0.7 - (1.6 * (i + 0.5)) / 18, a = i * 2.39996 + spin, r = Math.sqrt(1 - y * y), c = cols[i % cols.length], g = 260 * top; d.set(Math.sin(a) * r, y, Math.cos(a) * r); h.show.engine.extra.beams.push([AT.x + d.x * R, AT.y + d.y * R, AT.z + d.z * R, d.x, d.y, d.z, c[0] * g, c[1] * g, c[2] * g, 0.0115, 0, 0.2]); }
    },
  };
}
