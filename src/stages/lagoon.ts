/**
 * "Pink Lagoon": a cloud of white tubes on a pink salt lake by the sea, with a wall of round lamps and a floor of frosted glass.
 * After concept images supplied by the project owner; the place follows Hutt Lagoon in Western Australia.
 */
import * as THREE from 'three';
import type { Obstacle } from '../explore/walk';
import { hash, lerp, smooth } from '../core/math';
import type { Vec3 } from '../core/types';
import { along, lagoon as scene, type Lagoon, type Pipe, type Shell } from '../render/lagoon';
import type { Decor, Venue } from './index';
import { FLOOR, StageKit } from './kit';

const { abs, atan2, asin, floor, hypot, max, min, PI, sin } = Math;
export const WATER = -0.9;
const DECK = 1.2, SCREEN = { w: 24, h: 10.9, y: 7.45, z: -7.4 };

// ---------- The cloud ----------

/** Points measured on the second concept image: x, y in pixels, depth and radius in metres. */
type Row = [number, number, number, number];
const X = (px: number) => (px - 414) * 0.075, Y = (py: number) => (318 - py) * 0.085 + 0.9;
const pipe = (rows: Row[]): Pipe => ({ points: rows.map(([x, y, z]) => new THREE.Vector3(X(x), Y(y), z)), r: rows.map((q) => q[3]) });
const ARCH = pipe([[298, 322, 0.4, 0.3], [266, 300, -0.3, 0.62], [238, 268, -1.6, 1.1], [214, 218, -3, 1.55], [214, 164, -3.8, 1.75], [250, 128, -4.2, 1.8], [302, 126, -4.4, 1.7], [356, 146, -4.4, 1.5], [420, 158, -4.4, 1.4], [482, 152, -4.4, 1.5], [530, 126, -4.4, 1.75], [582, 112, -4.2, 1.9], [626, 136, -3.9, 1.9], [634, 190, -3.4, 1.65], [612, 244, -2, 1.3], [580, 288, -0.6, 0.8], [532, 322, 0.4, 0.3]]);
const CROWN = pipe([[196, 262, -8.2, 1.1], [184, 205, -8, 1.6], [184, 145, -7.7, 2], [214, 100, -7.6, 2.1], [262, 80, -7.6, 2], [298, 50, -7.6, 2.05], [344, 34, -7.6, 2.15], [386, 54, -7.6, 2.05], [412, 98, -7.2, 1.65], [444, 132, -6.9, 1.5], [492, 150, -6.6, 1.3]]);
const BUMP = pipe([[438, 112, -9.6, 1.1], [456, 92, -9.7, 1.3], [484, 88, -9.7, 1.35], [510, 106, -9.6, 1.3], [528, 134, -9.4, 1.1]]);
const LOW: Row[] = [[284, 322, -3.8, 0.35], [240, 296, -4.1, 0.9], [184, 284, -4.3, 1.25], [130, 294, -4.5, 1.45], [82, 292, -4.6, 1.6], [50, 262, -4.7, 1.7], [54, 224, -4.7, 1.7], [90, 206, -4.7, 1.6], [130, 224, -4.9, 1.4], [160, 256, -5.2, 1.05]];
const MID: Row[] = [[286, 322, -1, 0.3], [254, 300, -1.5, 0.65], [216, 276, -2.2, 1.1], [170, 260, -2.9, 1.35], [138, 230, -3.4, 1.5], [142, 198, -3.6, 1.55], [174, 184, -3.9, 1.45], [206, 198, -4.6, 1.1]];
const PUFF: Row[] = [[116, 222, -7.4, 1.1], [106, 186, -7.6, 1.45], [130, 156, -7.7, 1.55], [166, 156, -7.7, 1.45], [194, 182, -7.6, 1.1]];
/** The right side is a sibling of the left, not a copy. */
const right = (rows: Row[], dx: number, dy: number, k: number) => pipe(rows.map(([x, y, z, r]) => [828 - x + dx * smooth(260, 90, x), y + dy * smooth(260, 90, x), z, r * k]));
const PIPES = [ARCH, CROWN, BUMP, pipe(LOW), pipe(MID), pipe(PUFF), right(LOW, 4, 14, 1), right(MID, -10, -14, 1.04), right(PUFF, -18, 4, 0.95)];

