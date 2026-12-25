/**
 * "Wicker": a flame of woven cane in a red canyon, lit by basket lanterns at dusk.
 * Everything is code: each cane is a tube that follows the two edges of its flame. Based on concept images supplied by the project owner.
 */
import * as THREE from 'three';
import type { V3 } from '../core/cloth';
import { hash, lerp, smooth } from '../core/math';
import type { Vec3 } from '../core/types';
import { FINISH, type ModelBuilder } from '../render/builder';
import type { Drape, FabricPlan } from '../render/fabric';
import { DOORS } from './doors';
import { fence } from './grounds';
import type { Decor, Venue } from './index';
import { FLOOR, StageKit } from './kit';

const DECK = 1.5;
type P2 = [number, number];
/** A flame is the space between two curves drawn from the ground to the tip. */
interface Flame { l: P2[]; r: P2[]; z: number; roll: number; flip?: boolean }
const FLAMES: Flame[] = [
  // The tall one: rises on the left, sweeps over the desk and turns back up into the tip.
  { l: [[-9.4, 0], [-9.9, 3.6], [-7.4, 8.2], [-3.4, 12], [-2.7, 16], [-0.6, 20], [2.7, 22.4]], r: [[-6.5, 0], [-6.9, 3.4], [-3.6, 7.3], [2.2, 8.7], [4.2, 12.2], [1.3, 17], [2.75, 22.3]], z: 0.6, roll: 0.72 },
  { l: [[6.5, 0], [7, 3.2], [5, 6.2], [2.4, 8], [1, 8.9]], r: [[9.4, 0], [9.9, 3.7], [8, 8], [5.2, 11.2], [3, 12.8]], z: -0.1, roll: 0.62 },
  ...[-1, 1].map((s): Flame => ({ flip: s < 0, l: [[9.9, 0], [10.2, 4], [7.4, 8.3], [4.5, 12], [4.9, 15.2], [7.8, 16.4], [10, 14.6], [9.3, 12.6], [8.5, 12.5]], r: [[12.9, 0], [13, 4.4], [10.4, 8.5], [7.6, 11.4], [7.2, 13.2], [7.8, 14], [8.6, 13.8], [8.7, 13], [8.45, 12.6]], z: s < 0 ? -0.6 : 0.2, roll: 0.62 })),
  ...[-1, 1].map((s): Flame => ({ flip: s < 0, l: [[13.1, 0], [13, 4.6], [11.4, 7.6], [10.3, 10], [10.7, 12.2], [12.6, 13.1], [14.3, 12], [13.9, 10.8]], r: [[21.8, 0], [18.8, 4.7], [15.4, 7.2], [13.4, 8.8], [12, 10.2], [12, 11.2], [12.7, 11.6], [13.4, 11.1]], z: -1, roll: 0.55 })),
];
const CANE: Vec3[] = [[0.47, 0.37, 0.24], [0.4, 0.31, 0.2], [0.55, 0.43, 0.28], [0.32, 0.24, 0.155]];
const finish = (i: number) => ({ c: CANE[i % 4], rough: 10.72, metal: 0 });
const curve = (p: P2[], s: number) => new THREE.CatmullRomCurve3(p.map(([x, y]) => new THREE.Vector3(x * s, y, 0)), false, 'centripetal');

