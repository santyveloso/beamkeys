/** "Pier 9": a brick warehouse turned house club. Two mirror balls do the work of a hundred lamps. */
import * as THREE from 'three';
import { hash } from '../core/math';
import { FINISH } from '../render/builder';
import type { Item, Vec3 } from '../core/types';
import type { Decor, Venue } from './index';
import { FLOOR, StageKit } from './kit';

const HALF = 12, BACK = -14, FRONT = 24, WALL = 7;
/** Mirror balls: x, y, z, radius. */
export const BALLS: [number, number, number, number][] = [[0, 5.9, -1, 1.15], [-5.6, 5.5, 8, 0.7], [5.6, 5.5, 8, 0.7]];
/** Bottom of the empty hook. */
export const HOOK: [number, number, number] = [0, 6.32, 8];
const CONTAINERS: { x: number; y: number; z: number; ry: number; c: [number, number, number] }[] = [
  { x: -9.6, y: 0, z: -6, ry: 90, c: [0.19, 0.042, 0.026] }, { x: -9.6, y: 2.6, z: -5.2, ry: 90, c: [0.028, 0.08, 0.13] }, { x: -9.7, y: 0, z: 8.4, ry: 90, c: [0.2, 0.12, 0.02] },
  { x: 9.6, y: 0, z: -6, ry: 90, c: [0.03, 0.1, 0.09] }, { x: 9.6, y: 2.6, z: -6.6, ry: 90, c: [0.21, 0.055, 0.02] }, { x: 9.7, y: 0, z: 9, ry: 90, c: [0.03, 0.06, 0.15] },
];
function decor({ b, glow, sign, lamp }: Decor) {
  const brick = (k: number) => ({ c: [0.13 * k, 0.055 * k, 0.04 * k] as [number, number, number], rough: 2.84, metal: 0, course: (_: number, y: number) => y });
  for (const s of [-1, 1]) {
    for (let z = BACK + 2; z < FRONT; z += 4) { b.box(0.5, WALL, 0.8, brick(1.35), [s * (HALF - 0.2), WALL / 2, z]); for (let y = 0; y < 14; y++) b.box(0.06, 0.03, 3.1, brick(0.4), [s * (HALF - 0.02), 0.5 + y * 0.46, z + 2]); }
    for (let z = BACK + 4; z < FRONT; z += 8) { glow([s * (HALF - 0.04), 5.3, z], [0.03, 1.9, 2.4], 0, [0.01, 0.016, 0.034]); for (const d of [-0.8, 0, 0.8]) b.box(0.08, 1.9, 0.05, FINISH.darkAlu, [s * (HALF - 0.08), 5.3, z + d]); }
  }
  // Sawtooth roof with night sky in the glass
  for (let z = BACK; z < FRONT; z += 6.4) {
    b.add(new THREE.BoxGeometry(2 * HALF, 0.12, 6.9), { c: [0.05, 0.048, 0.046], rough: 0.9, metal: 0 }, [0, WALL + 1.25, z + 3.2], [0.39, 0, 0]);
    glow([0, WALL + 1.3, z + 0.02], [2 * HALF - 1, 2.1, 0.03], 0, [0.007, 0.011, 0.026]);
    for (let x = -HALF + 1; x < HALF; x += 1.9) b.box(0.07, 2.4, 0.09, FINISH.darkAlu, [x, WALL + 1.3, z + 0.08]);
    b.box(2 * HALF, 0.24, 0.2, FINISH.darkAlu, [0, WALL, z + 0.1]); for (let x = -HALF; x < HALF - 1; x += 3) b.tube([x, WALL, z + 0.1], [x + 1.5, WALL + 0.9, z + 0.1], 0.045, FINISH.darkAlu).tube([x + 1.5, WALL + 0.9, z + 0.1], [x + 3, WALL, z + 0.1], 0.045, FINISH.darkAlu);
  }
  // Containers with real corrugation
  for (const c of CONTAINERS) {
    const paint = { c: c.c, rough: 4.55, metal: 0.1 }, dark = { c: c.c.map((v) => v * 0.55) as [number, number, number], rough: 4.6, metal: 0.1 };
    b.add(new THREE.BoxGeometry(2.36, 2.5, 6), paint, [c.x, c.y + 1.28, c.z]);
    for (const s of [-1, 1]) { for (let i = 0; i < 20; i++) b.box(0.05, 2.2, 0.15, dark, [c.x + s * 1.2, c.y + 1.28, c.z - 2.85 + i * 0.3], undefined, 0); for (const y of [0.08, 2.5]) b.box(0.12, 0.14, 6.04, dark, [c.x + s * 1.18, c.y + y, c.z]); for (const e of [-1, 1]) b.box(0.16, 2.56, 0.16, dark, [c.x + s * 1.15, c.y + 1.28, c.z + e * 2.95]); }
  }
  // Mirror balls: rows of small flat mirrors
  for (const [x, y, z, r] of BALLS) {
    b.tube([x, y + r, z], [x, WALL, z], 0.02, FINISH.darkAlu).add(new THREE.SphereGeometry(r * 0.97, 20, 14), FINISH.black, [x, y, z]);
    const rows = Math.round(r * 15);
    for (let i = 0; i < rows; i++) { const a = ((i + 0.5) / rows) * Math.PI, n = Math.max(3, Math.round(Math.sin(a) * rows * 2)); for (let j = 0; j < n; j++) { const t = (j / n) * Math.PI * 2; const h = hash(i * 131 + j, Math.round(x * 10) + 7), g = 0.018 + 0.1 * h * h + (h > 0.93 ? 2.4 * (h - 0.93) * 14 : 0), side = ((Math.PI * r) / rows) * 0.9, warm = hash(j, i); glow([x + Math.sin(a) * Math.sin(t) * r, y + Math.cos(a) * r, z + Math.sin(a) * Math.cos(t) * r], [side, side, 0.012], (t * 180) / Math.PI, [g, g * (0.72 + 0.2 * warm), g * (0.4 + 0.5 * warm)], a - Math.PI / 2); } }
  }
  // A chain and an open hook between the two small ones, for a ball that is not there.
  const [hx, hy, hz] = HOOK;
  for (let y = WALL, i = 0; y > hy + 0.24; y -= 0.075, i++) b.add(new THREE.TorusGeometry(0.036, 0.011, 5, 10), FINISH.steel, [hx, y, hz], [0, i % 2 ? Math.PI / 2 : 0, 0], [0.8, 1.35, 1]);
  b.add(new THREE.TorusGeometry(0.1, 0.02, 7, 18, Math.PI * 1.45), FINISH.steel, [hx, hy + 0.1, hz], [0, 0, -Math.PI * 0.95]).add(new THREE.CylinderGeometry(0.05, 0.05, 0.09, 10), FINISH.black, [hx, hy + 0.24, hz]);
  // Bulbs on long cables
  for (let z = BACK + 4; z < FRONT; z += 6.4) for (let i = 0; i < 22; i++) { const t = (i + 0.5) / 22; glow([-HALF + t * 2 * HALF, WALL - 0.3 - Math.sin(t * Math.PI) * 1.1, z], [0.08, 0.11, 0.08], 0, [4.5, 2.2, 0.65]); }
  for (const z of [-8, 3, 14]) lamp([0, 5.4, z], [9, 4.6, 1.6], 1.5);
  // Cold store. Frost creeps out from under the door.
  b.box(0.16, 2.7, 1.9, { c: [0.5, 0.52, 0.54], rough: 0.35, metal: 0.2 }, [-HALF + 0.1, 1.4, 17]).box(0.12, 0.16, 0.7, FINISH.steel, [-HALF + 0.24, 1.3, 17.6]);
  for (const y of [0.5, 2.3]) b.box(0.08, 0.1, 0.5, FINISH.steel, [-HALF + 0.22, y, 16.3]);
  glow([-HALF + 0.22, 0.03, 17], [0.05, 0.05, 1.8], 0, [4, 6, 9]); lamp([-HALF + 0.9, 0.5, 17], [1.6, 2.4, 3.6], 0.4); sign('−18°', [-HALF + 0.2, 2.98, 17], 90, 0.9, 0.36, '#a9dcff', 1.8);
  // Bar on the right wall
  b.box(0.8, 1.1, 5, { c: [0.09, 0.052, 0.03], rough: 3.6, metal: 0 }, [9.8, 0.55, 18]).box(0.95, 0.06, 5.2, FINISH.alu, [9.8, 1.12, 18]); glow([9.38, 0.3, 18], [0.02, 0.05, 4.9], 0, [5, 1.3, 2.6]); lamp([9, 1.9, 18], [4, 1.6, 2], 0.5);
}
export const warehouse: Venue = {
  id: 'warehouse', en: 'Pier 9', pt: 'Pier 9',
  rig: { cx: 0, cy: 5.5, cz: 0, floor: 0.7, halfWidth: 10, rest: 0.34 },
  crowd: [{ x0: -8.2, x1: 8.2, z0: -5.4, z1: 21, gap: 0.8, y: 0 }],
  cameras: { crowd: { pos: [-2.4, 2.15, 15], look: [0.6, 4, -6], fov: 64 }, wide: { pos: [-8, 5.6, 21.6], look: [1.4, 3, -4], fov: 64 }, drone: { pos: [0, 5.2, 18], look: [0, 3.4, -4], fov: 66 }, stage: { pos: [2.6, 3.2, -11.6], look: [-1.4, 3.2, 8], fov: 74 } },
  mirror: { y: 0, rect: [-HALF, BACK, HALF, FRONT], wet: 0.55 },
  ground: 'floor', room: { half: HALF, height: WALL + 2.6, back: BACK, front: FRONT, style: 'plain', wall: [0.12, 0.05, 0.036], brick: true, open: true }, bounce: 1.25, aged: true, haze: 0.045, fog: 0.005, bounds: [-15, -17, 15, 27],
  solid: [...CONTAINERS.filter((c) => c.y === 0).map((c) => ({ x: c.x, z: c.z, hx: 1.25, hz: 3.05, sin: 0, cos: 1, bottom: 0, top: 2.6 })), { x: 9.8, z: 18, hx: 0.5, hz: 2.6, sin: 0, cos: 1, bottom: 0, top: 1.1 }],
  decor,
  build() {
    const k = new StageKit();
    k.add('deck', 'deck', [0, 0.35, -9.4], { s: [9, 0.7, 4.4] });
    k.add('booth', 'booth', [0, 0.7, -8.2], { s: [0.8, 1, 1] });
    // Reflections leave each ball in an even spread, so it always looks like one object throwing light.
    for (const [bi, [x, y, z, r]] of BALLS.entries()) {
      const n = bi === 0 ? 44 : 20;
      for (let i = 0; i < n; i++) {
        const v = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996, q = Math.sqrt(1 - v * v), d: Vec3 = [Math.sin(a) * q, v, Math.cos(a) * q];
        const it: Item = k.add('beam', bi === 0 ? 'mirror-ball' : 'small-balls', [x + d[0] * r, y + d[1] * r, z + d[2] * r], { aim: [(a * 180) / Math.PI % 360, (Math.asin(Math.max(-0.93, Math.min(0.99, v))) * 180) / Math.PI] });
        it.aim![0] = ((it.aim![0] + 540) % 360) - 180; it.content = 'mirror';
      }
    }
    k.mirror((s) => {
      for (let i = 0; i < 4; i++) k.add('spot', 'side', [s * 10.6, 6.3, -9 + i * 7], { aim: [s * -90, -26] });
      for (let i = 0; i < 3; i++) k.add('wash', 'washes', [s * (2.6 + i * 2.6), 6.8, -10], { aim: [0, -30] });
      for (let i = 0; i < 4; i++) k.add('beam', 'floor', [s * (1.4 + i), 0.7, -11.3], { r: FLOOR, aim: [s * (6 + i * 9), 34] });
      k.add('strobe', 'strobes', [s * 4.6, 6.7, 3], { r: [70, 0, 0] });
      k.add('strobe', 'strobes', [s * 4.6, 6.7, 14], { r: [70, 0, 0] });
      k.add('laser', 'lasers', [s * 3.4, 4.2, -13], { aim: [0, 0] });
      k.add('blinder', 'blinders', [s * 5.4, 3, -12.6]);
      k.add('speaker', 'pa', [s * 6, 0, -8.6], { s: [1, 5, 1], content: 'sub', r: [0, s * -14, 0] });
      k.add('co2', 'co2', [s * 3.9, 0.7, -7.5], { r: [30, 0, s * 12] });
      k.add('spark', 'sparks', [s * 2.8, 0.7, -7.4], { s: [0.45, 1, 1] });
      k.add('flame', 'flames', [s * 4, 0.7, -11.2], { s: [0.36, 1, 1] });
      k.add('confetti', 'confetti', [s * 7.6, 0, -6.4], { r: [28, 0, s * 14], s: [0.6, 1, 1] });
    });
    k.add('firework', 'fireworks', [0, 0.7, -11.4], { s: [0.24, 1, 1] });
    k.add('screen', 'screens', [0, 3.4, -13.4], { s: [6.4, 2.4, 0.06], content: 'show' });
    return { id: 'warehouse', items: k.items };
  },
};
