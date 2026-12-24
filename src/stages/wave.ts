/**
 * "The Wave": a bowl of striped sandstone under the stars, with a sculpture of steel mirrors and amber glass on cables.
 * After concept images and construction sheets supplied by the project owner; the rock follows The Wave in Coyote Buttes, Arizona.
 */
import * as THREE from 'three';
import type { Obstacle } from '../explore/walk';
import { hash, lerp, smooth } from '../core/math';
import type { Vec3 } from '../core/types';
import type { CrowdZone } from '../render/crowd';
import { FINISH } from '../render/builder';
import { boulder, canyon, solid, type Canyon, type Crystal } from '../render/canyon';
import type { Decor, Venue } from './index';
import { FLOOR, StageKit } from './kit';

const { abs, exp, floor, hypot, max, min, sin, cos, atan2, PI } = Math;
const DECK = 2.3;
type P2 = [number, number];

// ---------- The bowl ----------

const FOOT = new THREE.CatmullRomCurve3(([[44, 100], [40, 78], [36.5, 56], [34, 34], [33.5, 14], [32, -4], [27.5, -20], [17, -32], [4, -37], [-10, -36], [-23, -28], [-31, -14], [-34, 4], [-35, 22], [-36.5, 42], [-40, 62], [-45, 86], [-40, 108], [-18, 121], [10, 123], [34, 115]] as P2[]).map(([x, z]) => new THREE.Vector3(x * 0.86, 0, z)), true, 'centripetal');
FOOT.arcLengthDivisions = 800;
const LONG = FOOT.getLength();
const noise = (x: number, y: number, k: number) => { const i = floor(x), j = floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return lerp(lerp(hash(i + j * 157, k), hash(i + 1 + j * 157, k), u), lerp(hash(i + (j + 1) * 157, k), hash(i + 1 + (j + 1) * 157, k), u), v); };
const fbm = (x: number, y: number, k: number) => noise(x, y, k) * 0.55 + noise(x * 2.07 + 3.1, y * 2.07 + 1.7, k + 1) * 0.3 + noise(x * 4.3 + 7.7, y * 4.3, k + 2) * 0.15;
/** Foot of the wall and the direction into the bowl. */
function base(u: number) { const p = FOOT.getPointAt(((u % 1) + 1) % 1), t = FOOT.getTangentAt(((u % 1) + 1) % 1), n = new THREE.Vector3(-t.z, 0, t.x); if (n.x * -p.x + n.z * (43 - p.z) < 0) n.negate(); return { p, n }; }
const SAMPLES = Array.from({ length: 1200 }, (_, i) => ({ u: i / 1200, ...base(i / 1200) }));
/** Where the wall passes a given depth on one side. */
const along = (side: number, z: number) => SAMPLES.reduce((b, q) => (q.p.x * side > 12 && abs(q.p.z - z) < abs(b.p.z - z) ? q : b), SAMPLES.find((q) => q.p.x * side > 12)!);

/** Balconies: depth of both ends, height, and how far the edge stands out from the foot of the wall. */
const SHELVES = [
  { side: 1, z0: -15, z1: 38, y: 4.7, out: 4.6 }, { side: -1, z0: -14, z1: 40, y: 4.5, out: 4.4 },
  { side: 1, z0: -11, z1: 9, y: 9.3, out: 2.2 }, { side: 1, z0: 15, z1: 36, y: 10.6, out: 2.4 }, { side: 1, z0: -4, z1: 14, y: 14.6, out: 0.6 },
  { side: -1, z0: -10, z1: 8, y: 9, out: 2.2 }, { side: -1, z0: 16, z1: 37, y: 10.2, out: 2.3 }, { side: -1, z0: -3, z1: 13, y: 14, out: 0.5 },
].map((s) => {
  const n = Math.round((s.z1 - s.z0) / 1.2), edge = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, q = along(s.side, lerp(s.z0, s.z1, t)), o = s.out + 0.7 * sin(t * PI * (s.y < 6 ? 5 : 2) + s.y) - 2.2 * (smooth(0.12, 0, t) + smooth(0.88, 1, t)); return { x: q.p.x + q.n.x * o, z: q.p.z + q.n.z * o, nx: q.n.x, nz: q.n.z, u: q.u, o }; });
  return { ...s, edge };
});

