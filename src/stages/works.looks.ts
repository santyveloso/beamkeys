/**
 * The looks of The Works. Every beam is written the way it is seen: which head it leaves and where in the picture it goes,
 * in pixels of a 1280 x 720 frame taken from one of seven places in the room. `seen()` turns that into metres.
 * One side is written; the other is its mirror image, unless a line says `both: false`.
 */
import type { Glow, Lamp, Look, Looks, Thread } from '../core/looks';
import type { Vec3 } from '../core/types';

export const HALF = 26, H = 13.95, D = 62, BACK = -9;
export const ROW = { n: 24, half: 2.2, y: 7.2, z: 0 }, LAND = { half: 2.2, y: 9.45, z: 25.4 };
export const RED = '#ff6630', DEEP = '#ff1406', AMBER = '#ffa62c', WHITE = '#e9f0f5';

/** Where a picture was taken: height, distance from the stage, focal length and row of the horizon in pixels, and the middle of the room in it. */
export interface View { h: number; z: number; f: number; hor: number; cx: number }
export const VIEWS = {
  far: { h: 3.15, z: 46, f: 921, hor: 424, cx: 634 },
  high: { h: 5.15, z: 45.9, f: 1045, hor: 414, cx: 603 },
  back: { h: 3.65, z: 43.7, f: 1085, hor: 438, cx: 602 },
  mid: { h: 3.35, z: 28, f: 1085, hor: 425, cx: 614 },
  near: { h: 3.35, z: 28, f: 2080, hor: 411, cx: 616 },
  black1: { h: 3.15, z: 49.5, f: 921, hor: 431, cx: 620 },
  black2: { h: 3.15, z: 39, f: 921, hor: 415, cx: 620 },
  black3: { h: 3.15, z: 24.7, f: 921, hor: 379, cx: 626 },
} satisfies Record<string, View>;

/** Direction through a pixel, for a camera that looks up until the horizon is on its row. */
function through(v: View, px: number, py: number): Vec3 {
  const a = Math.atan((v.hor - 360) / v.f), y = (360 - py) / v.f, c = Math.cos(a), s = Math.sin(a);
  return [(px - v.cx) / v.f, y * c + s, y * s - c];
}
/** The point of the room behind a pixel: wall, ceiling or crowd, but never closer to the camera than it has to be. */
export function seen(v: View, px: number, py: number, front = BACK + 1): Vec3 {
  const d = through(v, px, py);
  let t = (v.z - front) / -d[2];
  if (d[2] >= 0) t = 1e3;
  if (Math.abs(d[0]) > 1e-6) t = Math.min(t, HALF / Math.abs(d[0]));
  t = Math.min(t, d[1] > 0 ? (H - v.h) / d[1] : (v.h - 1.4) / -d[1]);
  return [d[0] * t, v.h + d[1] * t, v.z + d[2] * t];
}
/** Pixel of a point, the other way round. */
export function pixel(v: View, p: Vec3): [number, number] {
  const a = Math.atan((v.hor - 360) / v.f), c = Math.cos(a), s = Math.sin(a), y = p[1] - v.h, z = p[2] - v.z, k = v.f / (y * s - z * c);
  return [v.cx + p[0] * k, 360 - (y * c + z * s) * k];
}