function weave(b: ModelBuilder, f: Flame, id: number) {
  const s = f.flip ? -1 : 1, L = curve(f.l, s), R = curve(f.r, s), N = 44, a = new THREE.Vector3(), c = new THREE.Vector3();
  /** Point on the flame: u from ground to tip, v from edge to edge. The middle bulges towards the audience. */
  const at = (u: number, v: number, out = 0) => { L.getPoint(u, a); R.getPoint(u, c); const w = a.distanceTo(c); return new THREE.Vector3().lerpVectors(a, c, v).setZ(f.z + Math.sin(v * Math.PI) * Math.min(0.9, w * 0.22) + out - u * 1.4); };
  // Rolled edges: canes laid side by side around half a pipe.
  for (const e of [0, 1]) for (let k = 0; k < 18; k++) {
    const phi = (k / 17) * Math.PI, pts: THREE.Vector3[] = [];
    for (let i = 0; i <= N; i++) { const u = i / N; L.getPoint(u, a); R.getPoint(u, c); const w = Math.max(a.distanceTo(c), 0.05), ro = Math.min(f.roll, w * 0.27) * (1 + 0.05 * Math.sin(u * 40 + k * 2 + id)), v = (ro * (1 - Math.cos(phi))) / w; pts.push(at(u, e ? 1 - v : v, Math.sin(phi) * ro * 1.15)); }
    b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), N, 0.075, 5), finish(k * 3 + e + Math.floor(hash(k, id) * 4)));
  }
  // Bindings around the rolls.
  for (const e of [0, 1]) for (let i = 1; i < 26; i++) {
    const u = i / 26, pts: THREE.Vector3[] = []; L.getPoint(u, a); R.getPoint(u, c); const w = Math.max(a.distanceTo(c), 0.05), ro = Math.min(f.roll, w * 0.27);
    for (let k = 0; k <= 8; k++) { const phi = (k / 8) * Math.PI, v = (ro * (1 - Math.cos(phi))) / w; pts.push(at(u, e ? 1 - v : v, Math.sin(phi) * ro * 1.15 + 0.07)); }
    b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.03, 4), finish(3));
  }
  // Open lattice in between: two diagonals and a crossbar, like the back of a cane chair.
  const rows = Math.round((L.getLength() + R.getLength()) / 2 / 0.66);
  for (let i = 0; i < rows; i++) {
    const u0 = i / rows, u1 = (i + 1) / rows; L.getPoint(u0, a); R.getPoint(u0, c); const w = a.distanceTo(c), ro = Math.min(f.roll, w * 0.27), lo = (ro * 1.7) / w, open = w * (1 - 2 * lo); if (open < 0.35) continue;
    const n = Math.max(1, Math.round(open / 0.66)), V = (k: number) => lo + ((1 - 2 * lo) * k) / n, t = (p: THREE.Vector3, q: THREE.Vector3, r: number, j: number) => b.tube(p.toArray() as V3, q.toArray() as V3, r, finish(j), 4);
    for (let k = 0; k < n; k++) { t(at(u0, V(k)), at(u1, V(k + 1)), 0.036, k); t(at(u0, V(k + 1)), at(u1, V(k)), 0.036, k + 1); t(at((u0 + u1) / 2, V(k)), at((u0 + u1) / 2, V(k + 1)), 0.028, k + 2); }
    t(at(u0, lo), at(u0, 1 - lo), 0.034, i);
  }
}
/** Woven tunnel: arches one behind the other, tied by long canes. */
function vault(b: ModelBuilder, x: number, rx: number, ry: number, z0: number, z1: number) {
  const arc = (k: number, z: number, g = 1): V3 => { const t = (k / 22) * Math.PI; return [x + Math.cos(t) * rx * g, Math.sin(t) ** 0.85 * ry * g, z]; };
  for (let z = z0, i = 0; z > z1; z -= 0.3, i++) b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 23 }, (_, k) => new THREE.Vector3(...arc(k, z + 0.06 * Math.sin(k + i), 1 + 0.012 * (i % 3))))), 30, i % 4 ? 0.034 : 0.065, 5), finish(i));
  for (let k = 0; k <= 22; k++) for (let z = z0; z > z1 + 1.5; z -= 1.68) { b.tube(arc(k, z), arc(Math.min(22, k + 1), z - 1.68), 0.035, finish(k), 4).tube(arc(k, z), arc(Math.max(0, k - 1), z - 1.68), 0.035, finish(k + 1), 4); }
}

