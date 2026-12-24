/** "The Well": under the cellar, a shaft of twelve sides climbs fifty metres into the dark. The show happens on the walls, all the way up. Concept by Gemini 4 Neon. */
import * as THREE from 'three';
import { FINISH } from '../render/builder';
import type { Vec3 } from '../core/types';
import type { Decor, Venue } from './index';
import { FLOOR, StageKit } from './kit';

const R = 11, H = 52, SIDES = 12, RINGS = 8, STEP = 6;
const at = (i: number, r: number, y: number): Vec3 => { const a = (i / SIDES) * Math.PI * 2; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
const BRONZE = { c: [0.2, 0.125, 0.06] as Vec3, rough: 5.42, metal: 0.85 }, STONE = { c: [0.095, 0.078, 0.062] as Vec3, rough: 13.72, metal: 0 };

function decor({ b, glow, lamp }: Decor) {
  const side = 2 * R * Math.tan(Math.PI / SIDES);
  for (let i = 0; i < SIDES; i++) {
    const a = ((i + 0.5) / SIDES) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), p = at(i, R + 0.1, H / 2);
    b.add(new THREE.BoxGeometry(side * 1.05, H, 0.4), STONE, [x * (R + 0.45), H / 2, z * (R + 0.45)], [0, a, 0]);
    b.add(new THREE.BoxGeometry(0.9, H, 1.1), BRONZE, p, [0, (i / SIDES) * Math.PI * 2, 0]);
    for (let n = 0; n < RINGS; n++) {
      const y = 5 + n * STEP;
      // Balcony: slab, railing, and a dark arch behind it.
      b.add(new THREE.BoxGeometry(side, 0.28, 1.3), BRONZE, [x * (R - 0.45), y, z * (R - 0.45)], [0, a, 0]);
      b.add(new THREE.BoxGeometry(side * 0.96, 0.05, 0.05), BRONZE, [x * (R - 1.05), y + 1.1, z * (R - 1.05)], [0, a, 0]);
      if (n < 5) for (let q = -4; q <= 4; q++) { const o = (q / 4.4) * side * 0.48; b.add(new THREE.BoxGeometry(0.035, 0.98, 0.035), BRONZE, [x * (R - 1.05) + z * o, y + 0.6, z * (R - 1.05) - x * o], [0, a, 0]); }
      for (const q of [-1, 1]) glow([x * (R + 0.22) + z * q * side * 0.2, y + 1.75, z * (R + 0.22) - x * q * side * 0.2], [side * 0.22, 2.3, 0.03], (a * 180) / Math.PI, (i * 7 + n * 5 + (q + 1)) % 9 < 1 ? [0.2, 0.09, 0.025] : [0.006, 0.005, 0.004]);
    }
  }
  b.add(new THREE.RingGeometry(5, R + 1.4, 48).rotateX(Math.PI / 2), FINISH.black, [0, H, 0]);
  glow([0, H + 3, 0], [9, 0.02, 9], 0, [0.05, 0.065, 0.1]);
  lamp([0, 2.6, R - 1], [2.6, 1.3, 0.4], 0.5);
  for (const i of [2, 6, 10]) lamp(at(i, R - 1.8, 9), [9, 4.6, 1.3], 1);
}
export const well: Venue = {
  id: 'well', en: 'The Well', pt: 'O Poço',
  rig: { cx: 0, cy: 13, cz: 0, floor: 0.5, halfWidth: 10, rest: 0.4, top: 48 },
  crowd: [{ x0: -7.6, x1: 7.6, z0: 3.4, z1: 8.4, gap: 0.8, y: 0, face: [0, 0] }, { x0: -7.6, x1: 7.6, z0: -8.4, z1: -3.6, gap: 0.8, y: 0, face: [0, 0] }, { x0: -9, x1: -3.6, z0: -3.4, z1: 3.2, gap: 0.8, y: 0, face: [0, 0] }, { x0: 3.6, x1: 9, z0: -3.4, z1: 3.2, gap: 0.8, y: 0, face: [0, 0] }],
  cameras: { crowd: { pos: [1.4, 1.9, 9.2], look: [0, 9.6, -3], fov: 84 }, wide: { pos: [-7.4, 11, 5.6], look: [3, 7.5, -4], fov: 86 }, drone: { pos: [0.5, 40, 1.5], look: [0, 0, -0.4], fov: 62 }, stage: { pos: [1.2, 1.4, 2.6], look: [-0.6, 19, -5], fov: 96 } },
  mirror: { y: 0, rect: [-12, -12, 12, 12], wet: 1.1 },
  ground: 'floor', room: { half: R, height: H, back: -R, front: R, style: 'vault' }, bounce: 1.35, floorRough: 6.32, haze: 0.05, fog: 0.006, bounds: [-14, -14, 14, 14], walk: [-8.6, -8.6, 8.6, 10.6],
  decor,
  build() {
    const k = new StageKit();
    k.add('deck', 'deck', [0, 0.25, 0], { s: [4.4, 0.5, 4.4] });
    k.add('booth', 'booth', [0, 0.5, 0.5], { s: [0.5, 1, 1] });
    for (let n = 0; n < RINGS; n++) for (let i = 0; i < SIDES; i++) {
      const p = at(i, R - 1.14, 5 + n * STEP), q = at(i + 1, R - 1.14, 5 + n * STEP);
      k.truss('rings', p, q, { width: 0.26, bulge: [-(p[0] + q[0]), 0, -(p[2] + q[2])] }).content = 'ribbon';
    }
    // Heads on the pillars lean into a slow vortex.
    for (let n = 0; n < 6; n++) for (let i = 0; i < SIDES; i++) { const p = at(i, R - 0.95, 6.9 + n * STEP * 1.2); k.add('beam', 'pillars', p, { aim: [((i / SIDES) * 360 + 180 + 38 + 540) % 360 - 180, -30] }); }
    for (let i = 0; i < SIDES; i++) { const p = at(i + 0.5, 2.75, 0.05); k.add('beam', 'altar', p, { r: FLOOR, aim: [(((i + 0.5) / SIDES) * 360 + 540) % 360 - 180, 83] }); }
    for (let i = 0; i < 4; i++) {
      const a = i * 90, s = Math.sin((a * Math.PI) / 180), c = Math.cos((a * Math.PI) / 180), d = Math.SQRT1_2, x = (s + c) * d, z = (c - s) * d, yaw = a + 45;
      k.add('strobe', 'strobes', [x * 9.4, 3.8, z * 9.4], { r: [0, yaw + 180, 0] });
      k.add('strobe', 'strobes', [x * 9.4, 21.8, z * 9.4], { r: [20, yaw + 180, 0] });
      k.add('laser', 'lasers', [x * 2, 1.2, z * 2], { aim: [((yaw + 540) % 360) - 180, 52] });
      k.add('wash', 'washes', [x * 9, 16, z * 9], { aim: [((yaw + 720) % 360) - 180, -62] });
      k.add('blinder', 'blinders', [x * 9.3, 2.6, z * 9.3], { aim: [((yaw + 720) % 360) - 180, 0] });
      k.add('spark', 'sparks', [x * 2.6, 0.5, z * 2.6], { s: [0.8, 1, 1] });
      k.add('co2', 'co2', [x * 2.3, 0.5, z * 2.3], { r: [0, 0, 0] });
      k.add('flame', 'flames', [x * 9.2, 6.3, z * 9.2], { s: [0.5, 1, 1] });
      k.add('confetti', 'confetti', [x * 9, 11.4, z * 9], { r: [40, yaw + 180, 0] });
      k.add('speaker', 'pa', [x * 8.8, 0, z * 8.8], { s: [1, 3, 1], content: 'sub', r: [0, yaw + 180, 0] });
    }
    k.add('firework', 'fireworks', [0, 0.5, -1.4], { s: [0.8, 1, 1] });
    return { id: 'well', items: k.items };
  },
};