function wall(u: number, h: number): { p: Vec3; open: number } {
  const { p, n } = base(u), k = u * LONG, a = atan2(p.x, 43 - p.z);
  // Higher on the right, lower behind the stage, where the sky begins.
  const top = (27 + 6.5 * smooth(0, 30, p.x) - 8 * smooth(4, -30, p.z) * smooth(33, 10, abs(p.x)) - 5 * smooth(60, 110, p.z)) * (0.86 + 0.32 * noise(k / 26, 0.5, 3)) + 0 * a, y = h * top;
  // Rounded buttresses with narrow clefts between them.
  const rib = abs(2 * fbm(k / 21, y / 60, 9) - 1), belly = exp(-rib * 9), fold = abs(2 * noise(k / 7.3, y / 34, 14) - 1), crease = exp(-fold * 8) * 0.5;
  const step = y / 3.1 + 1.3 * fbm(k / 30, 2, 21), f = step - floor(step), ledge = (0.6 + 1.9 * hash(floor(step), 23)) * (smooth(0, 0.22, f) - smooth(0.7, 1, f));
  let out = -5.2 * belly * smooth(0, 5, y) - 2 * crease * smooth(0, 4, y) + ledge * smooth(1, 4, y) - 0.17 * y + 3.4 * (fbm(k / 8, y / 5, 27) - 0.5) - 13 * max(0, (h - 0.72) / 0.28) ** 2.2;
  // The foot sweeps out into the floor like a wave that is about to break.
  out += (6.8 + 2.4 * sin(k * 0.07)) * max(0, 1 - y / 6.5) ** 2.6;
  // Every balcony sits in a niche.
  for (const s of SHELVES) { if (p.x * s.side < 12 || p.z < s.z0 - 2 || p.z > s.z1 + 2) continue; const e = s.edge.reduce((b, q) => (abs(q.u - u) < abs(b.u - u) ? q : b)), end = smooth(s.z0 - 2, s.z0 + 1, p.z) * smooth(s.z1 + 2, s.z1 - 1, p.z), cut = smooth(s.y - 0.9, s.y - 0.1, y) * smooth(s.y + 4.4, s.y + 2.9, y); out = lerp(out, min(out, e.o - 2.7), cut * end); if (y < s.y && y > s.y - 2.6) out = lerp(out, max(out, e.o - 2.4), end * smooth(s.y - 2.6, s.y - 0.7, y)); }
  return { p: [p.x + n.x * out, y - (h === 0 ? 0.3 : 0), p.z + n.z * out], open: (1 - 0.7 * belly) * (1 - 0.4 * crease) };
}

// ---------- The sculpture ----------