/** Value noise with three octaves; enough to carve rock. */
function rough(x: number, y: number) { let s = 0, a = 0.55; for (let o = 0; o < 4; o++) { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); s += a * lerp(lerp(hash(i, j + o * 57), hash(i + 1, j + o * 57), u), lerp(hash(i, j + 1 + o * 57), hash(i + 1, j + 1 + o * 57), u), v); a *= 0.5; x = x * 2.03 + 5.1; y = y * 2.03 + 1.7; } return s; }
/** Foot of the canyon wall on one side, from behind the audience to the gap at the far end. */
const FOOT = (s: number) => new THREE.CatmullRomCurve3([[52, 150], [40, 95], [33, 62], [28.5, 32], [27, 8], [25, -12], [17, -27], [10, -44], [9, -70], [16, -110], [40, -170]].map(([x, z], i) => new THREE.Vector3(s * (x + (s > 0 ? (i % 2) * 2.5 : (i % 3) * 1.6)), 0, z)));
function canyon(b: ModelBuilder, s: number) {
  const path = FOOT(s), N = 230, B = 17, p = new THREE.Vector3(), t = new THREE.Vector3(), top = (u: number) => (27 + 15 * rough(u * 9 + s * 7, 3)) * (0.75 + 0.25 * Math.sin(u * Math.PI));
  /** What does not depend on the height, worked out once per step along the path. */
  const steps = Array.from({ length: N + 1 }, (_, i) => { const u = i / N, k = path.getLength() * u; path.getPointAt(u, p); path.getTangentAt(u, t); return { x: p.x, z: p.z, nx: -t.z * -s, nz: t.x * -s, k, high: top(u), bend: rough(k * 0.05, 9) * 2.4, foot: rough(k * 0.2, 4) }; });
  /** Rock face: deep vertical clefts, and layers that stick out by different amounts. */
  const at = (i: number, h: number): V3 => {
    const { x, z, nx, nz, k, high, bend, foot } = steps[i], y = h * high;
    const cleft = Math.abs(rough(k * 0.075 + s * 31, y * 0.012) - 0.5) * 2, layer = Math.floor(y * 0.62 + bend), out = 5.2 * (1 - Math.min(1, cleft * 3.2)) - 2 * hash(layer, 5 + s) - 1.9 * rough(k * 0.33, y * 0.42 + s * 9) - h * h * 6 + (h < 0.12 ? -(0.12 - h) * 26 * foot : 0);
    return [x + nx * out * s * s, y, z + nz * out];
  };
  for (let j = 0; j < B; j++) {
    // One layer of stone, with its own shade of red.
    const g = new THREE.BufferGeometry(), pos: number[] = [], idx: number[] = [], M = 4;
    for (let m = 0; m <= M; m++) for (let i = 0; i <= N; i++) pos.push(...at(i, (j + m / M) / B));
    for (let m = 0; m < M; m++) for (let i = 0; i < N; i++) { const a = m * (N + 1) + i, d = a + N + 1; if (s > 0) idx.push(a, d, a + 1, a + 1, d, d + 1); else idx.push(a, a + 1, d, a + 1, d + 1, d); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const flat = g.toNonIndexed(); flat.computeVertexNormals();
    const q = 0.75 + 0.5 * hash(j, 12); b.add(flat, { c: [0.33 * q, 0.175 * q + 0.02 * hash(j, 3), 0.125 * q], rough: 9.92, metal: 0 });
  }
  // Table land on top.
  const g = new THREE.BufferGeometry(), pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= N; i++) { const e = at(i, 1); for (let m = 0; m <= 6; m++) pos.push(e[0] + s * m * m * 4, e[1] + (m ? 2.4 * rough(i * 0.12 + m * 3, m) * Math.min(1, m / 2) : 0), e[2]); }
  for (let i = 0; i < N; i++) for (let m = 0; m < 6; m++) { const a = i * 7 + m, d = a + 7; if (s > 0) idx.push(a, d, a + 1, a + 1, d, d + 1); else idx.push(a, a + 1, d, a + 1, d + 1, d); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const flat = g.toNonIndexed(); flat.computeVertexNormals(); b.add(flat, { c: [0.33, 0.16, 0.09], rough: 9.95, metal: 0 });
}

// Burlap shades hang between wires on both sides, like steps that lead to the flame.
const drapes: Drape[] = [];
const WIRES: [V3, V3][] = [];
for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
  const z = 6 + i * 6.4, y = 11.6 - i * 0.25, A: V3 = [s * 7.6, y + 0.5, z], B: V3 = [s * 27.5, y + 5, z + 1.5], N = 13;
  const P = (u: number, d: number): V3 => [lerp(A[0], B[0], 0.12 + u * 0.62), lerp(A[1], B[1], 0.12 + u * 0.62) - 0.5 * Math.sin(u * Math.PI), lerp(A[2], B[2], 0.12 + u * 0.62) + d];
  WIRES.push([[A[0], A[1], A[2]], [B[0], B[1], B[2]]], [[A[0], A[1], A[2] + 3.6], [B[0], B[1], B[2] + 3.6]]);
  drapes.push({ cols: N, rows: 7, dye: i % 2 ? [0.46, 0.27, 0.12] : [0.56, 0.36, 0.17], opacity: 0.86, slack: 1.02, weight: 1.6, fine: [3, 3], gather: [0.02, 0.5], at: (c, r) => { const p = P(c / (N - 1), (r / 6) * 3.6); return [p[0], p[1] - 0.9 * Math.sin((r / 6) * Math.PI), p[2]]; }, pinned: (c, r) => (r === 0 || r === 6) && c % 2 === 0 });
}
const fabric: FabricPlan = { drapes, centre: [0, 0], wind: 0.9 };