/** Moving heads, right-hand side. T: on the two trusses that run front to back. C: on the columns, far, middle and near. */
export const HEADS: Record<string, { group: 'x' | 'columns'; p: Vec3 }> = {
  T1: { group: 'x', p: [3.2, 9.3, 21.5] }, T2: { group: 'x', p: [3.2, 8.75, 18.2] }, T3: { group: 'x', p: [3.2, 8.35, 14.5] }, T4: { group: 'x', p: [3.2, 8.45, 7.5] },
  T5: { group: 'x', p: [3.2, 8.15, 5.5] }, T6: { group: 'x', p: [3.2, 9.4, 1.5] }, T7: { group: 'x', p: [2.6, 7.5, 0.3] }, T8: { group: 'x', p: [1.4, 6.15, 0.5] }, T9: { group: 'x', p: [5.2, 6.05, 0.5] },
  F1: { group: 'columns', p: [14.3, 5.85, 2] }, F2: { group: 'columns', p: [13.3, 5.65, 2] }, F3: { group: 'columns', p: [12.2, 4.95, 2] },
  M1: { group: 'columns', p: [14.5, 6.05, 14] }, M2: { group: 'columns', p: [13.7, 5.95, 14] }, M3: { group: 'columns', p: [12.9, 5.75, 14] },
  N1: { group: 'columns', p: [14.6, 6.25, 21] }, N2: { group: 'columns', p: [14.3, 5.45, 21] }, N3: { group: 'columns', p: [14.5, 6.35, 23.7] }, S1: { group: 'columns', p: [12.9, 6.95, 14] },
  // In the side rooms, beyond the columns, and between the columns.
  R1: { group: 'columns', p: [18.25, 7.73, 8] }, R2: { group: 'columns', p: [19.9, 8.1, 8] }, R3: { group: 'columns', p: [21.95, 8.57, 8] }, R4: { group: 'columns', p: [18.7, 7.66, 8] },
  P1: { group: 'columns', p: [12.7, 5.85, 0] }, P2: { group: 'columns', p: [13.3, 5.95, 0] }, P3: { group: 'columns', p: [13.8, 5.85, 0] }, P4: { group: 'columns', p: [17.45, 7.17, 0] },
};
/** Washes: on the wall behind the desk, on the far and the near crowd, and in the side rooms. */
export const WASHES: Record<string, { p: Vec3; to: Vec3 }> = {
  wall: { p: [2.6, 8.55, -1], to: [2, 3.0, -8.6] }, far: { p: [3.2, 8.25, 9], to: [5, 1.4, 6] }, near: { p: [13, 12.45, 13], to: [2, 1.4, 9] }, side: { p: [16.4, 8.45, 7], to: [23, 1.0, 5] },
};
export const LASERS: Record<string, { p: Vec3 }> = { mid: { p: [6.65, 7.1, 0.6] }, low: { p: [7.35, 4.75, 0.6] }, top: { p: [3.05, 9.55, 23.5] } };
/** Item ids, as `works.ts` creates them: left first, then right. */
const order = Object.keys(HEADS);
const headId = (name: string, s: number) => { const g = HEADS[name].group; return `${g}-${order.filter((k) => HEADS[k].group === g).indexOf(name) * 2 + (s < 0 ? 1 : 2)}`; };
const washId = (name: string, s: number) => `glow-${Object.keys(WASHES).indexOf(name) * 2 + (s < 0 ? 1 : 2)}`;
export const lampX = (i: number) => ((i / (ROW.n - 1)) * 2 - 1) * ROW.half;

type Px = [number, number];
/** End of a beam in the picture, brightness 0..1, width. */
type Beam = [number, number, number, number?];
interface Shot {
  view: View;
  /** Left-hand heads. */
  heads?: Record<string, Beam>;
  /** What the lamps of the row do, left to right; twelve entries are mirrored. `null` is dark; `'land'` goes to the row over the crowd. */
  row: ([number, number, number] | ['land', number] | null)[];
  color: string;
  /** What the smoke glows with, all over the room. */
  air?: [string, number];
  /** Width of the threads, and how fast they thin out. */
  wide?: number; fade?: number;
  /** Where the lit smoke ends, in metres. */
  top?: number;
  /** The same for the smoke of the whole room, when it hangs lower than the lit balls. */
  low?: number;
  /** Washes: brightness and colour. */
  wash?: Record<string, [number, string]>;
  /** Balls of lit smoke: pixel, depth in the room, radius in pixels, colour, brightness. */
  glow?: [number, number, number, number, string, number][];
  /** Beams of the lasers: where each one leaves the picture. `L` and `R` are not mirrored. */
  fans?: Record<string, { L?: Px[]; R?: Px[]; level: number }>;
  /** What colours the crowd without being seen: far, near. */
  people?: [string, number, string, number];
  /** Light on the brick wall behind the desk. */
  brick?: [string, number];
  /** Tubes and small lamps, in metres. */
  tubes?: [Vec3, Vec3, string, number][];
}
const sub = (a: Vec3, b: Vec3): Vec3 => { const x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2], n = Math.hypot(x, y, z); return [x / n, y / n, z / n]; };
const flip = (p: Vec3): Vec3 => [-p[0], p[1], p[2]];
/** A point a little further along the same line in the picture, so a beam that leaves the frame does not end at its edge. */
const beyond = (v: View, from: Vec3, u: number, w: number): Px => { const a = pixel(v, from), k = u <= 0 || u >= 1268 || w <= 0 ? 1.25 : 1; return [a[0] + (u - a[0]) * k, a[1] + (w - a[1]) * k]; };