const S = 0.06, MID = -8.5;
/** Points measured on the front view of the sheet, with depth from the side view. */
const pt = (x: number, y: number, z: number): Vec3 => [(x - 276) * S, 24.4 - (y - 197) * S, MID + z * 1.35];
const CRYSTALS: Crystal[] = [
  { kind: 'mirror', row: 0, points: [pt(204, 168, 1), pt(316, 252, 1), pt(238, 298, 3.9), pt(328, 356, 2.6), pt(180, 306, 0.4), pt(236, 398, 2.2), pt(252, 290, -4.4), pt(330, 312, -3)] },
  { kind: 'mirror', row: -0.8, points: [pt(-40, 350, 1), pt(96, 308, 1), pt(108, 412, 2.4), pt(165, 512, 1.5), pt(212, 432, 1), pt(200, 336, -0.6), pt(112, 334, -3.6), pt(196, 402, -4)] },
  { kind: 'mirror', row: 0.8, points: [pt(596, 350, 1), pt(462, 284, 1.6), pt(366, 288, 1.2), pt(400, 470, 1.8), pt(366, 490, 1.8), pt(442, 420, 2.4), pt(332, 342, -1), pt(440, 338, -3.8), pt(362, 402, -4)] },
  { kind: 'amber', row: -0.6, points: [pt(162, 353, 4.1), pt(236, 354, 3.3), pt(252, 402, 3), pt(196, 428, 5.6), pt(105, 410, 3.9), pt(133, 459, 3.7), pt(170, 505, 2.6), pt(176, 400, 1.4)] },
  { kind: 'amber', row: 0.6, points: [pt(447, 296, 3.6), pt(328, 357, 3.6), pt(275, 396, 3.4), pt(378, 396, 6.1), pt(437, 420, 4.6), pt(390, 446, 3.9), pt(364, 488, 3.2), pt(362, 372, 1.4)] },
  { kind: 'mirror', row: -0.1, points: [pt(236, 420, 1.4), pt(302, 362, 1.4), pt(306, 492, 1.8), pt(212, 452, 0.8), pt(288, 428, 3), pt(262, 404, -1.6)] },
  { kind: 'mirror', row: -0.4, points: [pt(128, 362, -0.6), pt(180, 258, -0.2), pt(192, 340, 0.8), pt(150, 330, -2.4)] },
  { kind: 'mirror', row: 0.3, points: [pt(330, 330, -0.4), pt(358, 248, -0.6), pt(368, 306, 0.6), pt(340, 300, -2.6)] },
];
/** The solid sculpture, to seat fixtures on it: highest surface at a point, or the lowest one. */
const BODY = CRYSTALS.map((c) => new THREE.Mesh(solid(c).g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))), RAY = new THREE.Raycaster(), DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0);
const probe = (list: THREE.Mesh[], x: number, z: number, up = false) => { RAY.set(new THREE.Vector3(x, up ? 0 : 60, z), up ? UP : DOWN); return RAY.intersectObjects(list)[0]?.point.y; };
/** Point under the sculpture, moved towards its middle until there is something to hang from. */
function below(x: number, z: number): Vec3 { for (let i = 0; i < 40; i++) { const k = 1 - i / 40, y = probe(BODY, x * k, z, true); if (y !== undefined) return [x * k, y, z]; } throw new Error('nothing to hang from'); }

// Little lanterns of the same glass, on arms that reach out of the rock.
const ARMS = ([[1, -13, 13.2], [1, 11.5, 12.4], [1, 26, 15.5], [-1, -12, 12.8], [-1, 10.5, 12], [-1, 26, 15]] as Vec3[]).map(([s, z, y]) => {
  const q = along(s, z), rock = Array.from({ length: 90 }, (_, i) => wall(q.u, i / 90).p).reduce((b, p) => (abs(p[1] - y) < abs(b[1] - y) ? p : b)), n = q.n, x = rock[0] + n.x * 0.75, w = rock[2] + n.z * 0.75;
  CRYSTALS.push({ kind: 'amber', row: s, points: [[x + n.z, y, w - n.x], [x - n.z, y + 0.3, w + n.x], [x, y - 2, w], [x + n.x * 0.8, y - 0.3, w + n.z * 0.8]] });
  return { rock, n, to: [[x + n.z, y, w - n.x], [x - n.z, y + 0.3, w + n.x]] as Vec3[] };
});
const BOWL = { p: [0, DECK + 0.94, -2.02] as Vec3, r: 1.62 };

// ---------- Light that never moves ----------

