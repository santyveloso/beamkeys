/**
 * The world map, drawn by hand in code: every venue is a few pen strokes that follow its real shape.
 * Pure functions that return point lists, so the map needs no image files.
 */
import type { StageId } from '../core/types';

export type P = [number, number];
export type Stroke = P[];
/** Units of the sheet: 1600 × 900. */
export const SHEET: P = [1600, 900];
export const SPOTS: Record<StageId, P> = {
  street: [800, 452], festival: [800, 118], club: [668, 330], warehouse: [640, 450], cafe: [676, 556], arena: [936, 318], loops: [968, 420], lattice: [950, 518], monolith: [930, 622],
  helix: [342, 186], shards: [430, 402], eightball: [252, 604], cellar: [548, 668], well: [420, 772], paperbark: [1300, 372], wicker: [1262, 610], dunes: [1086, 782], salt: [760, 790],
};
const { sin, cos, PI } = Math;
const curve = (n: number, f: (t: number) => P): Stroke => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const circle = (x: number, y: number, r: number, ry = r, from = 0, turn = 1.04): Stroke => curve(22, (t) => [x + cos(from + t * 2 * PI * turn) * r, y + sin(from + t * 2 * PI * turn) * ry]);
const line = (...p: P[]): Stroke => p;
const both = (f: (s: number) => Stroke[]): Stroke[] => [...f(-1), ...f(1)];
/** Bezier with one control point. */
const bow = (a: P, c: P, b: P, n = 12): Stroke => curve(n, (t) => [(1 - t) ** 2 * a[0] + 2 * t * (1 - t) * c[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * c[1] + t * t * b[1]]);

/** Strokes around (0, 0), about 110 wide. y points down, the ground is at 30. */
export const DOODLES: Record<StageId, Stroke[]> = {
  street: [],
  // Seven ribs lean over the stage.
  festival: [bow([0, 30], [6, -20], [0, -46]), ...both((s) => [bow([s * 14, 30], [s * 30, -14], [s * 20, -42]), bow([s * 28, 30], [s * 52, -4], [s * 42, -30]), bow([s * 42, 30], [s * 70, 8], [s * 64, -14])]), line([-24, 30], [24, 30])],
  // Low box with a beam through the door.
  club: [line([-34, 30], [-34, -12], [34, -12], [34, 30], [-34, 30]), line([-34, -12], [-24, -22], [44, -22], [34, -12]), line([44, -22], [44, 18], [34, 30]), line([-8, 30], [-8, 8], [8, 8], [8, 30])],
  // Brick shed: gable, big arch, mirror ball.
  warehouse: [line([-40, 30], [-40, -8], [0, -28], [40, -8], [40, 30], [-40, 30]), curve(10, (t) => [cos(PI + t * PI) * 13, 30 + sin(PI + t * PI) * 26]), circle(0, -11, 5)],
  // Awning, cup.
  cafe: [line([-26, 30], [-26, -4], [26, -4], [26, 30], [-26, 30]), curve(24, (t) => [-30 + t * 60, -4 + Math.abs(sin(t * PI * 4)) * 8]), line([-26, -4], [-20, -18], [20, -18], [26, -4]), line([6, 30], [6, 12], [18, 12], [18, 30])],
  arena: [circle(0, -8, 48, 17), circle(0, -8, 26, 7), ...both((s) => [bow([s * 48, -8], [s * 47, 18], [s * 34, 26])]), bow([-34, 26], [0, 36], [34, 26])],
  // One line, three loops.
  loops: [curve(70, (t) => { const a = t * 3 * 2 * PI - PI / 2; return [-46 + t * 92 + cos(a) * 17, 2 + sin(a) * 21]; })],
  lattice: ([[-18, -14], [18, -14], [0, 14], [-36, 14], [36, 14]] as P[]).map(([x, y]) => curve(6, (t) => [x + sin(t * 2 * PI) * 17, y - cos(t * 2 * PI) * 17])),
  // Weights that swing under one bar.
  monolith: [line([-40, -26], [40, -26]), ...[-30, -10, 10, 30].flatMap((x, i) => { const d = [-9, -5, 5, 9][i]; return [line([x, -26], [x + d, 16]), line([x + d - 6, 16], [x + d + 6, 16], [x + d + 5, 30], [x + d - 5, 30], [x + d - 6, 16])]; })],
  helix: [curve(60, (t) => [sin(t * PI * 6) * (30 - t * 6), 30 - t * 78]), curve(60, (t) => [-sin(t * PI * 6) * (30 - t * 6), 30 - t * 78])],
  shards: ([[-26, 14, -0.7, 34], [-8, 4, -0.2, 52], [14, 6, 0.35, 46], [30, 18, 0.9, 28]] as const).map(([x, y, a, l]) => { const dx = sin(a), dy = -cos(a), w = l * 0.16; return line([x, y], [x + dx * l * 0.6 - dy * w, y + dy * l * 0.6 + dx * w], [x + dx * l, y + dy * l], [x + dx * l * 0.6 + dy * w, y + dy * l * 0.6 - dx * w], [x, y]); }),
  // Balls on wires and cloth above them.
  eightball: [curve(28, (t) => [-52 + t * 104, -22 + sin(t * PI * 3) * 9]), curve(28, (t) => [-52 + t * 104, -34 + sin(t * PI * 3 + 0.8) * 9]), circle(-28, 10, 12), circle(4, 14, 16), circle(4, 10, 5.5), circle(34, 9, 11)],
  // Brick vault.
  cellar: [line([-36, 30], [-36, 4]), curve(16, (t) => [cos(PI + t * PI) * 36, 4 + sin(PI + t * PI) * 32]), line([36, 4], [36, 30], [-36, 30]), curve(14, (t) => [cos(PI + t * PI) * 23, 8 + sin(PI + t * PI) * 21]), line([-23, 8], [-23, 30]), line([23, 8], [23, 30])],
  well: [circle(0, -30, 30, 8), ...[-8, 12, 32].map((y) => curve(14, (t): P => [cos(PI - t * PI) * 30, y + sin(t * PI) * 8])), line([-30, -30], [-30, 32]), line([30, -30], [30, 32])],
  // Tent of sails between tree trunks.
  paperbark: [bow([-50, 6], [-18, -8], [0, -40]), bow([50, 6], [18, -8], [0, -40]), curve(24, (t) => [-50 + t * 100, 6 + Math.abs(sin(t * PI * 3)) * 9]), line([-34, 12], [-34, 30]), line([34, 12], [34, 30]), line([0, 14], [0, 30])],
  // Flame of woven cane.
  wicker: [bow([-20, 30], [-34, -6], [2, -48]), bow([20, 30], [26, -4], [2, -48]), bow([-8, 30], [-2, 0], [2, -48]), bow([8, 30], [14, 4], [2, -48]), bow([-24, 14], [0, 24], [22, 14], 8), bow([-22, -4], [0, 6], [20, -4], 8), bow([-14, -20], [0, -12], [14, -20], 8)],
  dunes: [curve(20, (t) => [-56 + t * 112, 30 - 10 * sin(t * PI)]), curve(24, (t) => [-50 + t * 94, 12 - 26 * sin(t * PI) + 9 * sin(t * PI * 3)]), curve(20, (t) => [-30 + t * 72, 14 - 12 * sin(t * PI) + 7 * sin(t * PI * 2.4)]), circle(-6, 0, 11, 6)],
  // Bowed mirror and its reflection.
  salt: [bow([-46, -28], [0, -14], [46, -28]), bow([-46, 14], [0, 4], [46, 14]), line([-46, -28], [-46, 14]), line([46, -28], [46, 14]), line([-23, -23], [-23, 9]), line([0, -21], [0, 8]), line([23, -23], [23, 9]), line([-40, 24], [-14, 24]), line([-4, 27], [30, 27]), line([-20, 33], [8, 33])],
};
/** Roads and paths between the places, through the same doors you walk through. */
export const ROADS: { to: StageId; path: Stroke; kind: 'road' | 'path' | 'stairs' }[] = [
  { to: 'festival', kind: 'road', path: bow([800, 256], [810, 224], [801, 190]) },
  { to: 'helix', kind: 'path', path: bow([752, 268], [560, 300], [404, 220], 20) },
  { to: 'eightball', kind: 'path', path: bow([770, 648], [640, 652], [560, 604], 14).concat(bow([560, 604], [450, 566], [322, 602], 14)) },
  { to: 'paperbark', kind: 'path', path: bow([1014, 576], [1150, 552], [1246, 412], 18) },
  { to: 'wicker', kind: 'path', path: bow([1014, 590], [1120, 604], [1214, 616], 14) },
  { to: 'dunes', kind: 'path', path: bow([1246, 672], [1236, 752], [1156, 778], 14) },
  { to: 'salt', kind: 'path', path: bow([1016, 800], [930, 828], [824, 800], 14) },
  { to: 'shards', kind: 'stairs', path: bow([592, 446], [540, 420], [482, 410], 10) },
  { to: 'cellar', kind: 'stairs', path: bow([664, 636], [650, 672], [602, 682], 8) },
  { to: 'well', kind: 'stairs', path: bow([516, 712], [490, 744], [462, 758], 8) },
];
/** Two kerbs, side streets, a shoreline on the left, hills on the right: just enough to know where you are. */
export const LAND: Stroke[] = [
  curve(10, (t) => [780 + sin(t * 5) * 2, 262 + t * 392]), curve(10, (t) => [820 + sin(t * 4 + 1) * 2, 262 + t * 392]),
  ...[392, 508].flatMap((y) => [line([720, y], [778, y]), line([822, y - 6], [880, y - 6])]),
  curve(40, (t) => [150 + 60 * sin(t * 5) + 24 * sin(t * 13), 40 + t * 820]),
  curve(16, (t) => [1420 + t * 130, 236 - 46 * sin(t * PI) - 12 * sin(t * PI * 3)]), curve(12, (t) => [1370 + t * 100, 262 - 34 * sin(t * PI)]),
  ...([[1376, 340], [1408, 392], [1208, 318], [1382, 440]] as P[]).flatMap(([x, y]) => [line([x, y + 20], [x, y]), circle(x, y - 10, 11)]),
  ...([[1360, 640], [1400, 690]] as P[]).map(([x, y]) => line([x - 34, y + 20], [x - 26, y - 14], [x - 8, y - 20], [x + 4, y + 2], [x + 22, y - 6], [x + 30, y + 20])),
  ...([[88, 300], [70, 500], [104, 720]] as P[]).map(([x, y]) => curve(12, (t) => [x - 24 + t * 48, y + sin(t * PI * 4) * 4])),
];

const hash = (n: number) => { const s = sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
/** A steady hand is never perfectly straight: resamples a stroke, lets it wander a little, and rounds the corners. */
export function pen(s: Stroke, seed: number, wobble = 1.5): string {
  const out: P[] = [];
  let run = 0;
  for (let i = 0; i < s.length - 1; i++) {
    const [ax, ay] = s[i], [bx, by] = s[i + 1], len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(len / 9));
    for (let k = 0; k < n; k++) { const t = k / n; out.push([ax + (bx - ax) * t, ay + (by - ay) * t]); }
  }
  out.push(s[s.length - 1]);
  const at = (v: number, o: number) => { const i = Math.floor(v), f = v - i, u = f * f * (3 - 2 * f); return (hash(i + seed * 17 + o) * (1 - u) + hash(i + 1 + seed * 17 + o) * u - 0.5) * 2 * wobble; };
  const p = out.map(([x, y], i): P => { if (i) run += Math.hypot(x - out[i - 1][0], y - out[i - 1][1]); return [x + at(run / 26, 0), y + at(run / 26, 91)]; });
  const f = (v: number) => v.toFixed(1);
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 1; i < p.length - 1; i++) d += `Q${f(p[i][0])} ${f(p[i][1])} ${f((p[i][0] + p[i + 1][0]) / 2)} ${f((p[i][1] + p[i + 1][1]) / 2)}`;
  const e = p[p.length - 1];
  return `${d}L${f(e[0])} ${f(e[1])}`;
}
