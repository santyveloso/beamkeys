/** The city street that ties everything together. Every front hints at what is behind it. */
import * as THREE from 'three';
import { hash } from '../core/math';
import { FINISH } from '../render/builder';
import type { Decor, Venue } from './index';
import { FLOOR, StageKit } from './kit';

const Z0 = -54, Z1 = 34;
type Front = { side: 1 | -1; z: number; w: number; h: number; c: [number, number, number]; id: string };
const FRONTS: Front[] = [
  { side: -1, z: 28, w: 12, h: 13, c: [0.12, 0.1, 0.085], id: '' }, { side: -1, z: 14, w: 16, h: 9, c: [0.2, 0.15, 0.1], id: 'cafe' }, { side: -1, z: -8, w: 26, h: 8.5, c: [0.15, 0.062, 0.042], id: 'warehouse' }, { side: -1, z: -29, w: 16, h: 12, c: [0.055, 0.055, 0.06], id: 'club' }, { side: -1, z: -46, w: 18, h: 16, c: [0.11, 0.1, 0.1], id: '' },
  { side: 1, z: 25, w: 18, h: 15, c: [0.14, 0.12, 0.1], id: '' }, { side: 1, z: 5, w: 20, h: 10, c: [0.05, 0.045, 0.05], id: 'lattice' }, { side: 1, z: -16, w: 20, h: 13, c: [0.07, 0.08, 0.09], id: 'loops' }, { side: 1, z: -40, w: 28, h: 19, c: [0.08, 0.08, 0.085], id: 'arena' },
];
const X = 8.2;
/** Cover of the shaft under the cafe, and the holes in it. */
export const LID: [number, number] = [-2.9, 15.6];
export const HOLES: [number, number][] = [[0, 0], ...[0.3, 0.58].flatMap((r, k) => Array.from({ length: 6 + k * 6 }, (_, i): [number, number] => { const a = (i / (6 + k * 6)) * Math.PI * 2; return [Math.sin(a) * r, Math.cos(a) * r]; }))];