const rim = (p: Pipe) => along(p, 0.42).map((q) => q.p);
const mid = (p: Pipe) => { const s = rim(p), b = new THREE.Box3().setFromPoints(s), c = b.getCenter(new THREE.Vector3()); return c; };
const point = (x: number, y: number): Shell['focus'] => [x, y, x, y];
const shellOf = (p: Pipe, focus: Shell['focus'], deep: number, hole: number): Shell => ({ rim: rim(p), focus, deep, hole, row: max(-1, min(1, mid(p).x / 26)) });
const SHELLS: Shell[] = [
  shellOf(ARCH, [-SCREEN.w / 2 + 0.4, 1.6, SCREEN.w / 2 - 0.4, 12.6], 3.4, 0), shellOf(CROWN, point(X(326), Y(134)), 2.6, 0.24), shellOf(BUMP, point(X(484), Y(138)), 1, 0.2),
  ...[3, 4, 5, 6, 7, 8].map((i) => { const c = mid(PIPES[i]); return shellOf(PIPES[i], point(c.x, c.y), 2, i === 5 || i === 8 ? 0.25 : 0.12); }),
];
/** Places on the inner edge of a tube, where the lamps sit: `n` of them, away from both ends. */
function seats(i: number, n: number, from = 0.12, to = 0.88): Vec3[] {
  const s = along(PIPES[i], 0.25), f = SHELLS[i].focus, c = new THREE.Vector3((f[0] + f[2]) / 2, (f[1] + f[3]) / 2, 0);
  const clear = (p: Vec3) => PIPES.every((o, j) => j === i || along(o, 0.5).every((q) => hypot(q.p.x - p[0], q.p.y - p[1], q.p.z - p[2]) > q.r + 0.45));
  return Array.from({ length: n }, (_, k) => { const q = s[Math.round(lerp(from, to, n > 1 ? k / (n - 1) : 0.5) * (s.length - 1))], side = new THREE.Vector3(0, 0, 1).cross(q.t).normalize(); if (side.dot(c.clone().sub(q.p)) < 0) side.negate(); return q.p.clone().addScaledVector(side, q.r * 0.8).add(new THREE.Vector3(0, 0, q.r * 0.62)).toArray() as Vec3; }).filter(clear);
}

// ---------- The place ----------

const noise = (x: number, y: number, k: number) => { const i = floor(x), j = floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return lerp(lerp(hash(i + j * 157, k), hash(i + 1 + j * 157, k), u), lerp(hash(i + (j + 1) * 157, k), hash(i + 1 + (j + 1) * 157, k), u), v); };
const fbm = (x: number, y: number, k: number) => noise(x, y, k) * 0.55 + noise(x * 2.07 + 3.1, y * 2.07 + 1.7, k + 1) * 0.3 + noise(x * 4.3 + 7.7, y * 4.3, k + 2) * 0.15;
/** Middle of the strip of dunes between lagoon and sea; far away it closes the bay. */
const strip = (z: number) => 97 + 12 * sin(z * 0.017 + 0.6) + 5 * sin(z * 0.05) - 0.0011 * min(0, z + 120) ** 2 * 0.55;
const sea = (x: number, z: number) => x - strip(z) - 27 - 7 * (noise(z / 22, 3.3, 41) - 0.5);
function land(x: number, z: number): number {
  const d = (x - strip(z)) / (29 + 9 * (noise(z / 30, 1, 51) - 0.5)), dune = z > -620 ? (1 - d * d) * (1.6 + 5.4 * fbm(x / 17, z / 23, 53)) + 1.2 * (1 - d * d) - 1.1 : -4;
  // Low hills around the far side of the lagoon.
  const far = max(smooth(-205, -330, z + 0.25 * x) * smooth(330, 60, x), smooth(-190, -330, x), smooth(170, 300, z) * smooth(60, -60, x)), hill = far * (2 + 19 * fbm(x / 110, z / 110, 57)) - 2.2;
  // A bank of salt that just breaks the surface on the left.
  const bank = 1.5 * fbm(x / 13, z / 13, 61) - 0.05 - hypot((x + 72) / 20, (z - 8) / 30) ** 2 * 1.4;
  return max(-4, dune, hill, WATER + bank - 0.35);
}
const GATE = { x: 66, z: 9 }, PIER = 1.9;
const shrubs: Lagoon['shrubs'] = [];
for (let i = 0; i < 5200 && shrubs.length < 1500; i++) { const z = 118 - 300 * hash(i, 71) ** 1.4, x = strip(z) + 58 * (hash(i, 72) - 0.5), y = land(x, z); if (y < 0.7 || fbm(x / 11, z / 11, 77) < 0.47 || abs(z - GATE.z) < 5 && x < 84) continue; const r = 0.35 + 1.1 * hash(i, 73) ** 2; shrubs.push([x, y + r * 0.15, z, r]); }

