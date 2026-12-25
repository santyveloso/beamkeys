/**
 * "Barragem": a stage at the foot of a working dam, 180 m tall. Twelve falls of 150 m come down behind a barrage of
 * five steel gates between concrete piers; the audience stands on the stepped spillway that rises in front of it.
 * An original idea for this project; after a true-scale model the owner approved.
 */
import * as THREE from 'three';
import { fbm } from '../atlas/land';
import { hash, smooth } from '../core/math';
import type { Vec3 } from '../core/types';
import type { Obstacle } from '../explore/walk';
import { DAM, GALLERIES, GATES, fallAt, falls, onDam, radiusAt } from '../render/falls';
import type { Decor, Venue } from './index';
import { FLOOR, StageKit } from './kit';

const { abs, asin, atan2, cos, floor, hypot, max, min, PI } = Math;
const DECK = 4, DESK = 6, WATER = 0.3, HALF = 78, WALL = 84;
/** The spillway: flat for the first rows, then a step of 22 cm every metre, up to 41 m above the stage. */
const FOOT = 14, BACK = 202, RAKE = 0.22;
export const tier = (z: number) => max(0, floor(min(z, BACK) - FOOT)) * RAKE;
const PIERS = [-3, -2, -1, 0, 1, 2].map((i) => (i + 0.5) * GATES.bay);
/** Speaker towers beside the audience: x, z. */
const TOWERS: [number, number][] = [-1, 1].flatMap((s) => [[s * 80.4, -27], [s * 80.4, 58], [s * 80.4, 128]] as [number, number][]);
const PORTAL = { z: 5, w: 2.4 };

/** Rock on both sides, and the lake behind the dam. */
function land(x: number, z: number): number {
  const w = 91 + 9 * smooth(-40, -120, z) + 10 * smooth(20, 200, z), d = abs(x) - w - 10 * (fbm(z / 40, x > 0 ? 3 : 9, 3) - 0.42), shelf = z > -36 ? tier(z) - 0.6 : -3;
  const rise = d < 0 ? 0 : d * 1.25 + 42 * (fbm(x / 46 + 7, z / 46, 4) - 0.36) * smooth(0, 30, d) + 12 * (fbm(x / 11, z / 11, 3) - 0.42) * smooth(0, 9, d);
  let y = shelf + max(0, rise) + 70 * smooth(BACK + 6, 340, z) + 10 * (fbm(x / 30, z / 30, 3) - 0.42) * smooth(BACK, BACK + 30, z);
  const back = DAM.cz - DAM.r * cos(asin(min(0.99, abs(x) / DAM.r))) - 14; if (z < back) y = max(y, DAM.h - 7); return min(y, 330);
}

const CONCRETE = { c: [0.25, 0.235, 0.215] as Vec3, rough: 6.86, metal: 0 }, PALE = { c: [0.34, 0.325, 0.3] as Vec3, rough: 6.84, metal: 0 }, STEEL = { c: 0.17, rough: 0.45, metal: 0.9 }, DARK = { c: 0.035, rough: 0.6, metal: 0.4 }, PINE = { c: [0.03, 0.044, 0.026] as Vec3, rough: 0.95, metal: 0 };