function decor({ b, glow, sign, lamp }: Decor) {
  const stone = (c: [number, number, number], rough = 12.82) => ({ c, rough, metal: 0 });
  const window = (s: number, y: number, z: number, w: number, h: number, c: [number, number, number]) => glow([s * (X - 0.1), y, z], [0.03, h, w], 0, c);
  for (const f of FRONTS) {
    const s = f.side;
    b.add(new THREE.BoxGeometry(12, f.h, f.w - 0.3), stone(f.c), [s * (X + 6), f.h / 2, f.z]);
    b.add(new THREE.BoxGeometry(12.4, 0.35, f.w), stone([f.c[0] * 1.3, f.c[1] * 1.3, f.c[2] * 1.3]), [s * (X + 6), f.h, f.z]);
    // Upper windows: most people are out tonight.
    if (!['warehouse', 'arena', 'lattice', 'club'].includes(f.id)) for (let y = 5.2; y < f.h - 1; y += 2.9) for (let z = f.z - f.w / 2 + 1.8; z < f.z + f.w / 2 - 1; z += 2.5) {
      const r = hash(Math.round(z * 10 + y * 100), 3 + s);
      b.box(0.16, 1.9, 1.35, stone([f.c[0] * 1.5, f.c[1] * 1.5, f.c[2] * 1.5]), [s * X, y, z]);
      window(s, y, z, 1.05, 1.6, r > 0.72 ? [0.75, 0.42, 0.16] : r > 0.6 ? [0.2, 0.3, 0.5] : [0.006, 0.008, 0.012]);
    }
  }
  for (const s of [-1, 1]) {
    b.add(new THREE.BoxGeometry(2.6, 0.14, Z1 - Z0), stone([0.07, 0.068, 0.066], 6.75), [s * (X - 1.3), 0.07, (Z0 + Z1) / 2]);
    // Street lamps
    for (let z = 22; z > Z0 + 6; z -= 14) {
      const x = s * (X - 2.4), zz = z + (s > 0 ? 7 : 0);
      if (zz < Z0 + 8) continue;
      b.tube([x, 0, zz], [x, 5.2, zz], 0.06, FINISH.darkAlu, 8).tube([x, 5.2, zz], [x - s * 1.1, 5.5, zz], 0.045, FINISH.darkAlu, 8).box(0.5, 0.1, 0.24, FINISH.black, [x - s * 1.3, 5.5, zz]);
      glow([x - s * 1.3, 5.44, zz], [0.42, 0.03, 0.18], 0, [9, 5.4, 2.4]);
      if (Math.abs(zz) < 40) lamp([x - s * 1.4, 5.2, zz], [30, 17, 7], 1);
    }
  }
  // Tram cables and a few bulbs strung across
  for (let z = 20; z > Z0 + 8; z -= 9) {
    for (let i = 0; i < 16; i++) { const t = i / 15, y = 7.2 - Math.sin(t * Math.PI) * 1.1, x = -X + t * 2 * X; if (i < 15) { const t2 = (i + 1) / 15; b.tube([x, y, z], [-X + t2 * 2 * X, 7.2 - Math.sin(t2 * Math.PI) * 1.1, z], 0.012, FINISH.rubber, 4); } if (i % 2) glow([x, y - 0.1, z], [0.09, 0.12, 0.09], 0, [5, 2.7, 0.9]); }
  }
  // Café: glass front, striped awning, warm light, chairs outside
  const cx = -X + 0.02;
  for (const z of [10, 17.6]) { b.box(0.14, 2.6, 4.2, FINISH.wood, [cx, 1.6, z]); glow([cx + 0.08, 1.7, z], [0.02, 2.1, 3.7], 0, [1.5, 0.8, 0.3]); for (const d of [-0.6, 0.7]) b.box(0.05, 2.2, 0.07, FINISH.wood, [cx + 0.12, 1.7, z + d]); }
  for (let i = 0; i < 14; i++) b.add(new THREE.BoxGeometry(1.7, 0.06, 0.86), stone(i % 2 ? [0.42, 0.36, 0.28] : [0.24, 0.03, 0.025]), [-X + 0.8, 3.35, 8.2 + i * 0.86], [0, 0, -0.32]);
  for (const z of [9, 11.4, 17, 19.4]) { b.tube([-6.9, 0.14, z], [-6.9, 0.86, z], 0.03, FINISH.darkAlu).add(new THREE.CylinderGeometry(0.34, 0.34, 0.03, 18), FINISH.alu, [-6.9, 0.88, z]); for (const d of [-0.62, 0.62]) b.box(0.4, 0.04, 0.38, FINISH.wood, [-6.9, 0.6, z + d]).box(0.4, 0.44, 0.04, FINISH.wood, [-6.9, 0.86, z + d * 1.32]); }
  sign('CAFÉ LUA', [-X + 0.12, 4.15, 14], 90, 4.6, 0.85, '#ffc27a', 3); lamp([-6.4, 2.3, 10], [9, 5, 2], 0.8); lamp([-6.4, 2.3, 17.6], [9, 5, 2], 0.8);
  // Warehouse: brick piers, sliding door, painted name
  for (let z = -20; z <= 4; z += 3.4) b.box(0.5, 8, 0.7, stone([0.19, 0.075, 0.05], 12.84), [-X + 0.12, 4, z]);
  for (let y = 0; y < 5; y++) glow([-X + 0.03, 6, -18.4 + y * 5.2], [0.02, 1.5, 2.3], 0, y % 2 ? [0.5, 0.2, 0.42] : [0.85, 0.35, 0.1]);
  sign('PIER 9', [-X + 0.42, 4.2, -8], 90, 5.4, 1.2, '#ff8a3c', 2.2); lamp([-6.2, 3.4, -8], [16, 6, 2], 0.8);
  // Club: nothing but a black wall and one red line
  glow([-X + 0.04, 2.75, -30], [0.04, 0.05, 6.4], 0, [9, 0.35, 0.2]); lamp([-6.8, 2.6, -30], [14, 0.8, 0.5], 0.8);
  // Hive: lattice of light over the entrance
  for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) for (const d of [-1, 1]) glow([X - 0.03, 4.9 + j * 1.25, -4 + i * 2 + d * 0.5], [0.03, 0.05, 0.95], 0, [4.5, 0.9, 0.12], d * 0.9);
  sign('HIVE', [X - 0.16, 3.9, 4], -90, 2.6, 0.8, '#ffb13c', 3); lamp([6.2, 3.6, 4], [18, 6, 1], 0.9);
  // Slipknot: a loop of light tied through the wall
  for (let i = 0; i < 64; i++) { const a = (i / 64) * Math.PI * 2, p = (q: number): [number, number] => [7 + Math.sin(q * 2) * 1.5, -16 + Math.sin(q) * 5.2], [y, z] = p(a), [y2, z2] = p(a + 0.1); glow([X - 0.12 - 0.1 * Math.cos(a), (y + y2) / 2, (z + z2) / 2], [0.05, 0.07, Math.hypot(y2 - y, z2 - z) * 1.05], 0, [1.4, 4.2, 5.4], Math.atan2(y2 - y, z2 - z)); }
  sign('SLIPKNOT', [X - 0.16, 3.6, -16], -90, 4.4, 0.8, '#a8f0ff', 2.6); lamp([6, 6, -16], [5, 16, 20], 1);
  // Arena: tall glass foyer
  for (let i = 0; i < 9; i++) { glow([X - 0.03, 5.4, -50 + i * 2.6], [0.03, 9.4, 2.2], 0, (i * 5) % 9 < 3 ? [0.1, 0.15, 0.27] : [0.035, 0.055, 0.11]); for (let y = 0; y < 5; y++) b.box(0.24, 0.09, 2.3, FINISH.darkAlu, [X - 0.1, 1.9 + y * 1.95, -50 + i * 2.6]); b.box(0.4, 11, 0.24, FINISH.darkAlu, [X - 0.1, 5.5, -51.3 + i * 2.6]); }
  sign('ARENA', [X - 0.3, 12.4, -39], -90, 9, 2.1, '#dfe8ff', 3); lamp([6, 5, -36], [12, 17, 28], 1.2);
  // Somebody left a garage door open. No sign, no light, except one line on the wet road.
  b.box(0.2, 3.2, 3.4, FINISH.darkAlu, [X - 0.02, 1.6, 26.1]); for (let i = 0; i < 9; i++) b.box(0.06, 0.03, 3.3, FINISH.black, [X - 0.14, 0.4 + i * 0.33, 26.1]);
  glow([X - 0.03, 1.6, 24], [0.03, 3.2, 0.34], 0, [7, 8.4, 10]); lamp([X - 1, 1.2, 24], [3, 3.6, 4.4], 0.4);
  // An archway with the evening still in it.
  glow([-X + 0.03, 1.9, 27], [0.03, 3.8, 3], 0, [2.6, 0.9, 0.24]); glow([-X + 0.04, 0.9, 27], [0.03, 1.8, 3], 0, [1.2, 0.3, 0.22]); for (const d of [-1, 1]) b.box(0.5, 4, 0.5, stone([0.16, 0.13, 0.1]), [-X, 2, 27 + d * 1.75]); b.box(0.5, 0.5, 4, stone([0.16, 0.13, 0.1]), [-X, 4.1, 27]);
  sign('8 BALL', [-X + 0.34, 4.75, 27], 90, 2.4, 0.7, '#ff9d5c', 2.4); lamp([-X + 1.5, 1.8, 27], [20, 7.5, 2.4], 0.9);
  // Two strands of light twist up the wall beside a black door.
  for (let i = 0; i < 52; i++) { const P = (k: number, h: number): [number, number] => [0.4 + k * 0.2, -43.5 + Math.sin(k * 0.36 + h) * 1.7]; for (const h of [0, Math.PI]) { const [y, z] = P(i, h), [y2, z2] = P(i + 1, h); if (y > 3.1) glow([-X + 0.12 + 0.06 * Math.cos(i * 0.36 + h), (y + y2) / 2, (z + z2) / 2], [0.05, 0.05, Math.hypot(y2 - y, z2 - z)], 0, h ? [4, 6, 6.6] : [0.6, 4.6, 6], -Math.atan2(y2 - y, z2 - z)); } const [y, z] = P(i, 0), [, z2] = P(i, Math.PI); if (y > 3.1 && i % 2) glow([-X + 0.08, y, (z + z2) / 2], [0.03, 0.03, Math.abs(z2 - z)], 0, [0.8, 2.6, 3]); }
  glow([-X + 0.05, 1.3, -43.5], [0.02, 2.6, 2], 0, [0.1, 0.4, 0.5]); for (const d of [-1, 1]) b.box(0.4, 2.7, 0.16, FINISH.darkAlu, [-X, 1.35, -43.5 + d * 1.06]); lamp([-6.4, 4.4, -43.5], [5, 17, 20], 0.9);
  // A round door of bent cane with lamplight behind it.
  glow([X - 0.03, 1.35, 13.9], [0.03, 2.7, 1.9], 0, [2.6, 1.1, 0.3]); for (let k = 0; k < 5; k++) b.add(new THREE.TorusGeometry(1.25 + k * 0.1, 0.05, 6, 22, Math.PI), { c: [0.42, 0.27, 0.14], rough: 0.8, metal: 0 }, [X - 0.12 - 0.05 * k, 1.5, 13.9], [0, Math.PI / 2, 0]).tube([X - 0.12 - 0.05 * k, 0, 12.65 - k * 0.1], [X - 0.12 - 0.05 * k, 1.5, 12.65 - k * 0.1], 0.05, { c: [0.36, 0.23, 0.12], rough: 0.8, metal: 0 }).tube([X - 0.12 - 0.05 * k, 0, 15.15 + k * 0.1], [X - 0.12 - 0.05 * k, 1.5, 15.15 + k * 0.1], 0.05, { c: [0.36, 0.23, 0.12], rough: 0.8, metal: 0 });
  sign('VIME', [X - 0.3, 3.75, 13.9], -90, 1.5, 0.56, '#ffbf6e', 2.4); lamp([X - 1.4, 1.6, 13.9], [16, 7.4, 2.2], 0.8);
  // Two painted trunks and an orange glow: the way to the bush.
  glow([X - 0.03, 1.8, 18.4], [0.03, 3.6, 2.5], 0, [2.2, 0.62, 0.3]); for (const d of [-1, 1]) b.tube([X - 0.1, 0, 18.4 + d * 1.5], [X - 0.1, 4.2, 18.4 + d * 1.5], 0.2, { c: [0.75, 0.22, 0.14], rough: 0.9, metal: 0 }, 10);
  sign('PAPERBARK', [X - 0.3, 4.6, 18.4], -90, 3.2, 0.66, '#ffb6d9', 2.4); lamp([X - 1.5, 1.8, 18.4], [18, 6, 4], 0.9);
  // Doors: dark opening, steel frame
  for (const [x, z, w, c] of [[-X, 14, 1.3, [1.1, 0.6, 0.24]], [-X, -8, 3, [0.5, 0.18, 0.4]], [-X, -30, 1.2, [0.35, 0.02, 0.01]], [X, 4, 2, [0.5, 0.2, 0.04]], [X, -16, 2.2, [0.1, 0.3, 0.38]], [X, -36, 3.2, [0.6, 0.75, 1]]] as [number, number, number, [number, number, number]][]) {
    const s = Math.sign(x);
    for (const d of [-1, 1]) b.box(0.4, 2.7, 0.16, FINISH.darkAlu, [x, 1.35, z + d * (w / 2 + 0.06)]);
    b.box(0.4, 0.18, w + 0.4, FINISH.darkAlu, [x, 2.72, z]);
    glow([x - s * 0.05, 1.3, z], [0.02, 2.6, w], 0, c);
  }
  // The end of the street opens onto the festival field.
  for (const s of [-1, 1]) for (let y = 0; y < 8; y += 1) b.tube([s * 4, y, -51.6], [s * 4, y + 1, -51.6], 0.09, FINISH.alu).tube([s * 4.6, y, -51.6], [s * 4.6, y + 1, -51.6], 0.05, FINISH.alu).tube([s * 4, y, -51.6], [s * 4.6, y + 1, -51.6], 0.03, FINISH.alu);
  b.tube([-4.6, 8, -51.6], [4.6, 8, -51.6], 0.1, FINISH.alu).tube([-4.6, 7.2, -51.6], [4.6, 7.2, -51.6], 0.06, FINISH.alu);
  sign('FESTIVAL', [0, 6.3, -51.5], 0, 7, 1.5, '#ff7ad0', 3); lamp([0, 5, -49], [26, 7, 20], 1.2);
  b.add(new THREE.BoxGeometry(24, 9, 0.6), stone([0.1, 0.09, 0.085]), [0, 4.5, Z1 + 0.4]);
  // A blue gate in the wall behind you: the way to the festival isles.
  glow([0, 1.5, Z1 + 0.06], [2.8, 3, 0.03], 0, [0.5, 1.5, 3.2]); for (const s of [-1, 1]) b.box(0.4, 3.3, 0.5, stone([0.5, 0.48, 0.44]), [s * 1.6, 1.65, Z1]); b.box(3.6, 0.4, 0.5, stone([0.5, 0.48, 0.44]), [0, 3.4, Z1]); sign('ILHAS', [0, 4.1, Z1 - 0.1], 180, 3.6, 0.7, '#8fd0ff', 2.4); lamp([0, 2.2, Z1 - 1.6], [5, 10, 18], 0.9);
  // The cover of an old shaft, outside the cafe.
  { const [x, z] = LID; b.add(new THREE.CylinderGeometry(0.74, 0.74, 0.02, 40), { c: [0.05, 0.048, 0.045], rough: 0.6, metal: 0.7 }, [x, 0.012, z]).add(new THREE.TorusGeometry(0.72, 0.035, 6, 40), FINISH.steel, [x, 0.02, z], [Math.PI / 2, 0, 0]).add(new THREE.TorusGeometry(0.46, 0.012, 5, 36), FINISH.steel, [x, 0.024, z], [Math.PI / 2, 0, 0]); for (const [hx, hz] of HOLES) glow([x + hx, 0.026, z + hz], [0.055, 0.006, 0.055], 0, [0.5, 0.34, 0.16]); }
  // Skyline
  for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2, R = 90 + hash(i, 1) * 50, h = 14 + hash(i, 2) ** 3 * 55, x = Math.cos(a) * R, z = -10 + Math.sin(a) * R; if (Math.abs(x) < 26 && z > -60) continue; b.add(new THREE.BoxGeometry(9 + hash(i, 4) * 9, h, 9 + hash(i, 5) * 9), stone([0.03, 0.032, 0.04]), [x, h / 2, z], [0, -a, 0]); }
}