const PLAT = { x: 31, z0: 1.5, z1: 30 };
const plan: Lagoon = {
  screen: [SCREEN.w / 2 + 0.25, SCREEN.y + SCREEN.h / 2 + 0.25, SCREEN.z - 0.3],
  pipes: PIPES, shells: SHELLS, water: WATER, land, sea, shrubs,
  floors: [[-PLAT.x, PLAT.z0, PLAT.x, PLAT.z1]],
  lights: [{ shell: 0, p: [-13.2, 8, -3.6], power: 26, radius: 1.6 }, { shell: 0, p: [13.2, 8, -3.6], power: 26, radius: 1.6 }, { shell: 1, p: [X(320), Y(98), -6], power: 26, radius: 1.5 }, ...[3, 4, 6, 7].map((i) => { const c = mid(PIPES[i]); return { shell: i, p: [c.x, c.y, -2.8] as Vec3, power: 17, radius: 1.2 }; })],
};

const STEEL = { c: 0.32, rough: 0.35, metal: 0.9 }, DARK = { c: 0.045, rough: 0.6, metal: 0.4 }, CONCRETE = { c: 0.42, rough: 0.9, metal: 0 };
function rail(d: Decor, a: [number, number], b: [number, number]) {
  const L = hypot(b[0] - a[0], b[1] - a[1]), n = max(1, Math.round(L / 2)), at = (t: number, y: number): Vec3 => [lerp(a[0], b[0], t), y, lerp(a[1], b[1], t)];
  for (let i = 0; i <= n; i++) d.b.tube(at(i / n, -0.1), at(i / n, 1.1), 0.028, STEEL, 6);
  for (const y of [0.38, 0.74, 1.1]) d.b.tube(at(0, y), at(1, y), y > 1 ? 0.032 : 0.015, STEEL, 5);
}
/** Rails as segments, and the same ones in short pieces as obstacles. */
const RAILS: [[number, number], [number, number]][] = [
  [[-PLAT.x, PLAT.z1], [PLAT.x, PLAT.z1]], [[-PLAT.x, PLAT.z0], [-PLAT.x, PLAT.z1]], [[PLAT.x, PLAT.z0], [PLAT.x, GATE.z - PIER]], [[PLAT.x, GATE.z + PIER], [PLAT.x, PLAT.z1]],
  [[-PLAT.x, PLAT.z0], [-16, PLAT.z0]], [[16, PLAT.z0], [PLAT.x, PLAT.z0]], [[PLAT.x, GATE.z - PIER], [GATE.x, GATE.z - PIER]], [[PLAT.x, GATE.z + PIER], [GATE.x, GATE.z + PIER]],
];
const solidRails: Obstacle[] = RAILS.flatMap(([a, b]) => { const n = Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / 4), at = (t: number, k: 0 | 1) => lerp(a[k], b[k], t); return Array.from({ length: n }, (_, i) => ({ x: at((i + 0.5) / n, 0), z: at((i + 0.5) / n, 1), hx: abs(a[0] - b[0]) / n / 2 + 0.06, hz: abs(a[1] - b[1]) / n / 2 + 0.06, sin: 0, cos: 1, bottom: 0, top: 1.2 })); });

