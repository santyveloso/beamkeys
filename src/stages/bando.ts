/**
 * "Bando": a black beach under a storm. Nine thousand metal birds hang from a net between eight masts and make
 * one bird as wide as two football fields, above a stage of basalt columns that rises into two wings.
 * An original idea for this project; after a true-scale model the owner approved.
 */
import * as THREE from 'three';
import { hash, lerp, smooth } from '../core/math';
import type { Vec3 } from '../core/types';
import type { Obstacle } from '../explore/walk';
import { flock, netAt, type Bando, type Column } from '../render/flock';
import type { Decor, Venue } from './index';
import { FLOOR, StageKit } from './kit';

const { abs, asin, atan2, cos, floor, hypot, max, min, PI, sin } = Math;
const DECK = 3.2, DESK = 5.2, TOP = 118, HANG = 111, SHORE = 124;

// ---------- The organ ----------

const SIDE = 46, RANKS = 5;
/** Height of the back rank from the middle (0) to the tip of a wing (1). */
const wing = (u: number) => 9 + 53 * smooth(0.03, 0.78, u) ** 1.15 * (1 - 0.62 * smooth(0.8, 1, u));
const organ: (Column & { i: number; rank: number; u: number })[] = [];
for (let rank = 0; rank < RANKS; rank++) for (let i = -SIDE; i <= SIDE; i++) {
  const a = i * 0.0245, d = 74 + rank * 3.3, u = abs(i) / SIDE, out = Math.sign(i || 1) * (rank % 2);
  organ.push({ i, rank, u: i / SIDE, x: d * sin(a) * 1.16 - out, z: -38 - d * cos(a), r: 1.12, y: -0.5, h: max(rank < 2 ? 4.6 : 7, wing(u) * (0.38 + 0.155 * rank) + 3 * hash(i + 60, rank)) + 0.5, turn: -a + PI / 6 });
}
const at = (i: number, rank: number) => organ[rank * (2 * SIDE + 1) + i + SIDE], topOf = (c: Column): Vec3 => [c.x, c.y + c.h, c.z];
const pipes: Bando['pipes'] = organ.filter((c) => c.rank < RANKS - 1 && (c.i + c.rank) % 2 === 0).map((c) => { const a = c.i * 0.0245, s = Math.sign(c.i || 1); return { x: c.x - s * 1.12 * cos(a), z: c.z + 1.15 * cos(a) + 0.2, y: c.rank === 0 ? 0 : max(0, at(c.i, c.rank - 1).h - 6), h: 0, u: c.u, row: c.rank, top: c.h * 0.96 }; }).map(({ top, ...p }) => ({ ...p, h: top - p.y }));

// ---------- Masts and net ----------

const MASTS: [number, number][] = [[-112, -66], [-116, 40], [-108, 140], [0, 204], [108, 140], [112, 40], [110, -66], [0, -152]];
/** Where a straight line across the net leaves the ring of cables: `k` 0 runs along x, 1 along z. */
function chord(k: 0 | 1, v: number): [number, number] | null {
  const hit: number[] = [], o = (1 - k) as 0 | 1;
  MASTS.forEach((a, i) => { const b = MASTS[(i + 1) % 8]; if ((a[o] - v) * (b[o] - v) < 0) hit.push(lerp(a[k], b[k], (v - a[o]) / (b[o] - a[o]))); });
  return hit.length === 2 ? [min(...hit), max(...hit)] : null;
}
const net: Bando['net'] = [];
for (const k of [0, 1] as const) for (let v = k ? -104 : -144; v <= (k ? 104 : 200); v += 8) {
  const c = chord(k, v); if (!c) continue;
  const n = Math.ceil((c[1] - c[0]) / 8), p = (i: number): Vec3 => { const q = lerp(c[0], c[1], i / n), x = k ? v : q, z = k ? q : v; return [x, i === 0 || i === n ? HANG : netAt(x, z), z]; };
  for (let i = 0; i < n; i++) net.push([p(i), p(i + 1)]);
}
for (const [x, z] of MASTS) for (const t of [0.18, 0.32]) for (const s of [-10, 10]) { const l = hypot(x, z - 26), nx = lerp(x, 0, t) + (s * (z - 26)) / l, nz = lerp(z, 26, t) - (s * x) / l; net.push([[x, TOP, z], [nx, netAt(nx, nz), nz]]); }

