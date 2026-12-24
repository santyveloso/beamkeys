/**
 * "Helix": a ladder of light wound around an invisible cylinder. It runs in from the right, turns around at the left end
 * and runs back half a turn apart, so the two strands cross like a double helix. Based on concept images supplied by the project owner.
 */
import * as THREE from 'three';
import type { Vec3 } from '../core/types';
import { FINISH } from '../render/builder';
import type { Decor, Venue } from './index';
import { FLOOR, StageKit, alongTruss, eulerOf } from './kit';

export const HEIGHT = 32, CY = 11.9, RY = 4.9, RZ = 6.2, RQ = 5.4, HALF = 18, SPAN = 9.6, WIDE = 1.65;
// The ribbon is drawn on the cylinder unrolled flat: x along it, q = angle × radius around it. Bends stay smooth and the width stays even.
const flat = (() => {
  const p: THREE.Vector3[] = [], th = (x: number) => 0.55 + ((x + HALF) / (2 * HALF)) * SPAN;
  for (let x = HALF + 1; x > -HALF + 1; x -= 2.4) p.push(new THREE.Vector3(x, th(x) * RQ, 0));
  p.push(new THREE.Vector3(-HALF - 3.4, (th(-HALF) + 0.75) * RQ, 0), new THREE.Vector3(-HALF - 4.4, (th(-HALF) + Math.PI / 2) * RQ, 0), new THREE.Vector3(-HALF - 2.4, (th(-HALF) + 2.6) * RQ, 0));
  for (let x = -HALF + 1.8; x < HALF + 2.4; x += 2.4) p.push(new THREE.Vector3(x, (th(x) + Math.PI) * RQ, 0));
  const c = new THREE.CatmullRomCurve3(p, false, 'centripetal'); c.arcLengthDivisions = 900; return c;
})();
const LENGTH = flat.getLength();
/** Point of the ribbon: s along it (0..1), e across it (-1 and 1 are the rails), lift away from the cylinder, turn around its axis. */
export const at = (s: number, e: number, lift = 0, turn = 0) => {
  const p = flat.getPointAt(Math.min(1, Math.max(0, s))), t = flat.getTangentAt(Math.min(1, Math.max(0, s))), x = p.x - t.y * e * WIDE, a = (p.y + t.x * e * WIDE) / RQ + turn;
  return new THREE.Vector3(x, CY + Math.cos(a) * (RY + lift), Math.sin(a) * (RZ + lift));
};
export const RUNGS = Math.round(LENGTH / 0.3);

function decor({ b }: Decor) {
  // Motor chains from the crests to the roof, with a shackle on each rail.
  for (let i = 0; i < 130; i++) {
    const s = i / 130; for (const e of [-1, 1]) {
      const h = at(s, e).y; if (h < at(s - 1 / 130, e).y || h <= at(s + 1 / 130, e).y || h < CY + 2) continue;
      const p = at(s, e, 0.3), T: Vec3 = [p.x, HEIGHT - 0.4, p.z]; b.tube([p.x, p.y + 0.9, p.z], T, 0.022, FINISH.steel, 5).box(0.3, 0.44, 0.3, FINISH.black, [p.x, p.y + 1.1, p.z]);
      for (const d of [-0.45, 0.45]) b.tube([p.x + d, p.y - 0.1, p.z], [p.x, p.y + 0.9, p.z], 0.016, FINISH.steel, 5);
    }
  }
}

