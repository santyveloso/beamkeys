/** Under the café: a brick vault for three hundred people. The light is the building: arches of light, one after another, all the way down. */
import * as THREE from 'three';
import { hash } from '../core/math';
import { FINISH } from '../render/builder';
import type { Vec3 } from '../core/types';
import type { Decor, Venue } from './index';
import { FLOOR, StageKit } from './kit';

const HALF = 6.6, BACK = -13, FRONT = 21, SPRING = 1.9;
const RISE = 4;
/** Outer size of the dark box behind the bricks. */
const WIDE = HALF * 2 + 1.8, TALL = SPRING + RISE + 0.55, LONG = FRONT - BACK, MID = (FRONT + BACK) / 2;
/** Height of the vault above a point `x` metres from the middle. */
const vault = (x: number) => SPRING + RISE * Math.sqrt(Math.max(0, 1 - (x / HALF) ** 2));
const PIERS = [-2, 5, 12];
function decor({ b, glow, lamp }: Decor) {
  // Real courses of brick, curved over the room.
  const rows = 46, len = 0.68;
  for (let z = BACK, c = 0; z < FRONT; z += len, c++) for (let i = 0; i < rows; i++) {
    const zz = z + (i % 2) * len * 0.5 + len / 2, a = Math.PI * ((i + 0.5) / rows), n = hash(c * 97 + i, 2), k = 0.72 + 0.5 * n;
    b.add(new THREE.BoxGeometry(Math.hypot(HALF * Math.sin(a), RISE * Math.cos(a)) * (Math.PI / rows) * 0.965, 0.14, len * 0.955), { c: [0.15 * k, 0.062 * k, 0.043 * k], rough: 0.86, metal: 0 }, [Math.cos(a) * (HALF + 0.07 + n * 0.02), SPRING + Math.sin(a) * (RISE + 0.07 + n * 0.02), zz], [0, 0, Math.atan2(Math.cos(a) * RISE, -Math.sin(a) * HALF)]);
  }
  for (const s of [-1, 1]) for (let z = BACK, c = 0; z < FRONT; z += len, c++) for (let y = 0; y < 9; y++) { const k = 0.6 + 0.5 * hash(c * 31 + y, 5 + s); b.add(new THREE.BoxGeometry(0.14, 0.195, len * 0.955), { c: [0.13 * k, 0.055 * k, 0.04 * k], rough: 0.86, metal: 0 }, [s * (HALF + 0.07), 0.105 + y * 0.208, z + (y % 2) * len * 0.5 + len / 2]); }
  for (const z of [BACK - 0.1, FRONT + 0.1]) b.add(new THREE.BoxGeometry(WIDE, TALL, 0.2), { c: [0.05, 0.024, 0.018], rough: 1.5, metal: 0 }, [0, TALL / 2, z]);
  // Dark behind the joints
  b.add(new THREE.BoxGeometry(WIDE, 0.1, LONG), { c: 0.004, rough: 1, metal: 0 }, [0, TALL, MID]); for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.1, TALL, LONG), { c: 0.004, rough: 1, metal: 0 }, [s * (HALF + 0.45), TALL / 2, MID]);
  // Four squat brick piers carry the vault and break up the floor.
  for (const s of [-1, 1]) for (const z of PIERS) { b.add(new THREE.BoxGeometry(0.7, vault(4.1) + 0.15, 0.7), { c: [0.12, 0.05, 0.036], rough: 1.5, metal: 0 }, [s * 4.1, (vault(4.1) + 0.15) / 2, z]); b.box(0.9, 0.22, 0.9, { c: 0.06, rough: 0.9, metal: 0 }, [s * 4.1, 0.11, z], undefined, 0.03); }
  // Low iron door that nobody mentions.
  b.box(0.12, 1.75, 1.1, { c: [0.11, 0.05, 0.025], rough: 0.8, metal: 0.4 }, [-HALF + 0.08, 0.9, 3]); for (const y of [0.35, 0.95, 1.5]) b.box(0.05, 0.08, 1.1, FINISH.darkAlu, [-HALF + 0.16, y, 3]);
  glow([-HALF + 0.17, 0.05, 3], [0.03, 0.035, 1.05], 0, [6, 3, 0.7]); glow([-HALF + 0.15, 0.9, 2.44], [0.03, 1.7, 0.02], 0, [4, 2, 0.45]); lamp([-HALF + 0.6, 0.4, 3], [1.5, 0.75, 0.18], 0.25);
  // Pipes and a beer shelf along the wall
  for (const [x, y, r] of [[-6.1, 3.1, 0.07], [-5.95, 3.35, 0.035], [6.1, 3.1, 0.07]]) b.tube([x, y, BACK], [x, y, FRONT], r, FINISH.darkAlu, 8);
  b.box(0.3, 0.05, 17, FINISH.wood, [HALF - 0.2, 1.12, 9]);
  lamp([0, 3, 19.4], [0.7, 0.05, 0.03], 0.3);
}
export const cellar: Venue = {
  id: 'cellar', en: 'Cellar', pt: 'Cave',
  rig: { cx: 0, cy: 2.9, cz: 2, floor: 0.35, halfWidth: 6.4, rest: 0.12 },
  crowd: [{ x0: -5.7, x1: 5.7, z0: -6.4, z1: 14.5, gap: 0.8, y: 0 }],
  cameras: { crowd: { pos: [0.6, 1.95, 11.5], look: [-0.1, 2.7, -8], fov: 66 }, wide: { pos: [-4.6, 3.3, 17], look: [0.8, 2.3, -7], fov: 66 }, drone: { pos: [0, 3.7, 13], look: [0, 2.2, -6], fov: 66 }, stage: { pos: [1.3, 2.6, -12], look: [-0.3, 2.3, 8], fov: 76 } },
  mirror: { y: 0, rect: [-HALF, BACK, HALF, FRONT], wet: 1 },
  ground: 'floor', room: { half: HALF, height: SPRING + RISE, back: BACK, front: FRONT, style: 'vault' }, haze: 0.075, fog: 0.012, bounds: [-9, -15, 9, 23],
  solid: PIERS.flatMap((z) => [-4.1, 4.1].map((x) => ({ x, z, hx: 0.42, hz: 0.42, sin: 0, cos: 1, bottom: 0, top: 4 }))),
  decor,
  build() {
    const k = new StageKit();
    k.add('deck', 'deck', [0, 0.175, -10.4], { s: [9, 0.35, 4.6] });
    k.add('booth', 'booth', [0, 0.35, -9.4], { s: [0.75, 1, 1] });
    for (let i = 0; i < 13; i++) {
      const z = -12 + i * 2.5;
      for (const s of [-1, 1] as const) {
        // Follows the vault: straight up the wall, then over the top in short bent pieces.
        const at = (q: number): Vec3 => { const a = (q * Math.PI) / 2; return [s * Math.cos(a) * (HALF - 0.12), SPRING + Math.sin(a) * (RISE - 0.16), z]; };
        k.truss('arches', [s * (HALF - 0.12), 0.08, z], at(0), { width: 0.1, bulge: [s, 0, 0] }).content = 'ribbon';
        for (let j = 0; j < 5; j++) {
          const a = at(j / 5), b = at((j + 1) / 5), m = at((j + 0.5) / 5), out: Vec3 = [m[0] - (a[0] + b[0]) / 2, m[1] - (a[1] + b[1]) / 2, 0], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
          k.truss('arches', a, b, { width: 0.1, bulge: out, bend: (4 * Math.atan2(2 * Math.hypot(out[0], out[1]), len) * 180) / Math.PI }).content = 'ribbon';
        }
        if (i % 2 === 0) k.add('beam', 'feet', [s * (HALF - 0.35), 0.02, z + 1.2], { r: FLOOR, aim: [s * -90, 34] });
        else k.add('beam', 'crown', [s * 1.4, vault(1.4) - 0.22, z + 1.2], { aim: [s * 90, -52] });
      }
    }
    for (let i = 0; i < 3; i++) k.add('strobe', 'strobes', [0, vault(0) - 0.25, -5 + i * 8], { r: [75, 0, 0] });
    k.mirror((s) => {
      k.add('laser', 'lasers', [s * 3, 3.4, -12.4], { aim: [0, 0] });
      k.add('wash', 'washes', [s * 3.6, 4.4, -11], { aim: [s * -12, -18] });
      k.add('spot', 'side', [s * 5, 3.4, -11.8], { aim: [s * -16, -4] });
      k.add('blinder', 'blinders', [s * 4.6, 2, -12.6]);
      k.add('speaker', 'pa', [s * 5.3, 0, -8.4], { s: [1, 4, 1], content: 'sub', r: [0, s * -14, 0] });
      k.add('co2', 'co2', [s * 3, 0.35, -8.4], { r: [40, 0, s * 8] });
      k.add('spark', 'sparks', [s * 2.4, 0.35, -8.3], { s: [0.34, 1, 1] });
      k.add('flame', 'flames', [s * 3.6, 0.35, -11.8], { s: [0.32, 1, 1] });
      k.add('confetti', 'confetti', [s * 4.2, 0.35, -8.3], { r: [38, 0, s * 8], s: [0.35, 1, 1] });
    });
    k.add('firework', 'fireworks', [0, 0.35, -12], { s: [0.18, 1, 1] });
    k.add('screen', 'screens', [0, 2.35, -12.84], { s: [4.6, 2.5, 0.05], content: 'show' });
    return { id: 'cellar', items: k.items };
  },
};