function decor(d: Decor) {
  const { b, glow, lamp } = d;
  // Where the audience stands.
  b.box(2 * WALL, 3, FOOT + 34.4, CONCRETE, [0, -1.5, (FOOT - 34.4) / 2], undefined, 0);
  for (let z = FOOT; z < BACK; z++) { const y = tier(z + 0.5); b.box(2 * WALL, y + 3, 1, z % 2 ? CONCRETE : PALE, [0, (y - 3) / 2, z + 0.5], undefined, 0); }
  // Curb before the water, side walls that climb with the steps, lamps along them.
  b.box(2 * WALL, 1.1, 0.5, PALE, [0, 0.55, -34.2]); glow([0, 0.9, -33.9], [2 * HALF, 0.05, 0.05], 0, [1.6, 0.8, 0.32]);
  for (const s of [-1, 1]) {
    for (let z = -34; z < BACK; z += 4) { if (s > 0 && abs(z + 2 - PORTAL.z) < 4) continue; const y = tier(z + 4); b.box(1, y + 4.4, 4, PALE, [s * WALL, (y - 1.6) / 2, z + 2]); if (z % 12 === 2) { const q: Vec3 = [s * (WALL - 0.55), y + 0.85, z + 2]; glow(q, [0.08, 0.22, 1.5], 0, [3.2, 1.7, 0.7]); } }
    for (let z = 20; z < BACK - 4; z += 44) lamp([s * (WALL - 2), tier(z) + 2.4, z], [26, 14, 6], 2.5);
  }
  // Handrails on the aisles.
  for (const x of [-36, 36]) for (const e of [-1.5, 1.5]) { b.tube([x + e, 1.05, FOOT + 0.5], [x + e, tier(BACK - 1) + 1.05, BACK - 0.5], 0.035, STEEL, 5); for (let z = FOOT + 1; z < BACK; z += 3) b.tube([x + e, tier(z), z], [x + e, tier(z) + 1.06, z], 0.028, STEEL, 4); }
  // The tunnel through the rock you arrive by.
  { const z = PORTAL.z, x = WALL + 1.6; b.box(5, 7, 2.6, PALE, [x, 3.5, z - 3.9]); b.box(5, 7, 2.6, PALE, [x, 3.5, z + 3.9]); b.box(5, 2.8, 10.4, PALE, [x, 6, z]); b.box(5.4, 0.7, 11.4, CONCRETE, [x, 7.6, z]); b.box(0.4, 5, 5.4, DARK, [x + 2.2, 2.3, z]); glow([x + 1.9, 2.3, z], [0.1, 3.9, 4.4], 0, [0.9, 0.5, 0.22]); glow([WALL - 0.98, 4.8, z], [0.1, 0.14, 5.2], 0, [6, 3.2, 1.3]); lamp([WALL - 2, 3.6, z], [30, 16, 7], 1.5); }

  // The barrage: six stepped piers, a bridge over them, and the houses with the winches that lift the gates.
  for (const x of PIERS) {
    for (const [z0, z1, h] of [[-100, -80, 52], [-80.5, -71.5, 44], [-72, -64, 30], [-64.5, -57.5, 15]]) b.box(5, h + 3, z1 - z0, CONCRETE, [x, (h - 3) / 2, (z0 + z1) / 2], undefined, 0.12);
    b.box(8, 5, 24, PALE, [x, 54.5, -90], undefined, 0.2); b.box(6.4, 5.4, 9, CONCRETE, [x, 62.6, -92], undefined, 0.1); b.box(7.2, 0.5, 10, STEEL, [x, 65.5, -92]); glow([x, 62.4, -87.4], [1, 1.5, 0.1], 0, [3, 1.8, 0.8]);
    for (const [y, z] of [[44, -76], [30, -68], [15, -61]]) for (const s of [-1, 1]) { b.tube([x + s * 2.3, y, z - 4], [x + s * 2.3, y + 1.1, z - 4], 0.04, STEEL, 4); b.tube([x + s * 2.3, y, z + 3], [x + s * 2.3, y + 1.1, z + 3], 0.04, STEEL, 4); b.tube([x + s * 2.3, y + 1.1, z - 4], [x + s * 2.3, y + 1.1, z + 3], 0.04, STEEL, 4); }
    // Rungs up the front of every step: a metre is a metre.
    for (const [z, y0, y1] of [[-57.5, 4, 15], [-64, 15, 30], [-71.5, 30, 44]]) { for (const s of [-0.3, 0.3]) b.tube([x + 1.7 + s, y0, z + 0.16], [x + 1.7 + s, y1 + 1, z + 0.16], 0.03, STEEL, 4); for (let y = y0 + 0.4; y < y1; y += 0.6) b.tube([x + 1.4, y, z + 0.16], [x + 2, y, z + 0.16], 0.02, STEEL, 3); }
  }
  b.box(GATES.bay * 5 + 10, 3, 14, CONCRETE, [0, 58.5, -90], undefined, 0.2); for (let x = -72; x < 72; x += 3) { b.tube([x, 60, -83.3], [x, 61.1, -83.3], 0.035, STEEL, 4); } b.tube([-72, 61.1, -83.3], [72, 61.1, -83.3], 0.045, STEEL, 5);
  // Floors of the bays, the deck between them and the prow with the desk.
  for (const i of [-2, -1, 1, 2]) { b.box(22, 4.4, 41, CONCRETE, [i * GATES.bay, 1.35, -77.5], undefined, 0); for (let k = 0; k < 5; k++) b.box(22, 3.4, 1.4, CONCRETE, [i * GATES.bay, 2.86 - k * 0.66 - 1.72, -56.3 + k * 1.4], undefined, 0); }
  b.box(30.4, 3.6, 22.2, CONCRETE, [0, 1.6, -46.2], undefined, 0.1); b.box(2 * WALL, 6, 3, CONCRETE, [0, -3, -99], undefined, 0);

  // On the dam: road and parapet, walkways with rails, and the guides either side of every mouth.
  for (let i = -52; i < 52; i++) {
    const a = i * 0.02, m = a + 0.01, p = onDam(m, DAM.h, -1.5), q = onDam(m, DAM.h + 0.2, 1.6), L = DAM.r * 0.0204; b.box(L, 1, 15, PALE, [p[0], DAM.h - 0.4, p[2]], [0, -m, 0], 0); b.box(L, 1.5, 0.6, PALE, [q[0], DAM.h + 0.7, q[2]], [0, -m, 0], 0);
    for (const y of GALLERIES) { if (abs(m) > 0.5 + y / 330) continue; const l = radiusAt(y) * 0.0204, r = onDam(m, y, 1.6), e = onDam(a, y + 1.1, 3), f = onDam(a + 0.02, y + 1.1, 3); b.box(l, 0.5, 3, STEEL, [r[0], y, r[2]], [0, -m, 0], 0); b.tube(e, f, 0.07, STEEL, 4); const g = onDam(a, y, 3); b.tube(g, e, 0.05, STEEL, 3); }
  }
  for (let i = -36; i <= 36; i++) { const p = onDam(i * 0.03, DAM.h, 0.4); b.tube(p, [p[0], DAM.h + 8, p[2]], 0.13, STEEL, 5); }
  for (let i = 0; i < DAM.falls; i++) { const a = fallAt(i); for (const s of [-1, 1]) { const p = onDam(a + s * (DAM.half + 0.0085), 157, 4); b.box(3.4, 36, 13, PALE, p, [0, -a, 0], 0.15); } const t = onDam(a, 169, 5); b.box(13, 8, 11, CONCRETE, t, [0, -a, 0], 0.15); const f = onDam(a, 148.4, 4); b.box(12.6, 1.6, 10, CONCRETE, f, [0, -a, 0], 0.1); }
  // Zigzag stairs down both sides of the falls.
  for (const s of [-1, 1]) for (let k = 0; k < 12; k++) { const y0 = 36 + k * 9, a0 = s * (0.52 + 0.03 * (k % 2)), a1 = s * (0.52 + 0.03 * ((k + 1) % 2)); if (y0 > 172) break; for (const o of [1, 2.2]) b.tube(onDam(a0, y0, o), onDam(a1, y0 + 9, o), 0.12, STEEL, 4); }
  // Two intake towers in the lake, just showing above the crest.
  for (const x of [-52, 52]) { b.box(14, 40, 14, PALE, [x, 178, -238], undefined, 0.3); b.box(17, 3, 17, CONCRETE, [x, 199, -238], undefined, 0.2); for (const e of [-4, 0, 4]) glow([x + e, 193, -230.9], [1.4, 2.4, 0.1], 0, [2.6, 1.5, 0.6]); }

  // Pines on the ledges.
  for (let i = 0, n = 0; i < 2600 && n < 760; i++) { const x = (hash(i, 71) * 2 - 1) * 260, z = -170 + 480 * hash(i, 72); if (abs(x) < 104 && z < BACK + 14) continue; const y = land(x, z), steep = hypot(land(x + 3, z) - y, land(x, z + 3) - y) / 3; if (steep > 1.15 || y > 175 && z < -60) continue; if (fbm(x / 26 + 31, z / 26, 3) < 0.4) continue; n++; const h = 5 + 8 * hash(i, 73) ** 2; for (let k = 0; k < 5; k++) { const q = k / 5, r = h * (0.17 - 0.13 * q) * (0.8 + 0.45 * hash(i, k + 80)); b.add(new THREE.ConeGeometry(r, h * 0.3, 7, 1, true), { ...PINE, c: PINE.c.map((v) => v * (0.7 + hash(i, k + 90))) as Vec3 }, [x + 0.25 * (hash(i, k) - 0.5), y + h * (0.24 + 0.17 * k), z], [0.12 * (hash(i, k + 5) - 0.5), k * 0.9 + hash(i, 74) * 3, 0.12 * (hash(i, k + 6) - 0.5)]); } }

  // Mixing position on the first cross aisle.
  b.box(10, 0.5, 6, DARK, [0, 0.25, 9]); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.tube([sx * 4.8, 0, 9 + sz * 2.8], [sx * 4.8, 3.6, 9 + sz * 2.8], 0.1, STEEL, 6); b.box(10.4, 0.25, 6.4, DARK, [0, 3.7, 9]); b.box(7, 0.95, 1, DARK, [0, 0.95, 7]); glow([0, 1.44, 6.9], [6.2, 0.03, 0.5], 0, [0.35, 0.5, 0.75]);
  for (const [x, z] of TOWERS) b.box(5, 1, 5, CONCRETE, [x, tier(z + 2.5) + 0.3, z]);
}