function decor(d: Decor) {
  const { b, line } = d;
  for (const [p, q] of RAILS) rail(d, p, q);
  // Rim and joists of the glass floor, on piles with concrete feet.
  const { x: H, z0, z1 } = PLAT;
  for (const z of [z0, z1]) b.box(2 * H + 0.3, 0.32, 0.18, STEEL, [0, -0.17, z]); for (const s of [-1, 1]) b.box(0.18, 0.32, z1 - z0, STEEL, [s * H, -0.17, (z0 + z1) / 2]);
  for (let x = -H + 6.2; x < H; x += 6.2) b.box(0.12, 0.3, z1 - z0, STEEL, [x, -0.2, (z0 + z1) / 2]);
  const pile = (x: number, z: number, y: number, r = 0.16) => b.tube([x, WATER - 0.6, z], [x, y, z], r, DARK, 8).add(new THREE.CylinderGeometry(r * 2.6, r * 3, 0.5, 14), CONCRETE, [x, WATER + 0.12, z]);
  for (let x = -H + 0.4; x <= H; x += (2 * H - 0.8) / 8) for (const z of [z0 + 0.5, 11, 20.5, z1 - 0.4]) pile(x, z, -0.3);
  // Piers to both sides; the one on the right reaches the dunes.
  for (const [a, e] of [[H, GATE.x + 8], [-H - 60, -H]]) { b.box(e - a, 0.12, 2 * PIER, { c: 0.1, rough: 0.8, metal: 0 }, [(a + e) / 2, -0.07, GATE.z]); for (const s of [-1, 1]) b.box(e - a, 0.24, 0.14, DARK, [(a + e) / 2, -0.2, GATE.z + s * PIER]); for (let x = a + 2; x < e - 1; x += 4) for (const s of [-1, 1]) pile(x, GATE.z + s * (PIER - 0.2), -0.1, 0.1); }
  rail(d, [-H - 60, GATE.z - PIER], [-H, GATE.z - PIER]); rail(d, [-H - 60, GATE.z + PIER], [-H, GATE.z + PIER]);
  for (let x = H + 2; x < GATE.x; x += 4) for (const s of [-1, 1]) line([x, 0.03, GATE.z + s * (PIER - 0.12)], [x + 0.6, 0.03, GATE.z + s * (PIER - 0.12)], 0.04, [3, 1.9, 1.4]);
  // The stage stands in the water too.
  for (let x = -15; x <= 15; x += 5) for (const z of [-8.6, -3, 1]) pile(x, z, 0.1, 0.2);
  // Feet under the outer tubes, from the lowest points down to the lake bed.
  for (const i of [3, 6]) { const s = along(PIPES[i], 0.5).filter((q) => q.p.y - q.r < 1.6 && q.r > 0.8); for (let k = 0; k < s.length; k += 5) { const { p, r } = s[k]; pile(p.x, p.z, p.y - r * 0.7, 0.2); b.box(1.1, 0.28, 1.4, DARK, [p.x, p.y - r - 0.02, p.z]); } }
  // Masts behind the cloud hold its upper tubes.
  for (const i of [1, 2, 5, 8]) { const s = along(PIPES[i], 0.5); for (const t of i === 1 ? [0.1, 0.9] : [0.12, 0.88]) { const q = s[Math.round(t * (s.length - 1))], z = min(q.p.z, -8.9), top = q.p.y - q.r * 0.3; pile(q.p.x, z, top, 0.13); if (q.p.z - z > 0.1) b.tube([q.p.x, top, z], [q.p.x, top, q.p.z], 0.11, DARK, 6); b.tube([q.p.x, WATER - 0.6, z - 4.5], [q.p.x, top * 0.75, z], 0.08, DARK, 6).add(new THREE.CylinderGeometry(0.34, 0.4, 0.5, 14), CONCRETE, [q.p.x, WATER + 0.12, z - 4.5]); } }
  // Backing of the lamp wall.
  b.box(SCREEN.w + 0.5, SCREEN.h + 0.5, 0.35, DARK, [0, SCREEN.y, SCREEN.z - 0.35]);
}