function decor(d: Decor) {
  const { b, lantern, lamp } = d;
  fence(d, [[-24, 58.6], [24, 58.6]], DOORS.wicker);
  FLAMES.forEach((f, i) => weave(b, f, i));
  vault(b, 0, 6.6, 7.5, 0.4, -7.6); for (const s of [-1, 1]) vault(b, s * 16.1, 2.6, 4.3, 0.5, -5);
  for (const s of [-1, 1]) canyon(b, s);
  // Desk of raw logs, log railings, plank deck.
  const LOG = { c: [0.34, 0.2, 0.11] as Vec3, rough: 3.82, metal: 0 };
  for (let i = 0; i < 17; i++) b.tube([-3 + i * 0.375, DECK, -1.62], [-3 + i * 0.375 + 0.05 * Math.sin(i * 3), DECK + 1.02, -1.62], 0.09, LOG, 7);
  for (const [x, y, x2, y2] of [[-3.2, 1.02, 3.2, 1.06], [-3.1, 0.1, 0, 0.98], [3.1, 0.1, 0, 0.98], [-3.1, 0.5, 3.1, 0.46]]) b.tube([x, DECK + y, -1.46], [x2, DECK + y2, -1.46], 0.1, LOG, 7);
  for (let i = 0; i < 36; i++) b.box(0.33, 0.05, 6.6, { c: [0.3 + 0.08 * hash(i, 1), 0.18, 0.1], rough: 3.78, metal: 0 }, [-6 + i * 0.343, DECK + 0.025, -3.6], undefined, 0);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { b.tube([s * 5.8, DECK, -6 + i * 1.3], [s * 5.8, DECK + 1.1, -6 + i * 1.3], 0.08, LOG, 7); if (i < 3) for (const y of [0.55, 1.05]) b.tube([s * 5.8, DECK + y, -6 + i * 1.3], [s * 5.8, DECK + y, -4.7 + i * 1.3], 0.06, LOG, 7); }
  // Boulders at the feet of the flame and scree along the walls.
  const rock = (x: number, y: number, z: number, r: number, i: number) => { const g = new THREE.IcosahedronGeometry(r, 1), q = g.getAttribute('position'); for (let k = 0; k < q.count; k++) { const m = 0.78 + 0.4 * hash(Math.round(q.getX(k) * 90 + q.getY(k) * 47), Math.round(q.getZ(k) * 71) + i); q.setXYZ(k, q.getX(k) * m, q.getY(k) * m * 0.75, q.getZ(k) * m); } g.computeVertexNormals(); const c = 0.8 + 0.5 * hash(i, 9); b.add(g, { c: [0.34 * c, 0.17 * c, 0.105 * c], rough: 9.92, metal: 0 }, [x, y, z], [0, i, 0]); };
  for (let i = 0; i < 44; i++) { const s = i % 2 ? 1 : -1; rock(s * (20 + 4.4 * hash(i, 1)), 0.2 + 0.4 * hash(i, 2), 1.8 - 6 * hash(i, 3), 0.35 + 0.65 * hash(i, 4), i); }
  for (const s of [-1, 1]) { const path = FOOT(s); for (let i = 0; i < 120; i++) { const p = path.getPointAt(0.14 + 0.62 * hash(i, 21 + s)); rock(p.x - s * (0.4 + 3.2 * hash(i, 22) ** 2), 0.1, p.z, 0.25 + 1.1 * hash(i, 23) ** 2, i + 60); } }
  // Lanterns on long wires from wall to wall.
  for (const [p, q] of WIRES) b.tube(p, q, 0.016, FINISH.darkAlu, 4);
  let n = 0;
  for (let i = 0; i < 9; i++) {
    const z = 3 + i * 5, y = 17.4 + 1.6 * Math.sin(i * 2.2), Q = (u: number): V3 => [lerp(-29, 29, u), y - 3.4 * Math.sin(u * Math.PI), z + 2.4 * (u - 0.5)];
    for (let k = 0; k < 14; k++) b.tube(Q(k / 14), Q((k + 1) / 14), 0.018, FINISH.darkAlu, 4);
    for (let k = 0; k < 7; k++) { const u = 0.1 + 0.8 * ((k + 0.25 + 0.5 * hash(n, 1)) / 7), p = Q(u); if (i < 2 && Math.abs(p[0]) < 7) { n++; continue; } const len = 1.4 + 4.6 * hash(n, 2), r = 0.34 + 0.52 * hash(n, 3) ** 1.6; b.tube(p, [p[0], p[1] - len, p[2]], 0.01, FINISH.black, 4); lantern([p[0], p[1] - len - r, p[2]], r, 0.75 + 0.5 * hash(n, 4)); n++; }
  }
  for (const [x, y, z] of [[-13, 10, 8], [13, 10, 8], [-10, 11, 22], [10, 11, 22], [0, 12, 32], [-19, 9, 32], [19, 9, 32]] as V3[]) lamp([x, y, z], [19, 11, 5.4], 2.4);
  // Warm uplight that hides at the feet of the canes.
  for (const s of [-1, 1]) { lamp([s * 8, 0.9, 2.7], [19, 7.6, 2.2], 0.9); lamp([s * 12, 0.9, 2.5], [14, 5.6, 1.7], 0.9); lamp([s * 16.1, 1.2, -1.4], [13, 4.8, 1.3], 0.8); }
  // Embers inside the weave, so the flame glows from within.
  for (const [x, y, z] of [[-1.2, 10.4, -0.9], [1.3, 16.4, -1.5]]) lamp([x, y, z], [15, 5.2, 1.2], 0.9);
  for (const s of [-1, 1]) lamp([s * 8.8, 8.4, -1.2], [13, 4.6, 1.1], 0.9);
  lamp([0, 5, -5.4], [18, 9, 4], 1.4); lamp([0, 3.9, -1], [9, 6, 4], 1);
}