const washes: Canyon['washes'] = [];
for (const s of SHELVES) s.edge.forEach((e, i) => {
  if (i % 2) return;
  // Light tape under the edge, and lamps on the balcony that graze the rock behind it.
  washes.push({ p: [e.x - e.nx * 0.2, s.y - 0.75, e.z - e.nz * 0.2], c: [5.58, 3.12, 1.51], r: 9 }, { p: [e.x - e.nx * 0.9, s.y + 0.5, e.z - e.nz * 0.9], c: [4.96, 2.78, 1.34], r: 15 });
  if (i % 6 === 0) washes.push({ p: [e.x + e.nx * 2.4, s.y + 1.8, e.z + e.nz * 2.4], c: [74.4, 41.66, 20.09], r: 30 });
});
for (let i = 0; i < 9; i++) { const q = base(0.235 + i * 0.026); washes.push({ p: [q.p.x + q.n.x * 7.5, 1, q.p.z + q.n.z * 7.5], c: [93, 52.08, 25.11], r: 34 }); }
for (let i = 0; i < 8; i++) { const q = base(0.6 + i * 0.05); washes.push({ p: [q.p.x + q.n.x * 7, 1, q.p.z + q.n.z * 7], c: [43.4, 24.3, 11.72], r: 28 }); }
washes.push({ p: [0, 4, -4], c: [105.4, 59.02, 28.46], r: 26 }, { p: [-9, 3, 3], c: [37.2, 20.83, 10.04], r: 22 }, { p: [9, 3, 3], c: [37.2, 20.83, 10.04], r: 22 });

const boulders: Canyon['boulders'] = [];
for (let i = 0; i < 9; i++) { const a = -1.5 + (i / 8) * 3; if (abs(a) < 0.2) continue; boulders.push({ p: [sin(a) * 5.2, 0.4, -4.4 + cos(a) * 3], s: [1.9, 1.75 + 0.45 * hash(i, 1), 1.5], dark: 0.85 }); }
for (const s of [-1, 1]) boulders.push({ p: [s * 5.4, 0.3, -6.6], s: [2.1, 2.3, 2], dark: 0.85 }, { p: [s * 13.2, 0.2, -3.5], s: [4.4, 1.75, 3], dark: 0.12 }, { p: [s * 17.4, 0, -4.8], s: [4.2, 2.3, 3.4], dark: 0 }, { p: [s * 21.5, 0, 1.5], s: [2.6, 1.2, 2.2], dark: 0 }, { p: [s * 9.6, 0, -7.8], s: [2.8, 1.3, 2.2], dark: 0.1 });
for (let i = 0; i < 26; i++) { const u = hash(i, 71), q = base(u), o = 8.5 + 3 * hash(i, 72), r = 0.35 + 0.9 * hash(i, 73) ** 2; if (hypot(q.p.x + q.n.x * o, q.p.z + q.n.z * o - 74) > 6) boulders.push({ p: [q.p.x + q.n.x * o, 0.05, q.p.z + q.n.z * o], s: [r * 1.4, r * 0.8, r], dark: 0.05 }); }

/** Height of the ground, on the boulders and the foot of the rock. */
let ground = (x: number, z: number): number => {
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), pos: number[] = [], A = 240, B = 10, at = (i: number, j: number) => wall((i % A) / A, (j / B) * 0.25).p;
  for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) pos.push(...at(i, j), ...at(i + 1, j), ...at(i + 1, j + 1), ...at(i, j), ...at(i + 1, j + 1), ...at(i, j + 1));
  const foot = new THREE.BufferGeometry(); foot.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const list = [new THREE.Mesh(foot, mat), ...boulders.map((b, k) => new THREE.Mesh(boulder(b, k), mat))]; ground = (px, pz) => max(0, probe(list, px, pz) ?? 0); return ground(x, z);
};
const PA = { x: 13.4, z: -3.2, top: 8.2 };

const plan: Canyon = {
  wall, around: 640, up: 84, washes, boulders, crystals: CRYSTALS, bowl: BOWL,
  dust: Array.from({ length: 30 }, (_, i): [number, number, number, number] => { const a = hash(i, 81) * 2 * PI, r = 6 + 12 * hash(i, 82); return [sin(a) * r * 1.3, 0.2, -5 + cos(a) * r * 0.55, 1.5 + 1.4 * hash(i, 83)]; }),
  lights: [
    { crystal: 3, p: pt(176, 418, 6.6), power: 46, radius: 1.6 }, { crystal: 4, p: pt(380, 396, 7.2), power: 58, radius: 1.8 }, { crystal: 0, p: pt(262, 470, 1), power: 34, radius: 1.4 },
    { crystal: CRYSTALS.length, p: [0, DECK + 0.5, -1], power: 11, radius: 0.7 },
  ],
};