export const lagoon: Venue = {
  id: 'lagoon', en: 'Pink Lagoon', pt: 'Lagoa Rosa',
  rig: { cx: 0, cy: 11, cz: -5, floor: DECK, halfWidth: 24, rest: 0.2, top: 24 },
  crowd: [{ x0: -14, x1: 14, z0: 4.4, z1: 22, gap: 0.82, y: 0, face: [0, -5] }, { x0: -29.5, x1: 29.5, z0: 3.6, z1: 28.6, gap: 1.7, y: 0, face: [0, -5] }],
  outside: (x, z) => abs(x) > PLAT.x - 0.9 || z < 3.4 || z > PLAT.z1 - 1 || (x > 25 && abs(z - GATE.z) < 2.4),
  cameras: {
    crowd: { pos: [0, 3.4, 25], look: [0, 9.2, -5], fov: 62 }, wide: { pos: [-25, 7.5, 36], look: [2, 8.6, -5], fov: 58 },
    drone: { pos: [0, 33, 94], look: [0, 6.6, -4], fov: 32 }, stage: { pos: [0.5, DECK + 2.7, -5.9], look: [0, 1.8, 14], fov: 76 },
  },
  mirror: { y: WATER, rect: [-95, -20, 74, 32], wet: 1 },
  ground: 'void', sky: 'day', skyLight: [0.42, 0.54, 0.74], room: null, haze: 0.005, fog: 0, bounds: [-38, -24, 72, 98], walk: [-PLAT.x, 1.6, GATE.x + 3, PLAT.z1],
  scene: (shared) => scene(shared, plan), decor, solid: solidRails,
  build() {
    const k = new StageKit(), aim = (p: Vec3, q: Vec3): [number, number] => { const v = new THREE.Vector3(...q).sub(new THREE.Vector3(...p)).normalize(); return [(atan2(v.x, v.z) * 180) / PI, (asin(v.y) * 180) / PI]; };
    k.add('deck', 'deck', [0, DECK / 2, -4], { s: [32, DECK, 11] });
    k.add('booth', 'booth', [0, DECK, -2.6], { s: [1, 1, 1] });
    k.add('barrier', 'barrier', [0, 0, 3.1], { s: [30, 1, 1] });
    k.add('screen', 'screens', [0, SCREEN.y, SCREEN.z], { s: [SCREEN.w, SCREEN.h, 0.2], content: 'lamps' });
    const top = k.truss('truss', [-13.1, 13.4, -6.2], [13.1, 13.4, -6.2], { width: 0.6 });
    for (const s of [-1, 1]) for (const z of [-6.2, -8]) k.truss('truss', [s * 12.8, DECK, z], [s * 12.8, 13.1, z], { width: 0.45 });
    k.hang('spot', 'bridge', top, 9, (p) => [p.x * 1.6, -38 + abs(p.x)], { from: 0.06, to: 0.94 });
    // Lamps all along the inner edge of the tubes.
    const fan = (group: string, i: number, n: number, from?: number, to?: number) => seats(i, n, from, to).forEach((p, j) => { const c = SHELLS[i].focus, mx = (c[0] + c[2]) / 2, u = (p[0] - mx) / 12; k.add('beam', group, p, { r: [-90, 0, 0], aim: aim(p, [p[0] * 1.5 + u * 5 + (hash(j, i) - 0.5) * 4, 3 + p[1] * 0.75, 34]) }); });
    fan('arch', 0, 34, 0.17, 0.83); fan('crown', 1, 18, 0.16, 0.9); fan('bump', 2, 5);
    for (const [g, l, r, n] of [['low', 3, 6, 10], ['mid', 4, 7, 8], ['puffs', 5, 8, 5]] as [string, number, number, number][]) { fan(g, l, n); fan(g, r, n); }
    k.mirror((s) => {
      for (let i = 0; i < 5; i++) { const p: Vec3 = [s * (5.2 + i * 2.2), DECK, 0.6 - i * 0.2]; k.add('beam', 'deck lights', p, { r: FLOOR, aim: aim(p, [s * (8 + i * 9), 26, 22 - i * 3]) }); }
      for (let i = 0; i < 4; i++) { const p: Vec3 = [s * (6.4 + i * 2.6), DECK, -1.4]; k.add('wash', 'washes', p, { r: FLOOR, aim: aim(p, [s * (9 + i * 5), 12 - i * 1.5, -5]) }); }
      for (let i = 0; i < 2; i++) k.add('strobe', 'strobes', [s * (4 + i * 6), 12.9, -5.85], { r: [-12, 0, 0] });
      k.add('blinder', 'blinders', [s * 9.6, DECK + 0.5, 0.9], { aim: [s * 8, 6] });
      k.add('laser', 'lasers', [s * 7.4, DECK + 0.14, 0.9], { aim: [s * 5, 9] }); k.add('laser', 'lasers', [s * 12.8, 13.9, -6.2], { aim: [s * -8, -4] });
      k.add('speaker', 'pa', [s * 12.9, 12.95, -5.2], { s: [12, 1, 1], content: 'array', r: [0, s * -6, 0] }); for (let i = 0; i < 2; i++) k.add('speaker', 'subs', [s * (12.6 + i * 1.4), DECK, 0.2], { s: [1, 1, 1], content: 'sub' });
      for (let i = 0; i < 3; i++) k.add('flame', 'flames', [s * (4.4 + i * 4), DECK, 1.15], { s: [0.8, 1, 1] });
      k.add('co2', 'co2', [s * 6.2, DECK, 1.1], { r: [16, 0, s * 10] }); k.add('co2', 'co2', [s * 10.4, DECK, 1.1], { r: [16, 0, s * 16] }); k.add('spark', 'sparks', [s * 3.2, DECK, 1.1], { s: [0.8, 1, 1] });
      k.add('confetti', 'confetti', [s * 11.4, DECK, 1], { r: [30, 0, s * -8] }); k.add('firework', 'fireworks', [s * 11, DECK, -9]);
    });
    for (const s of [-1, 1]) k.truss('truss', [s * 12.9, 13.15, -6.2], [s * 12.9, 13.15, -4.7], { width: 0.35 });
    return { id: 'lagoon', items: k.items };
  },
};
