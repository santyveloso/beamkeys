/** An ordinary café. The door marked WC goes further down than it should. */
import * as THREE from 'three';
import { hash } from '../core/math';
import { FINISH } from '../render/builder';
import type { Decor, Venue } from './index';

const box = (x: number, z: number, hx: number, hz: number, top: number) => ({ x, z, hx, hz, sin: 0, cos: 1, bottom: 0, top });
function decor({ b, glow, sign, lamp }: Decor) {
  const tile = { c: [0.36, 0.33, 0.28] as [number, number, number], rough: 0.4, metal: 0 }, green = { c: [0.035, 0.085, 0.065] as [number, number, number], rough: 0.45, metal: 0 };
  // Wainscot and tiles
  for (const s of [-1, 1]) { b.box(0.08, 1.1, 9, green, [s * 3.94, 0.55, 0]); for (let i = 0; i < 22; i++) for (const y of [1.2, 1.38]) b.box(0.03, 0.165, 0.39, tile, [s * 3.985, y, -4.2 + i * 0.4]); }
  b.box(8, 1.1, 0.08, green, [0, 0.55, -4.44]);
  // Counter, shelves, bottles, coffee machine
  const timber = { c: [0.09, 0.052, 0.03] as [number, number, number], rough: 3.55, metal: 0 };
  b.box(0.75, 1.08, 4.6, timber, [-2.3, 0.54, -1.7]).box(0.95, 0.06, 4.8, { c: 0.3, rough: 0.25, metal: 0 }, [-2.3, 1.1, -1.7]);
  for (let i = 0; i < 11; i++) b.box(0.03, 0.8, 0.3, green, [-1.9, 0.52, -3.8 + i * 0.42]);
  for (const y of [1.55, 2.0, 2.45]) { b.box(0.3, 0.04, 4.4, FINISH.wood, [-3.78, y, -1.7]); for (let i = 0; i < 26; i++) {
    const h = hash(i, y * 10), z = -3.78 + i * 0.165 + h * 0.05, r = 0.03 + 0.014 * hash(i, 7), tall = 0.17 + 0.13 * hash(i, y * 7), c = ([[0.02, 0.07, 0.03], [0.2, 0.08, 0.015], [0.3, 0.29, 0.25], [0.05, 0.012, 0.01], [0.03, 0.05, 0.09]] as const)[Math.floor(hash(i, y * 3) * 5)];
    if (h < 0.14) continue;
    const glass = { c: [...c] as [number, number, number], rough: 0.14, metal: 0 };
    b.add(new THREE.CylinderGeometry(r, r, tall, 9), glass, [-3.76, y + 0.02 + tall / 2, z]).add(new THREE.CylinderGeometry(r * 0.36, r * 0.9, 0.05, 9), glass, [-3.76, y + 0.045 + tall, z]).add(new THREE.CylinderGeometry(r * 0.34, r * 0.34, 0.09, 8), glass, [-3.76, y + 0.11 + tall, z]);
  } }
  for (const z of [-3, -2.4]) b.add(new THREE.CylinderGeometry(0.045, 0.045, 0.07, 14), FINISH.black, [-2.02, 1.42, z]).tube([-2.02, 1.4, z], [-1.84, 1.38, z], 0.016, FINISH.wood);
  b.box(0.3, 0.04, 0.9, FINISH.darkAlu, [-2.05, 1.17, -2.7]).box(0.05, 0.12, 0.7, FINISH.black, [-2.08, 1.56, -2.7]);
  b.box(0.5, 0.5, 0.95, FINISH.steel, [-2.35, 1.4, -2.7]).box(0.52, 0.08, 1, FINISH.black, [-2.35, 1.68, -2.7]);
  for (let i = 0; i < 6; i++) b.add(new THREE.CylinderGeometry(0.045, 0.03, 0.06, 10), tile, [-2.4, 1.75, -3.05 + i * 0.13]);
  for (let i = 0; i < 4; i++) { const z = -3.3 + i * 1.05; b.tube([-1.35, 0, z], [-1.35, 0.72, z], 0.03, FINISH.steel, 8).add(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 16), { c: [0.2, 0.035, 0.025], rough: 0.5, metal: 0 }, [-1.35, 0.75, z]); }
  for (const [x, z] of [[2.7, 2.6], [2.7, 0.4], [1, 2.4]]) {
    b.tube([x, 0, z], [x, 0.72, z], 0.035, FINISH.darkAlu, 8).add(new THREE.CylinderGeometry(0.38, 0.38, 0.035, 22), { c: 0.32, rough: 0.25, metal: 0 }, [x, 0.74, z]);
    for (const d of [-0.68, 0.68]) { b.box(0.38, 0.04, 0.38, FINISH.wood, [x, 0.46, z + d]).box(0.38, 0.42, 0.04, FINISH.wood, [x, 0.72, z + d * 1.27]); for (const a of [-0.15, 0.15]) for (const c of [-0.15, 0.15]) b.tube([x + a, 0, z + d + c], [x + a, 0.46, z + d + c], 0.014, FINISH.wood, 5); }
  }
  for (const [x, z] of [[-2.3, -3], [-2.3, -1.7], [-2.3, -0.4], [2.7, 2.6], [2.7, 0.4], [1, 2.4]]) {
    b.tube([x, 3.2, z], [x, 2.25, z], 0.008, FINISH.rubber, 4);
    b.add(new THREE.CylinderGeometry(0.045, 0.21, 0.17, 20, 1, true), green, [x, 2.2, z]).add(new THREE.CylinderGeometry(0.04, 0.2, 0.165, 20, 1, true).scale(-1, 1, 1), tile, [x, 2.195, z]);
    glow([x, 2.15, z], [0.09, 0.09, 0.09], 0, [9, 5, 1.9]); lamp([x, 2.05, z], [1.9, 1.05, 0.42], 0.3);
  }
  // The street outside, through the front window
  glow([1.6, 1.75, 4.42], [3.2, 1.7, 0.02], 0, [0.05, 0.06, 0.11]); for (const x of [0, 1.6, 3.2]) b.box(0.07, 1.8, 0.08, FINISH.wood, [x, 1.75, 4.4]);
  sign('ABERTO', [1.6, 2.35, 4.38], 180, 1.2, 0.3, '#ff6a5a', 2.4);
  // The door
  b.box(1.1, 2.3, 0.1, timber, [2.4, 1.15, -4.42]).box(1.34, 0.12, 0.14, green, [2.4, 2.36, -4.4]); for (const s of [-1, 1]) b.box(0.12, 2.36, 0.14, green, [2.4 + s * 0.61, 1.18, -4.4]);
  b.add(new THREE.SphereGeometry(0.04, 10, 8), FINISH.steel, [2.82, 1.05, -4.32]);
  sign('WC', [2.4, 1.72, -4.35], 0, 0.42, 0.26, '#f4e6c8', 1);
  // Red light leaks under it.
  glow([2.4, 0.02, -4.35], [1, 0.03, 0.05], 0, [7, 0.25, 0.15]); lamp([2.4, 0.12, -4.0], [0.9, 0.03, 0.02], 0.15);
}
export const cafe: Venue = {
  id: 'cafe', en: 'Café Lua', pt: 'Café Lua', place: true,
  rig: { cx: 0, cy: 2.5, cz: 0, floor: 0, halfWidth: 4 },
  crowd: [], cameras: { crowd: { pos: [1.4, 1.7, 3.6], look: [-0.6, 1.4, -4], fov: 74 }, wide: { pos: [3.4, 2.4, 3.8], look: [-1.4, 1, -3], fov: 76 }, drone: { pos: [0, 2.2, 3.4], look: [0, 1.3, -3], fov: 76 }, stage: { pos: [-1, 1.7, -3.6], look: [1.5, 1.4, 4], fov: 76 } },
  mirror: { y: 0, rect: [-4, -4.5, 4, 4.5], wet: 0.35 },
  ground: 'floor', room: { half: 4, height: 3.2, back: -4.5, front: 4.5, style: 'plain', wall: [0.3, 0.25, 0.17], wallRough: 6.82 }, bounce: 1.2, floorRough: 6.32, haze: 0.006, fog: 0.001, bounds: [-6, -6, 6, 6],
  solid: [box(-2.3, -1.7, 0.45, 2.4, 1.1), ...[[2.7, 2.6], [2.7, 0.4], [1, 2.4]].map(([x, z]) => box(x, z, 0.3, 0.75, 0.75)), ...[0, 1, 2, 3].map((i) => box(-1.35, -3.3 + i * 1.05, 0.16, 0.16, 0.75))],
  pass: [-2.06, 1.14, 0.2],
  decor,
  build() { return { id: 'cafe', items: [] }; },
};