function look(q: Shot): Look {
  const lamps: Record<string, Lamp> = {}, threads: Thread[] = [], glows: Glow[] = [], v = q.view;
  for (const [name, [u, w, level, zoom]] of Object.entries(q.heads ?? {})) {
    const from = flip(HEADS[name].p), to = seen(v, ...beyond(v, from, u, w), v.z > 30 && (u <= 0 || u >= 1268) ? 14 : undefined);
    const long = v.z > 30 && name[0] === 'T' && (u <= 0 || u >= 1268);
    for (const s of [-1, 1]) lamps[headId(name, s)] = { dir: s < 0 ? sub(to, from) : sub(flip(to), flip(from)), level: long ? Math.min(1, level * 1.25) : name[0] !== 'T' && name[0] !== 'S' && v.z > 30 ? level * 0.8 : Math.min(1, level * (v === VIEWS.near ? 0.45 : v.z <= 30 ? 1.25 : 0.6)), color: WHITE, zoom: (zoom ?? 1) * (long ? 2.6 : name === 'S1' ? 1.1 : v.z <= 30 ? 1.45 : name[0] === 'T' ? (v === VIEWS.back || v === VIEWS.high ? 1.1 : 0.95) : 0.75) };
  }
  for (const [name, [level, color]] of Object.entries(q.wash ?? {})) for (const s of [-1, 1]) { const a = WASHES[name]; lamps[washId(name, s)] = { dir: s > 0 ? sub(a.to, a.p) : sub(flip(a.to), flip(a.p)), level, color }; }
  for (let i = 0; i < ROW.n; i++) {
    const mirrored = q.row.length <= 12 && i >= 12, r = q.row[mirrored ? 23 - i : i];
    if (!r) continue;
    const from: Vec3 = [lampX(mirrored ? 23 - i : i), ROW.y, ROW.z];
    const to: Vec3 = r[0] === 'land' ? [(from[0] / ROW.half) * LAND.half, LAND.y, LAND.z] : seen(v, ...beyond(v, from, r[0], r[1] as number), v === VIEWS.near ? 3 : undefined);
    const dir = sub(to, from);
    lamps[`row-${i + 1}`] = { dir: mirrored ? flip(dir) : dir, level: (r[0] === 'land' ? r[1] : r[2]) as number, color: q.color };
  }
  for (const [name, { L, R, level }] of Object.entries(q.fans ?? {})) for (const s of [-1, 1]) {
    const from = s < 0 ? flip(LASERS[name].p) : LASERS[name].p, ends = s < 0 ? L : R;
    if (ends) for (const [u, w] of ends) threads.push({ group: name, from, to: seen(v, ...beyond(v, from, u, w), 14), color: WHITE, level });
    else for (const [u, w] of L!) { const a = flip(from); threads.push({ group: name, from, to: flip(seen(v, ...beyond(v, a, u, w), 14)), color: WHITE, level }); }
  }
  for (const [a, b, color, level] of q.tubes ?? []) { threads.push({ group: 'tubes', from: a, to: b, color, level }); if (Math.abs(a[0] + b[0]) > 0.01) threads.push({ group: 'tubes', from: flip(a), to: flip(b), color, level }); }
  for (const [u, w, z, r, color, level] of [...(q.glow ?? []), ...(v === near ? [[82, 396, 0, 26, DEEP, 0.5] as [number, number, number, number, string, number]] : [])]) {
    const d = through(v, u, w), t = (z - v.z) / d[2], at: Vec3 = [d[0] * t, v.h + d[1] * t, z], size = (r / v.f) * (v.z - z);
    glows.push({ group: 'tubes', at, size, color, level, top: q.top ?? H + 1 });
    if (Math.abs(u - v.cx) > 8) glows.push({ group: 'tubes', at: flip(at), size, color, level, top: q.top ?? H + 1 });
  }
  const [a, m, b, n] = q.people ?? [DEEP, 0, DEEP, 0];
  return { lamps, threads, glows, air: q.air, top: q.low ?? q.top, wide: q.wide, fade: q.fade, lights: [{ at: [0, 5, 15], color: a, level: m }, ...(v.z > 30 && m > 0 ? [-1, 1].map((s) => ({ at: [s * 9, 5, 17] as Vec3, color: a, level: m * 0.45 })) : []), { at: [0, 6, v === VIEWS.near ? 13 : v.z - 5], color: b, level: n }, ...(q.brick ? [-1, 1].map((s) => ({ at: [s * 2.6, 6.6, BACK + 2.4] as Vec3, color: q.brick![0], level: q.brick![1] })) : [])] };
}