export const wicker: Venue = {
  id: 'wicker', en: 'Wicker', pt: 'Vime',
  rig: { cx: 0, cy: 8, cz: 0, floor: DECK, halfWidth: 20, rest: 0.22, top: 14 },
  crowd: [{ x0: -19, x1: 19, z0: 5.4, z1: 31, gap: 0.92, y: 0 }, { x0: -22, x1: 22, z0: 31, z1: 46, gap: 2.3, y: 0, mingle: true }],
  outside: (x, z) => z > 44 && Math.abs(x - 6) < 1.5,
  cameras: {
    crowd: { pos: [0.6, 2.8, 29], look: [0, 9.4, -2], fov: 62 }, wide: { pos: [-17, 4.2, 26], look: [1.5, 8.6, -2], fov: 64 },
    drone: { pos: [-5, 25, 49], look: [0.5, 5.5, -4], fov: 56 }, stage: { pos: [0.5, DECK + 2.7, -7.2], look: [0, 6.2, 10], fov: 88 },
  },
  mirror: { y: DECK, rect: [-6, -7.2, 6, -0.4], wet: 0 },
  ground: 'field', soil: [0.38, 0.23, 0.15], room: null, sky: 'late', skyLight: [0.25, 0.2, 0.235], bounce: 1.0, floorRough: 3.65, haze: 0.017, dust: 0.006, fog: 0.0028, bounds: [-44, -40, 44, 80], walk: [-21, 3.6, 21, 60],
  fabric, decor,
  build() {
    const k = new StageKit();
    k.add('deck', 'deck', [0, DECK / 2, -3.7], { s: [12.4, DECK, 6.8] });
    k.add('booth', 'booth', [0, DECK, -2.3], { s: [1.15, 1, 1] });
    k.add('barrier', 'barrier', [0, 0, 4.4], { s: [30, 1, 1] });
    for (let i = 0; i < 6; i++) { const a = ((i + 1) / 7) * Math.PI; k.add('spot', 'arch', [Math.cos(a) * 5.7, Math.sin(a) * 6.3 + 0.2, -0.7], { aim: [Math.cos(a) * -24, -24] }); }
    k.mirror((s) => {
      k.add('speaker', 'pa', [s * 12.6, 11.4, 0.7], { s: [6, 1, 1], content: 'array', r: [0, s * -6, 0] });
      for (let i = 0; i < 2; i++) k.add('speaker', 'pa', [s * (15.4 + i * 1.4), 0, -1.6], { s: [1, 2, 1], content: 'sub' });
      // Delay towers by the cliffs carry the moving heads.
      for (const [x, z] of [[20.5, 9], [21.5, 27]]) { const t = k.truss('towers', [s * x, 0, z], [s * x, 9.5, z], { width: 0.6 }); void t; for (let i = 0; i < 3; i++) k.add('beam', 'canyon', [s * (x - 0.7), 5.4 + i * 1.6, z], { aim: [s * (-118 + i * 14), 6 + i * 10] }); }
      for (let i = 0; i < 4; i++) k.add('wash', 'embers', [s * [6.9, 9.6, 13, 19.4][i], 0.25, 3.2], { r: FLOOR, aim: [180 + s * 4, 58 - i * 4] });
      for (let i = 0; i < 5; i++) k.add('beam', 'crown', [s * [3.2, 5.6, 8.4, 11, 13.6][i], [12.8, 15.8, 16.4, 12.6, 13.2][i], -2.4], { r: FLOOR, aim: [s * (6 + i * 13), 44 - i * 4] });
      for (let i = 0; i < 2; i++) k.add('wash', 'cliffs', [s * (22.5 - i * 8), 0.3, -9 - i * 13], { r: FLOOR, aim: [s * (110 + i * 40), 34] });
      for (let i = 0; i < 2; i++) k.add('strobe', 'strobes', [s * (2 + i * 2.2), 5.6 - i * 1.4, -6.6]);
      k.add('blinder', 'blinders', [s * 5.3, 4.6, 0.8], { aim: [0, -6] });
      k.add('laser', 'lasers', [s * 4.6, DECK + 0.4, -0.6], { aim: [s * 2, 12] }); k.add('laser', 'lasers', [s * 14.6, 7.8, 0.6], { aim: [s * -10, 6] });
      for (let i = 0; i < 3; i++) k.add('flame', 'flames', [s * (20.4 + i * 2), 0, 3.4 + i * 1.6], { s: [0.8, 1, 1] });
      k.add('co2', 'co2', [s * 5.4, DECK, -0.5], { r: [22, 0, s * 12] }); k.add('spark', 'sparks', [s * 4.2, DECK, -0.5], { s: [0.7, 1, 1] });
      k.add('confetti', 'confetti', [s * 6, DECK, -0.5], { r: [28, 0, s * -12] }); k.add('firework', 'fireworks', [s * 9, 0, -40]);
    });
    return { id: 'wicker', items: k.items };
  },
};