function decor(d: Decor) {
  const { b, line, lamp } = d, v = new THREE.Vector3(), STEEL = { c: 0.1, rough: 0.5, metal: 0.7 }, LED: Vec3 = [8.5, 4.1, 1.05];
  // Frames of the sculpture.
  CRYSTALS.forEach((c) => { if (c.points.length < 6) return; for (const [p, q] of solid(c).edges) b.tube(p.toArray() as Vec3, q.toArray() as Vec3, c.kind === 'amber' ? 0.045 : 0.03, STEEL, 5); });
  // Cables to anchors in the rock, with a shackle at each end.
  const anchor = (side: number, z: number, h: number): Vec3 => wall(along(side, z).u, h).p;
  for (const [from, to] of [[pt(204, 168, 1), anchor(-1, 6, 0.8)], [pt(316, 252, 1), anchor(1, 8, 0.8)], [pt(180, 258, -0.2), anchor(-1, -8, 0.82)], [pt(358, 248, -0.6), anchor(1, -8, 0.82)], [pt(96, 308, 1), anchor(-1, 16, 0.72)], [pt(462, 284, 1.6), anchor(1, 18, 0.74)], [pt(-40, 350, 1), anchor(-1, 0, 0.6)], [pt(596, 350, 1), anchor(1, 0, 0.62)]] as [Vec3, Vec3][]) {
    const N = 8, at = (t: number): Vec3 => [lerp(from[0], to[0], t), lerp(from[1], to[1], t) - 0.9 * sin(PI * t), lerp(from[2], to[2], t)]; for (let i = 0; i < N; i++) b.tube(at(i / N), at((i + 1) / N), 0.03, FINISH.steel, 5);
    b.box(0.22, 0.4, 0.22, FINISH.darkAlu, from); b.box(0.5, 0.5, 0.5, FINISH.darkAlu, to);
  }
  // Steel arms inside the sculpture tie every block to the middle one.
  const heart = (c: Crystal) => c.points.reduce((s, p) => s.add(new THREE.Vector3(...p)), new THREE.Vector3()).divideScalar(c.points.length).toArray() as Vec3, core = heart(CRYSTALS[0]);
  CRYSTALS.slice(1, 8).forEach((c) => b.tube(core, c.kind === 'amber' ? c.points.reduce((m, p) => (p[2] < m[2] ? p : m)) : heart(c), 0.09, STEEL, 8));
  for (const { rock, n, to } of ARMS) { for (const t of to) b.tube([rock[0] - n.x * 0.4, t[1] + 0.25, rock[2] - n.z * 0.4], t, 0.05, STEEL, 6); b.box(0.5, 0.7, 0.5, FINISH.darkAlu, rock); }
  // Masts that carry the speakers.
  for (const s of [-1, 1]) {
    const x = s * PA.x, z = PA.z - 1.5, y0 = ground(x, z) - 0.3, H = 0.26; for (const dx of [-H, H]) for (const dz of [-H, H]) b.tube([x + dx, y0, z + dz], [x + dx, PA.top + 0.5, z + dz], 0.04, FINISH.darkAlu, 6);
    for (let y = y0, k = 0; y < PA.top; y += 0.6, k++) for (const d of [-H, H]) { const f = k % 2 ? 1 : -1; b.tube([x - H * f, y, z + d], [x + H * f, y + 0.6, z + d], 0.022, FINISH.darkAlu, 4).tube([x + d, y, z - H * f], [x + d, y + 0.6, z + H * f], 0.022, FINISH.darkAlu, 4); }
    for (const dx of [-H, H]) b.tube([x + dx, PA.top + 0.45, z - H], [x + dx, PA.top + 0.45, PA.z + 0.35], 0.045, FINISH.darkAlu, 6).tube([x + dx, PA.top - 0.7, z + H], [x + dx, PA.top + 0.45, PA.z], 0.035, FINISH.darkAlu, 5);
    b.tube([x, PA.top + 0.45, PA.z], [x, PA.top - 0.05, PA.z], 0.04, FINISH.steel, 6).box(0.7, 0.08, 0.5, FINISH.darkAlu, [x, PA.top + 0.45, PA.z]);
  }
  // Balconies: slab, fascia, a line of light under the edge, railing and struts into the rock.
  for (const s of SHELVES) {
    const E = s.edge, at = (i: number, back: number, y: number): Vec3 => [E[i].x - E[i].nx * back, y, E[i].z - E[i].nz * back], pos: number[] = [];
    for (let i = 0; i < E.length - 1; i++) {
      const quad = (p: Vec3, q: Vec3, r: Vec3, t: Vec3) => pos.push(...p, ...q, ...r, ...p, ...r, ...t), T = s.y, U = s.y - 0.32;
      const top: [Vec3, Vec3, Vec3, Vec3] = [at(i, 0, T), at(i + 1, 0, T), at(i + 1, 3.6, T), at(i, 3.6, T)], under: [Vec3, Vec3, Vec3, Vec3] = [at(i, 3.6, U), at(i + 1, 3.6, U), at(i + 1, 0, U), at(i, 0, U)], face: [Vec3, Vec3, Vec3, Vec3] = [at(i, 0, U), at(i + 1, 0, U), at(i + 1, 0, T), at(i, 0, T)];
      for (const [p, q, r, t] of [top, under, face]) { const n = new THREE.Vector3(...q).sub(v.set(...p)).cross(new THREE.Vector3(...t).sub(v)), want = p === top[0] && r === top[2] ? n.y > 0 : r === under[2] ? n.y < 0 : n.x * E[i].nx + n.z * E[i].nz > 0; if (want) quad(p, q, r, t); else quad(p, t, r, q); }
      line(at(i, -0.05, s.y - 0.24), at(i + 1, -0.05, s.y - 0.24), 0.085, LED);
      for (const y of [0.4, 0.75, 1.1]) b.tube(at(i, 0.1, T + y), at(i + 1, 0.1, T + y), y > 1 ? 0.03 : 0.014, STEEL, 4);
      b.tube(at(i, 0.1, T), at(i, 0.1, T + 1.1), 0.026, STEEL, 5);
      if (i % 3 === 1) b.tube(at(i, 0.5, U), at(i, 3, U - 1.7), 0.075, STEEL, 5);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); b.add(g, { c: [0.09, 0.06, 0.045], rough: 0.75, metal: 0.2 });
  }
  // Desk: a long slab of steel on two blades.
  b.box(5.6, 0.12, 1.3, { c: 0.3, rough: 0.28, metal: 1 }, [0, DECK + 1.02, -2.85], undefined, 0.04);
  line([-2.7, DECK + 0.95, -2.18], [2.7, DECK + 0.95, -2.18], 0.03, [7, 3.6, 1.1]);
  // Desert plants in the corners.
  for (let i = 0; i < 26; i++) { const q = base(hash(i, 91)), o = 7.4 + 2.5 * hash(i, 92), x = q.p.x + q.n.x * o, z = q.p.z + q.n.z * o; if (hypot(x, z - 74) < 6) continue; for (let k = 0; k < 26; k++) { const a = hash(k, i) * 6.283, l = 0.4 + 0.8 * hash(k, i + 40); b.tube([x, 0.05, z], [x + sin(a) * l * 0.8, 0.25 + l * 0.7, z + cos(a) * l * 0.8], 0.014, { c: [0.13, 0.13, 0.05], rough: 0.9, metal: 0 }, 3); } }
  for (const s of [-1, 1]) { lamp([s * 19, 6, 12], [26, 12, 4], 2.6); lamp([s * 19, 6, 34], [22, 10, 3.6], 2.6); }
  lamp([0, 5, 62], [10, 5, 2.2], 2.2);
}