const FLOODS: Bando['floods'] = [-1, 1].flatMap((s) => [[74, -34], [82, 24], [84, 84]].map(([x, z]) => ({ p: [s * x, 2.2, z] as Vec3, side: s }))).concat([-1, 1].map((s) => ({ p: [s * 26, 7, -78] as Vec3, side: 0 })));
/** All the floor lamps beside the audience. */
const LAMPS = [-1, 1].flatMap((s) => Array.from({ length: 12 }, (_, i) => ({ s, i, x: s * (72 + 13 * smooth(-60, 40, -62 + i * 17)), z: -62 + i * 17 })));

// ---------- What the show cannot move ----------

const ROCK = { c: [0.07, 0.073, 0.08] as Vec3, rough: 7.7, metal: 0 }, STEEL = { c: 0.2, rough: 0.45, metal: 0.9 }, DARK = { c: 0.04, rough: 0.6, metal: 0.4 }, CONCRETE = { c: 0.22, rough: 0.9, metal: 0 };
/** Open column with a slanted, broken top. */
function hex(c: Column, tilt: number): THREE.BufferGeometry {
  const p: number[] = [], q = Array.from({ length: 6 }, (_, k) => { const a = c.turn + (k * PI) / 3; return [c.x + sin(a) * c.r, c.z + cos(a) * c.r, c.y + c.h + tilt * cos(a * 1 + c.x)]; });
  for (let k = 0; k < 6; k++) { const a = q[k], b = q[(k + 1) % 6]; p.push(a[0], c.y, a[1], b[0], c.y, b[1], b[0], b[2], b[1], a[0], c.y, a[1], b[0], b[2], b[1], a[0], a[2], a[1]); if (k > 0 && k < 5) p.push(q[0][0], q[0][2], q[0][1], a[0], a[2], a[1], b[0], b[2], b[1]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
}
const wave = (x: number, k: number) => { const i = floor(x), t = smooth(0, 1, x - i); return lerp(hash(i, k), hash(i + 1, k), t); };

function decor(d: Decor) {
  const { b, glow, lamp } = d; void lamp;
  for (const c of organ) b.add(hex(c, 0), { ...ROCK, c: ROCK.c.map((v) => v * (0.8 + 0.4 * hash(c.i, c.rank + 7))) as Vec3 });
  // The cliff on the landward side: the same stone, as the volcano left it.
  for (let j = 0; j < 9; j++) for (let i = 0; i < 100; i++) {
    const x = -140 - j * 4.6 - 24 * wave(i / 9, 4), z = -330 + i * 5.3 + (j % 2) * 2.6, h = 24 + 60 * smooth(0, 9, j) + 38 * (wave(i / 7, 21 + floor(j / 3)) - 0.35) + 9 * hash(i, j);
    b.add(hex({ x, z, r: 3.05, y: -1, h, turn: hash(j, i) * 0.1 }, 0.5), { ...ROCK, c: ROCK.c.map((v) => v * (0.75 + 0.5 * hash(i, j + 40))) as Vec3 });
  }
  // Broken columns at its foot.
  for (let i = 0; i < 90; i++) { const z = -200 + 430 * hash(i, 61), x = -132 - 14 * wave(z / 48 + 60, 4) + 14 * hash(i, 62) ** 2, s = 0.8 + 1.8 * hash(i, 63); b.add(new THREE.CylinderGeometry(s, s, s * (1 + 2 * hash(i, 64)), 6), ROCK, [x, s * 0.4, z], [hash(i, 65) * 2, hash(i, 66) * 6, hash(i, 67)]); }
  // Eight lattice masts on concrete feet, held back by cables.
  for (const [x, z] of MASTS) {
    const w = (y: number) => 3.4 - (2.6 * y) / TOP, C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], p = (k: number, y: number): Vec3 => [x + C[k % 4][0] * w(y), y, z + C[k % 4][1] * w(y)];
    for (let k = 0; k < 4; k++) { b.tube(p(k, 0), p(k, TOP), 0.24, STEEL, 6); for (let y = 2; y < TOP - 6; y += 7.2) { b.tube(p(k, y), p(k + 1, y + 7.2), 0.1, STEEL, 4); b.tube(p(k, y), p(k + 1, y), 0.09, STEEL, 4); } }
    b.box(11, 2.2, 11, CONCRETE, [x, 0.6, z]); b.box(2.4, 0.5, 2.4, STEEL, [x, TOP, z]); b.tube([x, TOP, z], [x, TOP + 5, z], 0.09, STEEL, 5); glow([x, TOP + 5.2, z], [0.7, 0.7, 0.7], 0, [9, 0.7, 0.45]);
    const l = hypot(x, z - 26), ox = x / l, oz = (z - 26) / l;
    for (const s of [-0.42, 0.42]) { const g: Vec3 = [x + 52 * (ox - oz * s), 0.7, z + 52 * (oz + ox * s)]; if (g[0] > SHORE + 6) { g[0] = SHORE + 6; } b.tube([x, TOP - 1, z], g, 0.07, DARK, 5); b.box(2.6, 1.6, 2.6, CONCRETE, [g[0], 0.3, g[2]]); }
  }
  MASTS.forEach(([x, z], i) => { const [X, Z] = MASTS[(i + 1) % 8]; b.tube([x, HANG, z], [X, HANG, Z], 0.09, DARK, 5); });
  // Lamps that paint the birds: housings with a lit lens.
  for (const { x, z } of LAMPS) { b.box(2.4, 0.5, 2.4, CONCRETE, [x, 0.1, z]); }
  // Front of the stage: a skirt of stone and a line of light under its edge.
  b.box(92, 0.3, 0.5, DARK, [0, DECK - 0.15, -79.9]); glow([0, DECK - 0.42, -79.85], [91, 0.08, 0.1], 0, [3.6, 1.7, 0.6]); glow([0, DESK - 0.3, -83.9], [26, 0.08, 0.1], 0, [4.2, 2.2, 0.9]);
  // Mixing position in the middle of the audience.
  b.box(9, 0.5, 6, DARK, [0, 0.25, 34]); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.tube([sx * 4.3, 0, 34 + sz * 2.8], [sx * 4.3, 4.6, 34 + sz * 2.8], 0.12, STEEL, 6); b.box(9.4, 0.25, 6.4, DARK, [0, 4.7, 34]); b.box(6, 0.95, 1, DARK, [0, 0.95, 32.2]); glow([0, 1.44, 32.1], [5.2, 0.03, 0.5], 0, [0.35, 0.5, 0.75]);
}
const block = (x: number, z: number, hx: number, hz: number, top: number, bottom = 0): Obstacle => ({ x, z, hx, hz, sin: 0, cos: 1, bottom, top });
const solid: Obstacle[] = [...MASTS.map(([x, z]) => block(x, z, 5.6, 5.6, 6)), ...LAMPS.map(({ x, z }) => block(x, z, 1.3, 1.3, 2)), block(0, 34, 4.8, 3.3, 5), ...organ.filter((c) => c.rank === 0 && c.i % 2 === 0 && abs(c.x) > 44).map((c) => block(c.x, c.z - 0.6, 2.1, 1.9, c.h))];

const half = (z: number) => 64 + 15 * smooth(-60, 40, z);
export const bando: Venue = {
  id: 'bando', en: 'Murmuration', pt: 'Bando',
  rig: { cx: 0, cy: 30, cz: -92, floor: DECK, halfWidth: 90, rest: 0.22, top: 64 },
  crowd: [
    { x0: -78, x1: 78, z0: -73, z1: -8, gap: 0.9, y: 0, face: [0, -92] }, { x0: -80, x1: 80, z0: -8, z1: 62, gap: 1.16, y: 0, face: [0, -92] }, { x0: -80, x1: 80, z0: 62, z1: 150, gap: 1.75, y: 0, face: [0, -92] },
  ],
  outside: (x, z) => abs(x) > half(z) - 5 * hash(floor(z / 3), 5) || abs(abs(x) - 30) < 1.3 || abs(z + 8) < 1.3 || abs(z - 62) < 1.3 || (abs(x) < 6.5 && abs(z - 34) < 5) || (z > 146 && abs(x) < 9),
  cameras: {
    crowd: { pos: [-12, 3.4, 58], look: [0, 50, -56], fov: 82 }, wide: { pos: [34, 26, 214], look: [0, 56, -40], fov: 54 },
    drone: { pos: [96, 74, 118], look: [-8, 44, -56], fov: 62 }, stage: { pos: [1.5, DESK + 4.2, -93], look: [0, 40, 0], fov: 88 },
  },
  mirror: { y: 0, rect: [-90, -80, 124, 170], wet: 1 }, far: 1100, air: 0.5,
  ground: 'void', sky: 'storm', skyLight: [0.2, 0.26, 0.37], room: null, haze: 0.0135, fog: 0.001, bounds: [-100, -120, 124, 160], walk: [-94, -76, SHORE - 10, 166],
  scene: (shared) => flock(shared, { organ, pipes, floods: FLOODS, net, shore: SHORE }), decor, solid,
  build() {
    const k = new StageKit(), aim = (p: Vec3, q: Vec3): [number, number] => { const v = new THREE.Vector3(...q).sub(new THREE.Vector3(...p)).normalize(); return [(atan2(v.x, v.z) * 180) / PI, (asin(v.y) * 180) / PI]; };
    k.add('deck', 'deck', [0, DECK / 2, -95], { s: [92, DECK, 30] }); k.add('deck', 'riser', [0, (DECK + DESK) / 2, -90], { s: [26, DESK - DECK, 12] });
    k.add('booth', 'booth', [0, DESK, -87], { s: [1.5, 1, 1] }); k.add('barrier', 'barrier', [0, 0, -75], { s: [96, 1, 1] });
    // On the organ: beams along the crest, spots halfway up, washes at the feet.
    for (let i = -SIDE + 1; i < SIDE; i += 2) { const p = topOf(at(i, 4)), u = i / SIDE; k.add('beam', 'crest', p, { r: FLOOR, aim: aim(p, [p[0] * 1.5, 104 + 24 * abs(u), 46 - 40 * abs(u)]) }); }
    for (let i = -44; i <= 44; i += 4) { const p = topOf(at(i, 1)), u = i / SIDE; k.add('spot', 'steps', p, { r: FLOOR, aim: aim(p, [u * 60, 76, -50]) }); }
    for (let i = -42; i <= 42; i += 6) { const p = topOf(at(i, 2)); k.add(i % 12 ? 'strobe' : 'blinder', i % 12 ? 'strobes' : 'blinders', [p[0], p[1] + 0.35, p[2]], { aim: [(-i / SIDE) * 20, 4] }); }
    for (const { s, i, x, z } of LAMPS) { const p: Vec3 = [x, 0.35, z]; k.add('wash', 'shore lamps', p, { r: FLOOR, aim: aim(p, [s * (14 + 26 * (i % 3)), 76, -50]) }); }
    // Brackets on the six masts beside the audience.
    for (const [x, z] of MASTS.filter(([, z]) => z > -100 && z < 160)) { const s = Math.sign(x), h = 46; k.truss('masts', [x - s * 2.2, h, z - 4], [x - s * 2.2, h, z + 4], { width: 0.5 }); for (let j = 0; j < 4; j++) { const p: Vec3 = [x - s * 2.2, h - 0.3, z - 3 + j * 2]; k.add('beam', 'mast beams', p, { aim: aim(p, [-s * (10 + j * 14), 8, z * 0.4 - 30 + j * 10]) }); } }
    k.mirror((s) => {
      for (let i = 0; i < 8; i++) { const p: Vec3 = [s * (15 + i * 4), DECK, -82.4]; k.add('beam', 'deck beams', p, { r: FLOOR, aim: aim(p, [s * (12 + i * 13), 110, 40 - i * 4]) }); }
      for (let i = 0; i < 4; i++) { const p = topOf(at(s * (6 + i * 9), 3)); k.add('laser', 'lasers', [p[0], p[1] + 0.15, p[2]], { aim: [s * -6, 5 - i * 1.5] }); }
      // Speaker towers either side of the deck.
      const x = s * 52, z = -77; for (const [a, c] of [[-1.6, -1.2], [1.6, -1.2], [-1.6, 1.2], [1.6, 1.2]]) k.truss('truss', [x + a, 0, z + c], [x + a, 21, z + c], { width: 0.5 });
      k.truss('truss', [x - 2.2, 21.2, z], [x + 2.2, 21.2, z], { width: 0.6 }); for (const c of [-1.2, 1.2]) k.truss('truss', [x - 1.6, 21, z + c], [x + 1.6, 21, z + c], { width: 0.4 });
      k.add('speaker', 'pa', [x, 20.8, z], { s: [18, 1, 1], content: 'array', r: [0, s * -8, 0] });
      for (let i = 0; i < 6; i++) k.add('speaker', 'subs', [s * (15 + i * 5.4), 0, -78.8], { s: [1, 1, 1], content: 'sub' });
      for (let i = 0; i < 5; i++) k.add('flame', 'flames', [s * (14.5 + i * 7), DECK, -80.8], { s: [1.6, 1, 1] });
      for (let i = 0; i < 3; i++) k.add('co2', 'co2', [s * (18 + i * 9), DECK, -80.8], { r: [16, 0, s * 8] });
      k.add('spark', 'sparks', [s * 10, DESK, -84.6], { s: [1.2, 1, 1] }); k.add('confetti', 'confetti', [s * 42, DECK, -81], { r: [30, 0, s * -8] }); k.add('firework', 'fireworks', [s * 60, 0, -128]);
    });
    return { id: 'bando', items: k.items };
  },
};