const { far, high, back, mid, near } = VIEWS;
const all = (n: number, f: (i: number) => [number, number, number] | ['land', number] | null) => Array.from({ length: n }, (_, i) => f(i));
/** Ten threads out of twenty-four. */
const few = all(12, (i) => ([1, 4, 7, 10].includes(i) ? ['land', 0.2] : null));
/** Tubes along the trusses between two depths. */
const along = (z0: number, z1: number, color = AMBER, level = 1.4, y = 8.25): [Vec3, Vec3, string, number][] => [-0.04, -0.02, 0, 0.02, 0.04].map((e) => [[3.2 + e, y, z0], [3.2 + e, y, z1], color, level * 0.16]);
/** A thin line of light between two pixels of a picture, at one depth in the room. */
const drawn = (v: View, z: number, lines: [number, number, number, number][], color: string, level: number) => lines.map(([u0, w0, u1, w1]): [Vec3, Vec3, string, number] => {
  const at = (u: number, w: number): Vec3 => { const d = through(v, u, w), t = (z - v.z) / d[2]; return [d[0] * t, v.h + d[1] * t, z]; };
  return [at(u0, w0), at(u1, w1), color, level];
});
const EXITS: [Vec3, Vec3, string, number][] = [];

export const SHOTS: Record<string, Shot> = {
  /** Red sheet up to the row over the crowd, white cage in front of it, amber smoke. */
  curtain: {
    air: ['#78601c', 0.2], people: [DEEP, 42, AMBER, 1.5], view: back, color: RED, row: all(12, (i) => ['land', i < 5 ? 0.95 : 0.62]),
    heads: { T1: [830, 520, 0.8], T2: [516, 515, 0.95], T4: [446, 515, 0.8], T5: [390, 520, 0.72], T6: [0, 78, 0.95], T7: [0, 310, 0.95], T8: [235, 415, 0.5], M1: [385, 515, 0.55, 1], M2: [165, 515, 0.5, 1], M3: [140, 515, 0.5, 1], F1: [242, 435, 0.5, 1], F2: [246, 435, 0.5, 1], F3: [250, 435, 0.5, 1] },
    wash: { side: [0.1, DEEP] },
    glow: [[600, 260, 6, 1015, '#a05010', 0.148], [388, 126, 27, 150, AMBER, 0.2], [494, 444, 0, 157, AMBER, 0.259], [602, 495, 2, 410, DEEP, 0.094], [20, 410, 6, 364, DEEP, 0.174], [602, 160, 10, 1100, '#8a5510', 0.025]],
    tubes: [...along(27, 28), [[4.4, 3.05, 0.2], [4.4, 3.75, 0.2], AMBER, 2.4], ...[0, 0.05].map((e): [Vec3, Vec3, string, number] => [[-2.2, 7.03 - e, 0.1], [2.2, 7.03 - e, 0.1], WHITE, 2]), ...drawn(back, -3, [414, 420, 426, 432].map((w): [number, number, number, number] => [1060, w, 1134, w]), DEEP, 0.3), ...EXITS],
  },
  /** The flood: red side rooms behind the columns, two wide white cones across the sheet. */
  flood: {
    air: ['#90301c', 0.12], people: [DEEP, 45, DEEP, 4], view: high, color: '#ff6a3a', row: all(12, () => ['land', 0.9]),
    heads: { T1: [140, 0, 0.95], T4: [580, 346, 0.7], T5: [546, 515, 0.72], T6: [542, 505, 0.66], T7: [345, 515, 0.5], T8: [465, 510, 0.45], S1: [1120, 60, 2, 2.25], M1: [610, 455, 0.36, 1.1], F1: [330, 505, 0.4, 1], F2: [316, 505, 0.4, 1], F3: [485, 515, 0.4, 1], R1: [-84, 312, 0.7, 1.6], R4: [-84, 341, 0.5, 1.3], R2: [-84, 362, 0.55, 1.4], R3: [-84, 380, 0.5, 1.3], P1: [309, 492, 0.75, 1.4], P2: [308, 492, 0.65, 1.3], P3: [306, 492, 0.65, 1.3], P4: [232, 385, 0.6, 1.4] },
    brick: ['#c88a3a', 17], wash: { wall: [0.1, AMBER], side: [0.12, DEEP] },
    glow: [[208, 411, -7.5, 85, '#ffa030', 2.6], [208, 411, -7.5, 34, '#ffd070', 2], [66, 408, -2, 62, '#ff9a28', 2.2], [66, 408, -2, 24, '#ffd070', 1.6], [230, 100, 10, 609, '#8a90a0', 0.103], [150, 410, 5, 334, DEEP, 0.723], [230, 412, -8, 133, '#ff3a0e', 1.184], [1140, 412, -8, 133, '#ff3a0e', 0.79], [490, 285, 12, 150, AMBER, 0.2], [595, 215, 14, 629, '#8a90a0', 0.13], [540, 425, -8, 150, '#c08a3a', 0.04], [603, 430, -8, 220, '#c08a3a', 0.03], [603, 385, -2, 287, AMBER, 0.114]],
    tubes: [...[0.6, 1.9, 3.1].map((x): [Vec3, Vec3, string, number] => [[x - 0.1, 6.3, -8.4], [x + 0.1, 6.3, -8.4], '#ffc060', 2]), ...[-0.05, 0, 0.05].map((e): [Vec3, Vec3, string, number] => [[-3.1, 9.55 + e, 16], [3.1, 9.55 + e, 16], WHITE, 3]),
      // The side rooms, beyond the columns: two hot lamps and a lit window. The beams there are heads of their own.
      ...drawn(high, -2, [[993, 411, 1003, 411], [1138, 408, 1142, 408]], '#ffe6a8', 3), ...drawn(high, 6, [[1201, 418, 1202, 442], [1208, 418, 1209, 442], [1201, 418, 1208, 418]], '#ff8a20', 0.28), ...EXITS],
  },
  /** The sheet stands up and leans. */
  lean: {
    air: ['#78581c', 0.2], people: [DEEP, 8, AMBER, 9], view: mid, color: RED, row: all(24, (i) => [484 + 6.61 * i, 0, i > 16 ? 1 : i < 4 ? 0.8 : 0.5]),
    heads: { M3: [520, 480, 0.8, 7], M1: [300, 610, 0.34, 0.8] },
    wash: { wall: [0.12, DEEP] },
    glow: [[425, 190, 8, 150, AMBER, 0.1], [505, 300, 1, 120, AMBER, 0.08], [614, 200, 2, 900, '#a05010', 0.05], [614, 425, -7, 260, DEEP, 0.035]],
    tubes: [...along(7.6, 7.95), [[7.85, 4.8, 14], [7.98, 2.25, 14], WHITE, 1], [[8.52, 5, 14], [8.54, 2.2, 14], WHITE, 1], ...Array.from({ length: 48 }, (_, i): [Vec3, Vec3, string, number] => [[-4.6, 2.5 + i * 0.052, -8.4], [4.6, 2.5 + i * 0.052, -8.4], DEEP, 0.016]), ...[0.4, 1.9, 3.1].map((x): [Vec3, Vec3, string, number] => [[x - 0.13, 6.11, 0.2], [x + 0.13, 6.11, 0.2], '#ffe2b4', 1.2]), ...EXITS],
  },
  /** Three knots along the row. */
  knots: {
    air: ['#70601c', 0.15], fade: -0.22, people: [AMBER, 3, '#b8602a', 16.2], view: near, color: RED, row: all(24, (i) => { const k = i % 8, u = 452 + 14.2 * i; return [u + [17, 36, 36, -24, -38, -48, -36, -8][k], 0, k > 2 && k < 6 ? 0.4 : 0.62]; }),
    heads: { T7: [0, 265, 0.75], T6: [0, 448, 0.9], T3: [-20, 200, 0.4, 1.8] },
    wash: {  }, glow: [[616, 120, 2, 1500, '#7a4410', 0.16], [375, 66, 0, 280, AMBER, 0.15]], tubes: [...along(-0.9, 1.5, AMBER, 1, 8.2), ...EXITS],
  },
  /** A tent with a pole. */
  tent: {
    air: ['#80481c', 0.13], fade: -0.22, people: [DEEP, 4, DEEP, 19], view: near, color: RED, row: all(24, (i) => (i === 12 ? null : i === 11 ? [608, 0, 0.62] : i < 11 ? [[417, 427, 437, 447, 457, 467, 477, 486, 495, 503, 510][i], 0, 0.46 + 0.015 * i] : [1232 - [417, 427, 437, 447, 457, 467, 477, 486, 495, 503, 510][23 - i], 0, 0.46 + 0.015 * (23 - i)])),
    heads: { F1: [600, 480, 1.1, 5], F3: [300, 535, 1.3, 1.1] },
    wash: {  }, glow: [[616, 120, 2, 1500, '#7a4410', 0.16], [345, 65, 0, 420, AMBER, 0.16], [430, 180, 0, 400, DEEP, 0.05]],
    tubes: [...along(-0.6, 1.6, AMBER, 1, 8.25), ...[0, 0.12].map((e): [Vec3, Vec3, string, number] => [[2.75, 8.2 + e / 2, 0.4], [3.1, 8.2 + e / 2, 0.4], AMBER, 1.8]), ...EXITS],
  },
  /** Every other lamp to the other side. */
  net: {
    air: ['#70601c', 0.15], fade: -0.22, people: [AMBER, 3, '#b8602a', 16.2], view: near, color: RED, row: all(12, (i) => [[405, 562, 438, 588, 468, 612, 498, 644, 526, 674, 555, 704][i], 0, i % 3 === 0 ? 0.95 : 0.72]),
    heads: { T7: [795, 605, 0.55, 0.45], T5: [1280, 318, 0.55, 0.7] },
    wash: {  }, glow: [[616, 120, 2, 1500, '#7a4410', 0.16], [375, 66, 0, 280, AMBER, 0.15]], tubes: [...along(-0.9, 1.5, AMBER, 1, 8.2), ...EXITS],
  },
  /** A few white threads, red smoke around the desk, a low X. */
  few: {
    air: ['#c01008', 0.12], low: 7, top: 10.6, fade: -0.05, people: [DEEP, 40, DEEP, 3], view: { ...far, cx: 622 }, color: WHITE, row: few,
    heads: { T1: [545, 226, 0.4], T2: [95, 305, 0.8], T3: [475, 495, 0.9, 0.65], T4: [782, 468, 0.9, 0.6], T5: [310, 376, 0.85], T6: [732, 462, 0.6], T7: [548, 372, 0.5], N3: [0, 304, 0.42, 0.55], N1: [0, 386, 0.47, 0.55], N2: [0, 444, 0.42, 0.55], M1: [322, 468, 0.68, 0.55], M2: [192, 480, 0.68, 0.55], M3: [175, 382, 0.59, 0.55], F1: [372, 465, 0.51, 0.55], F3: [425, 462, 0.34, 0.55] },
    wash: { wall: [0.05, DEEP] }, glow: [[524, 272, 10, 102, '#ff8a20', 0.46], [526, 286, 10, 218, '#ff3a0a', 0.632], [622, 365, -2, 957, DEEP, 0.258]], tubes: [...along(9, 17, '#ff6a2a', 1.4), ...EXITS],
  },
  /** The white X. */
  cross: {
    air: ['#c01008', 0.05], top: 7.8, fade: -0.05, people: [DEEP, 26, DEEP, 0], view: { ...far, cx: 630 }, color: WHITE, row: few,
    heads: { T1: [765, 540, 0.9, 0.7], T2: [0, 154, 0.97], T3: [408, 498, 0.95], T4: [730, 505, 0.85, 0.6], T5: [0, 336, 0.95], N3: [0, 295, 0.59, 0.55], N1: [0, 360, 0.36, 0.55], N2: [0, 485, 0.3, 0.5], M1: [278, 482, 0.64, 0.55], M2: [170, 462, 0.64, 0.55], M3: [176, 374, 0.59, 0.55], F1: [360, 445, 0.26, 0.55] },
    wash: { wall: [0.05, DEEP] }, glow: [[630, 405, -3, 368, DEEP, 0.508], [555, 350, 0, 64, DEEP, 0.179]],
    tubes: [[[5.4, 2.15, 0], [5.4, 4.75, 0], '#ff5a1e', 2.4], [[4.8, 7.05, 0], [5, 7.05, 0], DEEP, 2], [[3.4, 7.15, 0], [3.6, 7.15, 0], DEEP, 2]],
  },
  /** Pillars and crossed swords, the row at rest. */
  pillars: {
    air: ['#c01008', 0.15], top: 10.6, low: 7, people: [DEEP, 28, DEEP, 3], view: { ...far, cx: 623 }, color: WHITE, row: all(12, () => null),
    heads: { T4: [546, 468, 0.7], T5: [950, 478, 1], T6: [340, 455, 0.16], T7: [850, 490, 0.9], T8: [606, 468, 0.6], T9: [532, 468, 0.6], N3: [155, 455, 0.3, 0.55], M1: [315, 478, 0.68, 0.55], M2: [194, 468, 0.68, 0.55], M3: [174, 382, 0.59, 0.55], F1: [342, 455, 0.51, 0.55], F2: [392, 470, 0.59, 0.55], F3: [456, 470, 0.59, 0.55] },
    wash: { wall: [0.05, DEEP] }, glow: [[498, 268, 14, 102, '#ff8a20', 0.431], [508, 280, 11, 278, '#ff3208', 0.712], [623, 350, -2, 1044, DEEP, 0.338]], tubes: [...along(12, 24, '#ff9a4a', 1.3, 7.85), [[-3.72, 9.35, 21.5], [-3.72, 8.5, 21.5], WHITE, 0.5], [[-3.72, 8.5, 21.5], [-3.72, 7.5, 21.5], WHITE, 0.16], ...[0.12, 0.3].map((x): [Vec3, Vec3, string, number] => [[x * 0.6, 9.95, 23.5], [x, 8.2, 23.5], WHITE, 0.018]), ...EXITS],
  },
  /** Open V, all white, straight past everybody. */
  open: {
    air: ['#c01008', 0.14], low: 7, top: 11.2, fade: -0.004, wide: 1.5, people: [DEEP, 40, DEEP, 3], view: far, color: WHITE, row: [[0, 150, 0.45], [0, 116, 0.56], [0, 76, 0.68], [0, 32, 0.74], [25, 0, 0.78], [95, 0, 0.78], [166, 0, 0.78], [242, 0, 0.76], [318, 0, 0.68], [395, 0, 0.58], [462, 0, 0.48], null],
    heads: { T1: [445, 232, 0.4], T3: [0, 265, 0.95], T4: [455, 488, 0.9, 0.6], T5: [205, 378, 1, 1.6], T6: [712, 488, 0.9, 0.7], T7: [555, 385, 0.35], N3: [130, 495, 0.55, 0.55], N1: [36, 405, 0.51, 0.55], N2: [0, 400, 0.47, 0.55], M1: [252, 488, 0.59, 0.55], M2: [170, 408, 0.55, 0.55], M3: [175, 358, 0.59, 0.55], F1: [346, 392, 0.34, 0.55] },
    wash: { wall: [0.05, DEEP] }, glow: [[516, 262, 13, 102, '#ff8a20', 0.517], [518, 265, 13, 242, '#ff3a0a', 0.853], [634, 355, -2, 928, DEEP, 0.218]], tubes: [...along(12, 21, '#ffb060', 2.2), ...EXITS],
  },
  /** The same row crossed: the left lamps go right. */
  burst: {
    air: ['#c01008', 0.08], low: 7, top: 9.4, fade: 0.012, wide: 1.25, people: [DEEP, 46, DEEP, 1.5], view: far, color: WHITE, row: [[737, 0, 0.8], [773, 0, 0.8], [809, 0, 0.8], [870, 0, 0.64], [940, 0, 0.58], [1030, 0, 0.58], [1120, 0, 0.61], [1210, 0, 0.64], [1268, 30, 0.72], [1268, 78, 0.8], [1268, 126, 0.8], [1268, 178, 0.8]],
    heads: { T3: [588, 286, 0.49], T4: [260, 485, 0.35], T5: [575, 495, 0.75], T6: [950, 490, 0.95, 1.3], T7: [595, 480, 0.61], T8: [350, 440, 0.4], N3: [125, 505, 0.21, 0.55], M1: [315, 525, 0.31, 0.55], M3: [262, 364, 0.42, 0.55], F1: [475, 505, 0.52, 0.55], F2: [318, 485, 0.39, 0.55] },
    wash: { wall: [0.05, DEEP] }, glow: [[543, 318, 6, 218, '#ff2408', 0.79], [634, 385, -2, 784, DEEP, 0.203]], fans: { top: { L: [[340, 0], [366, 0], [394, 0], [420, 0]], level: 0.16 } }, tubes: EXITS,
  },
  /** Nothing but threads: three pictures of the row and four lasers beside it. */
  threads: {
    fade: 0.02, view: VIEWS.black2, color: WHITE, row: [[242, 0, 0.44], [258, 0, 0.41], [292, 0, 0.37], [308, 0, 0.37], [364, 0, 0.68], [376, 0, 0.68], [445, 0, 0.37], [457, 0, 0.37], [538, 0, 0.37], [550, 0, 0.37], null, [622, 0, 0.68]],
    fans: { mid: { L: [[0, 268], [0, 212], [0, 185], [0, 152], [0, 128], [0, 102], [0, 75]], R: [[1280, 195], [1280, 60], [1275, 0], [1180, 0], [1110, 0], [1060, 0]], level: 0.187 }, low: { L: [[1280, 348], [1280, 312], [1280, 275], [1280, 238], [1280, 200]], R: [[0, 210], [0, 168], [0, 130], [0, 102], [0, 74]], level: 0.165 } },
  },
  knot: {
    fade: 0.02, view: VIEWS.black1, color: WHITE, row: all(24, (i) => { const r: Record<number, [number, number, number]> = { 23: [150, 0, 0.59], 21: [215, 0, 0.44], 19: [355, 0, 0.44], 16: [462, 0, 0.44], 11: [637, 0, 0.74], 7: [800, 0, 0.37], 4: [1030, 0, 0.67], 2: [1130, 0, 0.44], 1: [1215, 0, 0.63], 0: [1280, 20, 0.44] }; return r[i] ?? null; }),
    fans: { mid: { L: [[0, 78], [0, 22], [148, 0], [170, 0], [230, 0], [260, 0], [302, 0], [345, 0]], R: [[1280, 315], [1280, 270], [1280, 240], [1280, 190], [1280, 135], [1280, 75]], level: 0.187 }, low: { L: [[1280, 318], [1280, 240], [1280, 185], [1280, 135]], R: [[0, 76], [0, 38], [60, 0], [148, 0], [170, 0]], level: 0.176 } },
  },
  lattice: {
    fade: 0.035, view: VIEWS.black3, color: WHITE, row: all(24, (i) => { const r: Record<number, [number, number, number]> = { 23: [205, 0, 0.37], 20: [275, 0, 0.58], 17: [455, 0, 0.37], 14: [545, 0, 0.58], 11: [648, 0, 0.31], 8: [780, 0, 0.37], 5: [950, 0, 0.58], 2: [1280, 58, 0.57], 0: [1280, 78, 0.37] }; return r[i] ?? null; }),
    fans: { mid: { L: [[0, 14], [50, 0], [110, 0], [175, 0], [220, 0]], R: [[952, 0], [975, 0], [1000, 0], [1032, 0], [1062, 0]], level: 0.09 }, low: { L: [[1280, 140], [1280, 104], [1280, 66], [1280, 28], [1230, 0], [1130, 0]], R: [[0, 280], [0, 222], [0, 165], [0, 105], [0, 50], [0, 20]], level: 0.09 } },
  },
};

export const LOOKS: Looks = {
  row: 'row', land: LAND, rest: 'curtain', set: Object.fromEntries(Object.entries(SHOTS).map(([k, q]) => [k, look(q)])),
  keys: { tornado: 'flood', swirl: 'tent', sweepLeft: 'lean', sweepRight: 'few', wave: 'knots', fan: 'open', spiral: 'net', circle: 'pillars', cross: 'cross', breathe: 'burst', laserFan: 'threads', laserTunnel: 'knot', 'laserFan+laserTunnel': 'lattice' },
};