/** People on the balconies stand along the edge. */
const guests: CrowdZone[] = SHELVES.flatMap((s) => s.edge.filter((_, i) => i % 2 === 1 && i < s.edge.length - 2).map((e): CrowdZone => { const x = e.x - e.nx * 1.15, z = e.z - e.nz * 1.15; return { x0: x - 0.7, x1: x + 0.7, z0: z - 1.2, z1: z + 1.2, gap: 0.78, y: s.y, face: [0, -6] }; }));
const inBowl = (x: number, z: number, m: number) => { const q = SAMPLES.reduce((b, c) => (hypot(c.p.x - x, c.p.z - z) < hypot(b.p.x - x, b.p.z - z) ? c : b)); return (x - q.p.x) * q.n.x + (z - q.p.z) * q.n.z > m; };
const EDGE = 8.6, posts: Obstacle[] = SAMPLES.filter((_, i) => i % 5 === 0).map(({ p, n }) => ({ x: p.x + n.x * (EDGE - 1), z: p.z + n.z * (EDGE - 1), hx: 1, hz: 1, sin: 0, cos: 1, bottom: 0, top: 4 })).filter((o) => o.z > 0 && o.z < 82);
const blocks: Obstacle[] = boulders.filter((r) => r.s[0] > 1.6 && r.p[2] > -9).map((r) => ({ x: r.p[0], z: r.p[2], hx: r.s[0] * 0.8, hz: r.s[2] * 0.8, sin: 0, cos: 1, bottom: 0, top: max(1.2, r.p[1] + r.s[1] * 0.8) })).filter((o) => abs(o.x) > 6);

