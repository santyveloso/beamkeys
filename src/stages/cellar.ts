/** Under the café: a brick vault for sixty people. The light is the building: arches of light, one after another, all the way down. */
import * as THREE from 'three';
import { hash } from '../core/math';
import { FINISH } from '../render/builder';
import type { Vec3 } from '../core/types';
import type { Decor, Venue } from './index';
import { FLOOR, StageKit } from './kit';

const HALF = 3.6, BACK = -9, FRONT = 12, SPRING = 1.25;
const RISE = 2.35;
function decor({ b, glow, lamp }: Decor) {
  // Real courses of brick, curved over the room.
  const rows = 26, len = 0.62;
  for (let z = BACK, c = 0; z < FRONT; z += len, c++) for (let i = 0; i < rows; i++) {
    const zz = z + (i % 2) * len * 0.5 + len / 2, a = Math.PI * ((i + 0.5) / rows), n = hash(c * 97 + i, 2), k = 0.72 + 0.5 * n;
    b.add(new THREE.BoxGeometry(0.36, 0.14, len * 0.955), { c: [0.15 * k, 0.062 * k, 0.043 * k], rough: 0.86, metal: 0 }, [Math.cos(a) * (HALF + 0.07 + n * 0.02), SPRING + Math.sin(a) * (RISE + 0.07 + n * 0.02), zz], [0, 0, Math.atan2(Math.cos(a) * RISE, -Math.sin(a) * HALF)]);
  }
  for (const s of [-1, 1]) for (let z = BACK, c = 0; z < FRONT; z += len, c++) for (let y = 0; y < 6; y++) { const k = 0.6 + 0.5 * hash(c * 31 + y, 5 + s); b.add(new THREE.BoxGeometry(0.14, 0.195, len * 0.955), { c: [0.13 * k, 0.055 * k, 0.04 * k], rough: 0.86, metal: 0 }, [s * (HALF + 0.07), 0.105 + y * 0.208, z + (y % 2) * len * 0.5 + len / 2]); }
  b.add(new THREE.BoxGeometry(9, 5, 0.2), { c: [0.05, 0.024, 0.018], rough: 0.9, metal: 0 }, [0, 2, BACK - 0.1]).add(new THREE.BoxGeometry(9, 5, 0.2), { c: [0.05, 0.024, 0.018], rough: 0.9, metal: 0 }, [0, 2, FRONT + 0.1]);
  // Dark behind the joints
  b.add(new THREE.BoxGeometry(9, 0.1, FRONT - BACK), { c: 0.004, rough: 1, metal: 0 }, [0, 4.1, (FRONT + BACK) / 2]); for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.1, 4.2, FRONT - BACK), { c: 0.004, rough: 1, metal: 0 }, [s * 4.05, 2, (FRONT + BACK) / 2]);
  // Low iron door that nobody mentions.
  b.box(0.12, 1.75, 1.1, { c: [0.11, 0.05, 0.025], rough: 0.8, metal: 0.4 }, [-HALF + 0.08, 0.9, 3]); for (const y of [0.35, 0.95, 1.5]) b.box(0.05, 0.08, 1.1, FINISH.darkAlu, [-HALF + 0.16, y, 3]);
  glow([-HALF + 0.17, 0.05, 3], [0.03, 0.035, 1.05], 0, [6, 3, 0.7]); glow([-HALF + 0.15, 0.9, 2.44], [0.03, 1.7, 0.02], 0, [4, 2, 0.45]); lamp([-HALF + 0.6, 0.4, 3], [1.5, 0.75, 0.18], 0.25);
  // Pipes and a beer shelf along the wall
  for (const [x, y, r] of [[-3.2, 2.35, 0.055], [-3.05, 2.5, 0.03], [3.2, 2.35, 0.055]]) b.tube([x, y, BACK], [x, y, FRONT], r, FINISH.darkAlu, 8);
  b.box(0.26, 0.05, 11, FINISH.wood, [3.42, 1.12, 5]);
  lamp([0, 2.4, 10.6], [0.7, 0.05, 0.03], 0.3);
}
export const cellar: Venue = {
  id: 'cellar', en: 'Cellar', pt: 'Cave',
  rig: { cx: 0, cy: 1.9, cz: 1, floor: 0.2, halfWidth: 3.4, rest: 0.12 },
  crowd: [{ x0: -3, x1: 3, z0: -4.4, z1: 10, gap: 0.74, y: 0 }],
  cameras: { crowd: { pos: [0.5, 1.86, 8.4], look: [-0.1, 1.85, -6], fov: 70 }, wide: { pos: [-2.7, 2.5, 10.8], look: [0.5, 1.6, -5], fov: 72 }, drone: { pos: [0, 2.4, 8], look: [0, 1.7, -4], fov: 72 }, stage: { pos: [0.9, 2.1, -8.2], look: [-0.2, 1.7, 6], fov: 78 } },
  mirror: { y: 0, rect: [-3.6, BACK, 3.6, FRONT], wet: 1 },
  ground: 'floor', room: { half: HALF, height: 3.55, back: BACK, front: FRONT, style: 'vault' }, haze: 0.075, fog: 0.012, bounds: [-6, -11, 6, 14],
  decor,
  build() {
    const k = new StageKit();
    k.add('deck', 'deck', [0, 0.1, -7.2], { s: [5.6, 0.2, 3] });
    k.add('booth', 'booth', [0, 0.2, -6.4], { s: [0.5, 1, 1] });
    for (let i = 0; i < 11; i++) {
      const z = -8.2 + i * 1.85;
      for (const s of [-1, 1] as const) {
        // Follows the vault: straight up the wall, then over the top in short bent pieces.
        const at = (q: number): Vec3 => { const a = (q * Math.PI) / 2; return [s * Math.cos(a) * 3.5, SPRING + Math.sin(a) * (RISE - 0.14), z]; };
        k.truss('arches', [s * 3.5, 0.08, z], at(0), { width: 0.1, bulge: [s, 0, 0] }).content = 'ribbon';
        for (let j = 0; j < 5; j++) {
          const a = at(j / 5), b = at((j + 1) / 5), m = at((j + 0.5) / 5), out: Vec3 = [m[0] - (a[0] + b[0]) / 2, m[1] - (a[1] + b[1]) / 2, 0], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
          k.truss('arches', a, b, { width: 0.1, bulge: out, bend: (4 * Math.atan2(2 * Math.hypot(out[0], out[1]), len) * 180) / Math.PI }).content = 'ribbon';
        }
        if (i % 2 === 0) k.add('beam', 'feet', [s * 3.3, 0.02, z + 0.9], { r: FLOOR, aim: [s * -90, 34] });
        else k.add('beam', 'crown', [s * 0.7, 3.3, z + 0.9], { aim: [s * 90, -52] });
      }
    }
    for (let i = 0; i < 3; i++) k.add('strobe', 'strobes', [0, 3.28, -4 + i * 5], { r: [75, 0, 0] });
    k.mirror((s) => {
      k.add('laser', 'lasers', [s * 1.7, 2.35, -8.6], { aim: [0, 0] });
      k.add('wash', 'washes', [s * 2.2, 2.9, -7.8], { aim: [s * -12, -18] });
      k.add('spot', 'side', [s * 2.9, 2.5, -8.3], { aim: [s * -16, -4] });
      k.add('blinder', 'blinders', [s * 2.7, 1.5, -8.7]);
      k.add('speaker', 'pa', [s * 2.75, 0.2, -5.9], { s: [1, 3, 1], content: 'sub', r: [0, s * -14, 0] });
      k.add('co2', 'co2', [s * 1.7, 0.2, -5.9], { r: [40, 0, s * 8] });
      k.add('spark', 'sparks', [s * 1.4, 0.2, -5.8], { s: [0.22, 1, 1] });
      k.add('flame', 'flames', [s * 1.9, 0.2, -8.2], { s: [0.2, 1, 1] });
      k.add('confetti', 'confetti', [s * 2.4, 0.2, -5.4], { r: [38, 0, s * 8], s: [0.35, 1, 1] });
    });
    k.add('firework', 'fireworks', [0, 0.2, -8.4], { s: [0.12, 1, 1] });
    k.add('screen', 'screens', [0, 1.72, -8.84], { s: [2.4, 1.5, 0.05], content: 'show' });
    return { id: 'cellar', items: k.items };
  },
};