export const helix: Venue = {
  id: 'helix', en: 'Helix', pt: 'Hélice',
  rig: { cx: 0, cy: 11, cz: 0, floor: 1, halfWidth: 22, rest: 0.7 },
  crowd: [{ x0: -34, x1: 34, z0: -22, z1: 34, gap: 0.84, y: 0, face: [0, 0] }],
  cameras: {
    crowd: { pos: [-3, 2.6, 30.5], look: [0, 9.8, 0], fov: 66 }, wide: { pos: [-24, 5.2, 24], look: [1, 11, -1], fov: 68 },
    drone: { pos: [2, 24, 36], look: [0, 9.4, 0], fov: 60 }, stage: { pos: [0.4, 3.6, -5.6], look: [-0.5, 9.6, 5], fov: 92 },
  },
  mirror: { y: 1, rect: [-4.5, -4.5, 4.5, 4.5], wet: 0.8 },
  ground: 'floor', room: { half: 40, height: HEIGHT, back: -34, front: 44, style: 'plain', wall: [0.032, 0.034, 0.042], wallRough: 6.72 }, bounce: 1.35, floorRough: 6.28, haze: 0.07, fog: 0.0045, bounds: [-44, -38, 44, 48],
  tubes: Array.from({ length: RUNGS }, (_, i) => { const s = (i + 0.5) / RUNGS, a = at(s, -0.86), c = at(s, 0.86); return { a: a.toArray() as Vec3, b: c.toArray() as Vec3, t: (i / RUNGS) * 7, gain: Math.floor(i / 7) % 3 === 1 ? 5 : 2.8 }; }),
  decor,
  build() {
    const k = new StageKit(), N = 46, pos = new THREE.Vector3(), quat = new THREE.Quaternion();
    k.add('deck', 'deck', [0, 0.5, 0], { s: [9, 1, 9] }); k.add('booth', 'booth', [0, 1, 0.6], { s: [0.85, 1, 1] });
    const rails = [-1, 1].map((e) => Array.from({ length: N }, (_, i) => {
      const a = at(i / N, e), c = at((i + 1) / N, e), m = at((i + 0.5) / N, e), chord = a.clone().add(c).multiplyScalar(0.5), out = m.clone().sub(chord), len = a.distanceTo(c);
      if (out.length() < 0.004) out.set(0, 1, 0);
      return k.truss('rails', a.toArray() as Vec3, c.toArray() as Vec3, { width: 0.42, bend: out.length() > 0.9 ? 0 : (4 * Math.atan2(2 * out.length(), len) * 180) / Math.PI, bulge: out.toArray() as Vec3 });
    }));
    // Heads hang under both rails. Each strand sweeps its light the way it travels, so the beams cross above the crowd.
    let n = 0;
    rails.forEach((r, e) => r.forEach((t, i) => {
      if ((i + e) % 2) return;
      alongTruss(t, 0.5, pos, quat); const back = i > N / 2, kind = n++ % 3 === 2 ? 'spot' : 'beam', out = Math.atan2(pos.x * 0.2 + (back ? 5 : -5), pos.z > 0 ? 5 : -5);
      k.add(kind, back ? 'strand-b' : 'strand-a', [pos.x, pos.y - 0.34, pos.z], { aim: [(out * 180) / Math.PI, -68 + 12 * Math.sin(i * 1.3)] });
    }));
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2, x = Math.sin(a), z = Math.cos(a), yaw = (a * 180) / Math.PI, r: Vec3 = eulerOf(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a));
      k.add('laser', 'lasers', [x * 4.9, 1.1, z * 4.9], { aim: [yaw, 15] }); k.add('blinder', 'blinders', [x * 5.4, 1.8, z * 5.4], { aim: [yaw, 5] });
      k.add('strobe', 'strobes', [x * 13, HEIGHT - 4, z * 8], { r: [70, 0, 0] }); k.add('wash', 'washes', [x * 40, HEIGHT - 5, z * 36], { aim: [yaw + 180, -40] });
      k.add('flame', 'flames', [x * 5.7, 1, z * 4]); k.add('co2', 'co2', [x * 4.2, 1, z * 5.7], { r: [26, yaw, 0] }); k.add('spark', 'sparks', [x * 2.8, 1, z * 5.7]);
      k.add('confetti', 'confetti', [x * 26, 0, z * 22], { r: [18, yaw + 180, 0] }); k.add('speaker', 'pa', [x * 33, 19, z * 21], { r, s: [10, 1, 1], content: 'array' }); k.add('speaker', 'subs', [x * 6.4, 0, z * 6.4], { r, s: [1, 2, 1], content: 'sub' });
      k.add('beam', 'floor', [x * 4.1, 1, z * 4.1], { r: FLOOR, aim: [yaw, 52] });
      k.add('screen', 'screens', [Math.sin((i * Math.PI) / 2) * 4.52, 0.5, Math.cos((i * Math.PI) / 2) * 4.52], { r: [0, i * 90, 0], s: [8.6, 0.86, 0.05], content: 'show' });
    }
    k.mirror((s) => k.add('firework', 'fireworks', [s * 8, 0, -8], { s: [0.5, 1, 1] }));
    return { id: 'helix', items: k.items };
  },
};