const block = (x: number, z: number, hx: number, hz: number, top: number, bottom = 0): Obstacle => ({ x, z, hx, hz, sin: 0, cos: 1, bottom, top });
const solid: Obstacle[] = [...Array.from({ length: (BACK - FOOT) / 2 }, (_, i) => block(0, FOOT + 2 * i + 1, WALL, 1, tier(FOOT + 2 * i + 1.5), -3)), ...TOWERS.map(([x, z]) => block(x, z, 2.7, 2.7, tier(z) + 12)), block(0, 9, 5.2, 3.3, 4)];

export const dam: Venue = {
  id: 'dam', en: 'The Dam', pt: 'Barragem',
  rig: { cx: 0, cy: 30, cz: -70, floor: DECK, halfWidth: 72, rest: 0.22, top: 60 },
  crowd: [{ x0: -HALF, x1: HALF, z0: FOOT, z1: BACK - 3, gap: 1.28, y: 0, rake: RAKE, face: [0, -70] }, { x0: -HALF, x1: HALF, z0: -29.6, z1: 11, gap: 0.92, y: 0, face: [0, -70] }],
  outside: (x, z) => abs(abs(x) - 36) < 1.6 || abs(z - 78) < 1.4 || abs(z - 140) < 1.4 || (z > 11 && z < FOOT) || (abs(x) < 6.6 && abs(z - 9) < 4.6) || (x > 70 && abs(z - PORTAL.z) < 3) || TOWERS.some(([a, c]) => abs(a - x) < 4.2 && abs(c - z) < 4.2),
  cameras: {
    crowd: { pos: [-20, tier(62) + 3.6, 62], look: [2, 62, -130], fov: 74 }, wide: { pos: [14, tier(194) + 16, 196], look: [0, 74, -120], fov: 60 },
    drone: { pos: [84, 86, 34], look: [-14, 50, -112], fov: 62 }, stage: { pos: [1.6, DESK + 5.5, -53], look: [0, 21, 60], fov: 84 },
  },
  mirror: { y: WATER, rect: [-100, -205, 100, -34], wet: 1 }, far: 1100,
  ground: 'void', sky: 'desert', skyLight: [0.02, 0.026, 0.045], air: 0.02, room: null, haze: 0.0095, fog: 0.00045, bounds: [-104, -205, 104, 205], walk: [-WALL + 0.6, -33.4, WALL - 0.6, BACK - 1],
  scene: (shared) => falls(shared, { land, water: WATER, towers: TOWERS.filter(([, z]) => z > 0).map(([x, z]) => [x - Math.sign(x) * 4, tier(z) + 26, z] as Vec3) }), decor, solid,
  build() {
    const k = new StageKit(), aim = (p: Vec3, q: Vec3): [number, number] => { const v = new THREE.Vector3(...q).sub(new THREE.Vector3(...p)).normalize(); return [(atan2(v.x, v.z) * 180) / PI, (asin(v.y) * 180) / PI]; };
    k.add('deck', 'deck', [0, DECK / 2, -46], { s: [30, DECK, 22] }); k.add('deck', 'bay', [0, DECK / 2, -77], { s: [22, DECK, 40.6] }); k.add('deck', 'riser', [0, (DECK + DESK) / 2, -46], { s: [14, DESK - DECK, 9] });
    k.add('booth', 'booth', [0, DESK, -43.6], { s: [1.5, 1, 1] }); k.add('barrier', 'barrier', [0, 0, -31], { s: [2 * HALF, 1, 1] });
    // On the bridge, 60 m up: a wall of beams over the audience.
    for (let i = -19; i <= 19; i++) { const p: Vec3 = [i * 3.6, 60, -84.4]; k.add('beam', 'bridge', p, { r: FLOOR, aim: aim(p, [p[0] * 2.3, 120 + 40 * cos(p[0] / 24), 60]) }); }
    // From the crest, 180 m up, down on the crowd.
    k.mirror((s) => { for (let i = 0; i < 9; i++) { const p = onDam(s * (0.5 + i * 0.03), DAM.h + 1.4, 1.6); k.add('beam', 'crest', p, { r: FLOOR, aim: aim(p, [s * (14 + i * 7), 6, -10 + i * 14]) }); } });
    // On the steps of the piers.
    for (const x of PIERS) for (const [y, z] of [[15, -60], [30, -66.4], [44, -74]]) for (const s of [-1.3, 1.3]) { const p: Vec3 = [x + s, y, z]; k.add(y === 30 ? 'spot' : 'beam', y === 30 ? 'spots' : 'piers', p, { r: FLOOR, aim: aim(p, [x * 1.5 + s * 14, y === 15 ? 16 : y === 30 ? 9 : 70, 70]) }); }
    // Washes in the bays, on the deck and the curb.
    for (const i of [-2, -1, 1, 2]) for (const s of [-1, 1]) { const p: Vec3 = [i * GATES.bay + s * 8, 3.7, -60]; k.add('wash', 'bays', p, { r: FLOOR, aim: aim(p, [i * GATES.bay + s * 4, 34, -76]) }); }
    for (let i = -7; i <= 7; i++) { const p: Vec3 = [i * 10.4, 1.1, -34.2]; k.add('wash', 'curb', p, { r: FLOOR, aim: aim(p, [i * 9.6, 30, -80]) }); }
    for (let i = -2; i <= 2; i++) for (const s of [-1, 0, 1]) k.add(s ? 'strobe' : 'blinder', s ? 'strobes' : 'blinders', [i * GATES.bay + s * 7, 56.6, -83.2], { aim: [(-i * GATES.bay) / 8, -14] });
    for (const x of PIERS) k.add('blinder', 'blinders', [x, 22, -63.7], { aim: [-x / 6, -2] });
    k.mirror((s) => {
      for (let i = 0; i < 5; i++) { const p: Vec3 = [s * 13.6, DECK, -37 - i * 4]; k.add('beam', 'deck beams', p, { r: FLOOR, aim: aim(p, [s * (30 + i * 22), 110, 40 - i * 10]) }); }
      for (let i = 0; i < 4; i++) k.add('laser', 'lasers', [s * (9 + i * 18), 60.2, -83.9], { aim: [s * -4, -9 + i] });
      for (let i = 0; i < 6; i++) k.add('flame', 'flames', [s * (20 + i * 9), 1.1, -34.6], { s: [2.2, 1, 1] }); for (let i = 0; i < 2; i++) k.add('flame', 'flames', [s * (11 - i * 5), DECK, -35.6], { s: [1.6, 1, 1] });
      for (let i = 0; i < 3; i++) k.add('co2', 'co2', [s * (24 + i * 15), 1.1, -34.6], { r: [10, 0, s * 6] });
      k.add('spark', 'sparks', [s * 8.5, DECK, -36.4], { s: [1.2, 1, 1] }); k.add('confetti', 'confetti', [s * 13.8, DECK, -36], { r: [30, 0, s * -10] });
      // Shells made for a wall this size: each opens about eighty metres wide.
      for (const a of [0.09, 0.26, 0.42]) k.add('firework', 'fireworks', onDam(s * a, DAM.h + 0.2, -4), { s: [3.6, 1, 1] });
      for (let i = 0; i < 5; i++) k.add('speaker', 'subs', [s * (19 + i * 12), 0, -32.6], { s: [1, 1, 1], content: 'sub' });
    });
    for (const [x, z] of TOWERS) {
      const y = tier(z + 2.5) + 0.8, s = Math.sign(x), top = y + (z < 0 ? 34 : 26); for (const [a, c] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) k.truss('towers', [x + a, y, z + c], [x + a, top, z + c], { width: 0.5 });
      for (const c of [-1.5, 1.5]) k.truss('towers', [x - 1.9, top + 0.25, z + c], [x + 1.9, top + 0.25, z + c], { width: 0.5 }); k.truss('towers', [x - s * 3.6, top + 0.8, z], [x + s * 1.9, top + 0.8, z], { width: 0.5 });
      k.add('speaker', z < 0 ? 'pa' : 'delay', [x - s * 3, top + 0.5, z], { s: [z < 0 ? 22 : 14, 1, 1], content: 'array', r: [0, s * -14, 0] });
      for (const c of [-0.8, 0.8]) { const p: Vec3 = [x + c, top + 0.5, z - 1.5]; k.add('beam', 'tower beams', p, { r: FLOOR, aim: aim(p, [-s * 40, 90, z - 60]) }); }
    }
    return { id: 'dam', items: k.items };
  },
};