export const street: Venue = {
  id: 'street', en: 'City', pt: 'Cidade', place: true,
  rig: { cx: 0, cy: 14, cz: -70, floor: 0, halfWidth: 20, rest: 0.4 },
  crowd: [{ x0: -5.4, x1: 5.4, z0: -46, z1: 26, gap: 3.4, y: 0, mingle: true }, { x0: 5.2, x1: 7.2, z0: -39, z1: -32, gap: 0.9, y: 0.14, mingle: true }, { x0: -7.2, x1: -5.6, z0: -34, z1: -31, gap: 0.8, y: 0.14, mingle: true }],
  cameras: { crowd: { pos: [0, 1.9, 27], look: [0, 4, -20], fov: 62 }, wide: { pos: [5, 9, 30], look: [-1, 3, -16], fov: 58 }, drone: { pos: [0, 16, 36], look: [0, 3, -16], fov: 58 }, stage: { pos: [0, 2.4, -46], look: [0, 4, 10], fov: 66 } },
  mirror: { y: 0, rect: [-5.6, Z0, 5.6, Z1], wet: 1.15 },
  ground: 'street', room: null, bounce: 1.05, floorRough: 8.38, haze: 0.022, fog: 0.004, bounds: [-24, -90, 24, 40], walk: [-7.9, -52, 7.9, 33.8],
  decor,
  build() {
    const k = new StageKit();
    // Searchlights behind the roofs: you can see from the corner where tonight's shows are.
    k.mirror((s) => { for (let i = 0; i < 5; i++) k.add('beam', 'skyline', [s * (4 + i * 3.4), 0.2, -76 - i * 2], { r: FLOOR, aim: [s * (8 + i * 8), 58 + i * 5] }); });
    for (let i = 0; i < 4; i++) k.add('beam', 'arena-roof', [15 + (i % 2) * 5, 19.2, -47 + i * 4.5], { r: FLOOR, aim: [40 + i * 40, 66] });
    return { id: 'street', items: k.items };
  },
};