export const wave: Venue = {
  id: 'wave', en: 'The Wave', pt: 'The Wave',
  rig: { cx: 0, cy: 11, cz: -6, floor: DECK, halfWidth: 22, rest: 0.34, top: 18 },
  crowd: [{ x0: -23, x1: 23, z0: 3.6, z1: 34, gap: 0.86, y: 0, face: [0, -6] }, { x0: -24, x1: 24, z0: 34, z1: 60, gap: 1.7, y: 0, face: [0, -6] }, ...guests],
  outside: (x, z) => abs(x) < 24.5 && (!inBowl(x, z, EDGE) || blocks.some((o) => abs(o.x - x) < o.hx + 0.5 && abs(o.z - z) < o.hz + 0.5)),
  cameras: {
    crowd: { pos: [0, 3.4, 23.5], look: [0, 10.4, -7], fov: 66 }, wide: { pos: [-9, 5.2, 34], look: [5, 10.5, -6], fov: 66 },
    drone: { pos: [0, 21, 47], look: [0, 7.5, -8], fov: 62 }, stage: { pos: [0.4, DECK + 3, -8.6], look: [0, 4.6, 14], fov: 82 },
  },
  mirror: { y: 0, rect: [-40, -36, 40, 110], wet: 0 }, dry: true,
  ground: 'void', sky: 'desert', skyLight: [0.035, 0.04, 0.062], room: null, haze: 0.014, dust: 0.0042, fog: 0.0012, bounds: [-30, -26, 30, 100], walk: [-26, 2.2, 26, 78],
  scene: (shared) => canyon(shared, plan), decor, solid: [...posts, ...blocks],
  build() {
    const k = new StageKit(), aim = (p: Vec3, q: Vec3): [number, number] => { const v = new THREE.Vector3(...q).sub(new THREE.Vector3(...p)).normalize(); return [(atan2(v.x, v.z) * 180) / PI, (Math.asin(v.y) * 180) / PI]; };
    k.add('deck', 'deck', [0, DECK / 2, -4.6], { s: [9.4, DECK, 5.4] });
    k.add('booth', 'booth', [0, DECK, -3], { s: [0.95, 1, 1] });
    k.add('barrier', 'barrier', [0, 0, 2.6], { s: [26, 1, 1] });
    k.mirror((s) => {
      // Two fans that leave the sculpture for the stars, seated along an edge of steel.
      const from = s < 0 ? pt(106, 311, 0.9) : pt(376, 287, 1.2), to = s < 0 ? pt(172, 328, -0.2) : pt(450, 285, 1.5);
      for (let i = 0; i < 8; i++) { const t = i / 7, x = lerp(from[0], to[0], t), z = lerp(from[2], to[2], t), p: Vec3 = [x, probe([BODY[s < 0 ? 1 : 2]], x, z) ?? lerp(from[1], to[1], t), z]; k.add('beam', 'fans', p, { r: FLOOR, aim: aim(p, [p[0] + s * lerp(-4, 22, s < 0 ? 1 - t : t), p[1] + 30, p[2] + lerp(4, 16, hash(i, 5))]) }); }
      // Around the desk, up through the dust.
      for (let i = 0; i < 6; i++) { const x = s * (i < 2 ? 3.4 + i * 0.95 : 4.4 + i * 1.35), z = -5.6 + i * 0.5, p: Vec3 = [x, i < 2 ? DECK : ground(x, z), z]; k.add('beam', 'desk', p, { r: FLOOR, aim: aim(p, [p[0] + s * (0.5 + i * 3.4), 14, p[2] + 5 - i]) }); }
      // On the balconies.
      SHELVES.filter((q) => q.side === s).forEach((q, j) => { const n = j ? 3 : 5; for (let i = 0; i < n; i++) { const e = q.edge[Math.round(lerp(2, q.edge.length - 3, i / (n - 1)))], p: Vec3 = [e.x - e.nx * 0.1, q.y + 1.13, e.z - e.nz * 0.1]; k.add('beam', 'balconies', p, { r: FLOOR, aim: aim(p, [p[0] * 0.55, p[1] + 13, p[2] - 5]) }); } });
      for (let i = 0; i < 3; i++) { const p = below(s * (3.6 + i * 3.6), MID + 1.6); k.add('spot', 'sculpture', p, { aim: aim(p, [s * (2 + i * 7), 0, 9 + i * 5]) }); }
      for (let i = 0; i < 4; i++) { const x = s * (7.4 + i * 3.6), z = -8.6 - i * 1.2, p: Vec3 = [x, ground(x, z), z]; k.add('wash', 'rocks', p, { r: FLOOR, aim: aim(p, i < 2 ? pt(276 + s * (90 + i * 60), 400, 2) : [s * (22 + i * 3), 12, -16 + i * 3]) }); }
      for (let i = 0; i < 2; i++) { const p = below(s * (2.2 + i * 5.2), MID + 2.4); k.add('strobe', 'strobes', [p[0], p[1] - 0.2, p[2]], { r: [-8, s * i * 12, 0] }); }
      k.add('blinder', 'blinders', [s * 5.4, ground(s * 5.4, -1.8) + 0.5, -1.8], { aim: [s * 10, 6] });
      k.add('laser', 'lasers', [s * 6.2, ground(s * 6.2, -3) + 0.1, -3], { aim: [s * 6, 9] }); const wing = below(s * 12.5, MID + 1.3); k.add('laser', 'lasers', [wing[0], wing[1] - 0.2, wing[2]], { aim: [s * -10, 2] });
      k.add('speaker', 'pa', [s * PA.x, PA.top, PA.z], { s: [6, 1, 1], content: 'array', r: [0, s * -8, 0] }); for (let i = 0; i < 2; i++) k.add('speaker', 'pa', [s * (12.7 + i * 1.4), ground(s * (12.7 + i * 1.4), -3.4) - 0.04, -3], { s: [1, 1, 1], content: 'sub' });
      for (let i = 0; i < 3; i++) k.add('flame', 'flames', [s * (8 + i * 2.6), ground(s * (8 + i * 2.6), 0.6 + i * 0.1), 0.6 + i * 0.1], { s: [0.9, 1, 1] });
      k.add('co2', 'co2', [s * 6.6, ground(s * 6.6, 0.2), 0.2]); k.add('spark', 'sparks', [s * 2.6, DECK, -2.1], { s: [0.8, 1, 1] });
      k.add('confetti', 'confetti', [s * 7.3, ground(s * 7.3, 0.4), 0.4]); k.add('firework', 'fireworks', [s * 12, 0, -40]);
    });
    return { id: 'wave', items: k.items };
  },
};
