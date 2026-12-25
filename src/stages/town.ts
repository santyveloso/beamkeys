/**
 * "Festival Isles": a fair on an island in the middle of a lagoon, stages on the islands around it, and one long lit pier that joins them.
 * You swim, steer boats, ride the big wheel and climb the lighthouse. After concept images chosen by the project owner. On trial beside the old street.
 */
import * as THREE from 'three';
import { hash, lerp, smooth } from '../core/math';
import type { RGB, StageId, Vec3 } from '../core/types';
import type { Obstacle } from '../explore/walk';
import { CABIN, Toys, type Playground } from '../explore/toys';
import { FINISH, type Finish, type ModelBuilder } from '../render/builder';
import type { Rock } from '../render/isles';
import type { Plant } from '../render/plants';
import { townScene, type Pane } from '../render/town';
import { DOORS, type Door } from './doors';
import { stall } from './grounds';
import type { Decor, Venue } from './index';
import { FLOOR, StageKit } from './kit';

const { PI, sin, cos, hypot, atan2, abs, min, max, floor, sqrt } = Math, TAU = PI * 2, DEG = PI / 180;
export const SEA = -1.1;

// ---------- The lie of the land ----------
interface Isle { x: number; z: number; r: number; seed: number; /** Side with a beach, degrees, 0 = +z. */ beach?: number }
const MID: Isle = { x: 0, z: 0, r: 25, seed: 1 }, PALM: Isle = { x: -46, z: 37, r: 18, seed: 2, beach: 50 }, TENT: Isle = { x: 49, z: 39, r: 16.5, seed: 3 }, SHELL: Isle = { x: -63, z: -12, r: 17, seed: 4 }, LIGHT: Isle = { x: -38, z: -60, r: 14, seed: 5 }, MAIN: Isle = { x: 35, z: -70, r: 22, seed: 6 };
export const ISLES = [MID, PALM, TENT, SHELL, LIGHT, MAIN];
const noise = (x: number, z: number, k: number) => { const i = floor(x), j = floor(z), u = smooth(0, 1, x - i), v = smooth(0, 1, z - j), h = (a: number, b: number) => hash(a + k * 17.3, b - k * 9.1); return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v); };
const fbm = (x: number, z: number, k: number) => noise(x, z, k) * 0.55 + noise(x * 2.1, z * 2.1, k + 1) * 0.3 + noise(x * 4.3, z * 4.3, k + 2) * 0.15;
/** How far out you are on an island: 0 in the middle, 1 at its edge. */
const out = (i: Isle, x: number, z: number) => { const dx = x - i.x, dz = z - i.z, d = hypot(dx, dz) || 1; return d / (i.r * (0.9 + 0.24 * fbm((dx / d) * 1.7 + 5, (dz / d) * 1.7 + 5, i.seed))); };
const sandy = (i: Isle, x: number, z: number) => (i.beach === undefined ? 0 : smooth(0.35, 0.75, (sin(i.beach * DEG) * (x - i.x) + cos(i.beach * DEG) * (z - i.z)) / (hypot(x - i.x, z - i.z) || 1)));

// ---------- The pier ----------
type P2 = [number, number];
const WIDE = 1.75;
/** Points of each stretch; between islands it rises, so boats pass under it. */
const RUNS: P2[][] = [
  [[15, 15], [24, 27], [37, 32]], [[-35.5, 42.6], [-16, 55], [2, 58.5], [20, 56], [37, 47]], [[-53, 28.5], [-65, 15], [-65, 2]], [[-60, -25], [-60, -38], [-45.2, -53.4]], [[-28, -67], [-10, -76], [5, -77], [17, -74]],
  [[50, -58], [59, -44], [57, -24], [62, -4], [66, 12], [57, 27]], [[-15, 15], [-23, 26], [-34, 30]], [[16, -14], [22, -30], [26, -52]],
];
interface Plank { x: number; z: number; y: number; dx: number; dz: number; len: number; tilt: number; run: number; s: number }
export const PIER: Plank[] = RUNS.flatMap((pts, run) => {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z))), L = curve.getLength(), n = Math.round(L / 1.1), all = curve.getSpacedPoints(n);
  // One arch in the middle; long stretches have two.
  const arches = L > 55 ? [0.3, 0.72] : [0.5];
  return all.slice(0, -1).map((a, i) => { const b = all[i + 1], s = ((i + 0.5) / n) * L, half = min(13, L / 2 - 1.5), rise = (s: number) => max(...arches.map((t) => 2.1 * smooth(half, 2, abs(s - t * L)))), y = rise(s); const d = a.distanceTo(b); return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, y, dx: (b.x - a.x) / d, dz: (b.z - a.z) / d, len: d, tilt: Math.atan((rise(s + 0.5) - rise(s - 0.5)) / 1), run, s }; });
});
const nearPier = (x: number, z: number) => { let d = 99; for (const p of PIER) d = min(d, hypot(p.x - x, p.z - z)); return d; };

// ---------- Stages ----------
interface Spot { id: 'sail' | 'tent' | 'shell' | 'main' | 'light'; x: number; z: number; n: number; w: number; d: number; h: number }
const spot = (id: Spot['id'], i: Isle, back: number, to: P2, w: number, d: number, h: number): Spot => { const n = atan2(to[0] - i.x, to[1] - i.z); return { id, x: i.x - sin(n) * i.r * back, z: i.z - cos(n) * i.r * back, n: n / DEG, w, d, h }; };
/** They all look at the lagoon, so you see them light up from the fair. */
const STAGES: Spot[] = [spot('sail', PALM, 0.42, [-8, 22], 11, 6.5, 1), spot('tent', TENT, 0.42, [6, 14], 10.5, 6.5, 1), spot('shell', SHELL, 0.44, [0, -2], 11, 6.5, 1), spot('main', MAIN, 0.42, [2, -14], 19, 8, 1.4), spot('light', LIGHT, -0.46, [30, -108], 6, 4, 0.9)];
type Local = (u: number, y: number, v: number) => Vec3;
const local = (x: number, z: number, n: number): Local => { const s = sin(n * DEG), c = cos(n * DEG); return (u, y, v) => [x + c * u + s * v, y, z - s * u + c * v]; };
const back = (x0: number, z0: number, n: number, x: number, z: number): P2 => { const s = sin(n * DEG), c = cos(n * DEG), dx = x - x0, dz = z - z0; return [dx * c - dz * s, dx * s + dz * c]; };

const TOWER = { x: LIGHT.x - 2, z: LIGHT.z + 2, r: 2.3, top: 13.8 };
const SHIP = { x: 71.5, z: -14, n: 4, half: 13, wide: 3.6, deck: 0.4 };
/** Where the boats wait. */
const BERTHS = [{ x: 4.4, z: 29.8, yaw: PI }, { x: -4.4, z: 29.8, yaw: PI }, { x: 30, z: 34, yaw: 1.178 }, { x: -25.5, z: 32, yaw: 4.712 }, { x: 9.5, z: -71.5, yaw: 1.571 }, { x: -47, z: -46.5, yaw: 2.356 }];
const QUAY = { x: 9.5, z0: 13, z1: 23.5 }, JETTY = { x: 1.7, z1: 32.5 };
/** Places where nothing may grow and the ground is level. */
const clear = (x: number, z: number) => nearPier(x, z) < 3.2 || STAGES.some((s) => { const [u, v] = back(s.x, s.z, s.n, x, z); return abs(u) < s.w / 2 + 1.5 && v > -s.d / 2 - 1.5 && v < s.d / 2 + (s.id === 'light' ? 3 : 11); }) || hypot(x - TOWER.x, z - TOWER.z) < 5.6 || DOORS.town.some((d) => hypot(d.x - x, d.z - z) < 4) || hypot(x, z) < 21 || (z > 10 && z < 34 && abs(x) < 12.5);

function soil(x: number, z: number): number {
  let h = lerp(-4.6, -9, smooth(62, 105, hypot(x, z - 0)));
  for (const i of ISLES) {
    const d = hypot(x - i.x, z - i.z); if (d > i.r * 3.2) continue;
    const q = out(i, x, z), b = sandy(i, x, z), rough = fbm(x / 3.1, z / 3.1, 31) - 0.5, rock = 0.02 - 4.6 * smooth(0.86, 1.1, q + rough * 0.13) - 4.4 * max(0, q - 1.08) * 4, sand = -5.2 * smooth(0.55, 1.62, q) - 3 * max(0, q - 1.5);
    // Boulders and ledges along the edge, and a gentle swell inland, but never on the way to somewhere.
    const rise = (1 - b) * smooth(0.6, 0.8, q) * smooth(1.04, 0.9, q) * (max(0, fbm(x / 4.6, z / 4.6, 37) - 0.4) * 6.5 + 0.25);
    h = max(h, lerp(rock, sand, b) + (rise > 0.01 && !clear(x, z) ? rise * smooth(3.2, 5.5, nearPier(x, z)) : 0));
  }
  return h;
}
/** Loose rock around every coast that is not a beach or a landing. */
const ROCKS: Rock[] = [];
for (let i = 0; i < 1500; i++) {
  const w = ISLES[i % ISLES.length], a = hash(i, 51) * TAU, q = 0.86 + 0.34 * hash(i, 52), d = w.r * (0.9 + 0.24 * fbm(cos(a) * 1.7 + 5, sin(a) * 1.7 + 5, w.seed)) * q, x = w.x + cos(a) * d, z = w.z + sin(a) * d, s = 0.35 + 1.75 * hash(i, 53) ** 2.4;
  if (sandy(w, x, z) > 0.12 || (clear(x, z) && !(w === MID && hypot(x, z) > 21 && nearPier(x, z) > 3 && !(z > 8 && abs(x) < 13))) || nearPier(x, z) < 2.3 + s || BERTHS.some((b) => hypot(b.x - x, b.z - z) < 4.6 + s) || ROCKS.some((r) => hypot(r.x - x, r.z - z) < (r.s[0] + s) * 0.55)) continue;
  ROCKS.push({ x, y: max(SEA - 0.5, soil(x, z)) + s * 0.12, z, s: [s * (0.9 + 0.5 * hash(i, 54)), s * (0.6 + 0.45 * hash(i, 55)), s * (0.8 + 0.4 * hash(i, 56))], turn: a * 3, kind: i });
}
const NEAR = new Map<number, Rock[]>(), cellOf = (x: number, z: number) => floor(x / 4) * 4096 + floor(z / 4);
for (const r of ROCKS) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = cellOf(r.x + i * 4, r.z + j * 4), l = NEAR.get(k); if (l) l.push(r); else NEAR.set(k, [r]); }
/** Height of the ground you stand on, rocks included. */
export function land(x: number, z: number): number {
  let h = soil(x, z); for (const r of NEAR.get(cellOf(x, z)) ?? []) { const c = cos(r.turn), s = sin(r.turn), dx = x - r.x, dz = z - r.z, u = (dx * c - dz * s) / r.s[0], v = (dx * s + dz * c) / r.s[2], k = u * u + v * v; if (k < 0.7) h = max(h, r.y + r.s[1] * 0.82 * Math.sqrt(1 - k)); } return h;
}
const shore = (x: number, z: number) => min(...ISLES.map((i) => (out(i, x, z) - lerp(1, 0.8, sandy(i, x, z))) * i.r));
/** How much light of bulbs falls on the ground at night. */
const glow = (x: number, z: number) => max(0.9 * smooth(7, 0.5, nearPier(x, z)), 1.1 * smooth(27, 13, hypot(x, z)), ...STAGES.map((s) => 0.7 * smooth(17, 3, hypot(s.x - x, s.z - z))), 0.9 * smooth(17, 5, hypot((x - SHIP.x) * 1.8, z - SHIP.z)));
const ROCK: RGB = [0.4, 0.355, 0.29], SAND: RGB = [0.56, 0.46, 0.32], EARTH: RGB = [0.31, 0.24, 0.155], GRASS: RGB = [0.13, 0.135, 0.055];
const mix = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
function paint(x: number, z: number, h: number, steep: number): [RGB, number] {
  const beach = max(...ISLES.map((i) => (out(i, x, z) < 1.7 ? sandy(i, x, z) * smooth(0.25, 0.55, out(i, x, z)) : 0))), flat = smooth(0.12, 0.03, steep) * smooth(-0.3, -0.02, h) * smooth(0.9, 0.2, h);
  const top = mix(EARTH, GRASS, smooth(0.46, 0.62, fbm(x / 5, z / 5, 43)) * (clear(x, z) ? 0.25 : 0.9)), c = mix(mix(ROCK, mix(ROCK, EARTH, 0.4), noise(x / 6, z / 6, 47)), top, flat);
  return [mix(c, SAND, beach), max(flat, beach)];
}

const PLANTS: Plant[] = [];
for (let i = 0; i < 2600; i++) {
  const w = ISLES[i % ISLES.length], a = hash(i, 61) * TAU, d = w.r * (0.35 + 0.62 * Math.sqrt(hash(i, 62))), x = w.x + cos(a) * d, z = w.z + sin(a) * d, q = out(w, x, z), low = hash(i, 63) > 0.42, st = STAGES.find((s) => hypot(s.x - w.x, s.z - w.z) < w.r);
  // Trees stand behind a stage, never between it and the lagoon.
  if (!low && st && st.id !== 'light' && back(st.x, st.z, st.n, x, z)[1] > -st.d / 2 - 0.5) continue;
  if (q > (low ? 0.93 : 0.86) || clear(x, z) || sandy(w, x, z) > 0.15 || PLANTS.some((p) => hypot(p.x - x, p.z - z) < (low ? 1.5 : p.kind === 'bush' ? 1.2 : 3.4))) continue;
  PLANTS.push({ kind: low ? 'bush' : hash(i, 64) > 0.3 ? 'coast' : 'canopy', x, y: land(x, z) - 0.15, z, tall: low ? 0.9 + 1.1 * hash(i, 65) : 2.9 + 1.7 * hash(i, 65), turn: a * 5, tint: hash(i, 66) });
}
const GRASSES: Vec3[] = [];
for (let i = 0; i < 26000 && GRASSES.length < 5200; i++) { const w = ISLES[i % ISLES.length], a = hash(i, 71) * TAU, d = w.r * Math.sqrt(hash(i, 72)), x = w.x + cos(a) * d, z = w.z + sin(a) * d, q = out(w, x, z); if (q > 0.97 || (w === MID && hypot(x, z) < 19.4) || sandy(w, x, z) * smooth(0.25, 0.5, q) > 0.3 || fbm(x / 5, z / 5, 43) < 0.43 + 0.2 * hash(i, 73) || nearPier(x, z) < 2 || land(x, z) > soil(x, z) + 0.02 || (z > 11 && z < 34 && abs(x) < 10.5) || hypot(x - TOWER.x, z - TOWER.z) < 4.4 || STAGES.some((s) => { const [u, v] = back(s.x, s.z, s.n, x, z); return abs(u) < s.w / 2 + 2 && abs(v) < s.d / 2 + 0.6; })) continue; GRASSES.push([x, z, 0.16 + 0.34 * hash(i, 74) ** 2]); }
/** Palms on the beach: foot, height, lean. */
const PALMS = [[-35, 34, 7.4], [-37.5, 47, 6.6], [-31.6, 38.4, 5.8], [-44, 51, 7], [-52, 47.5, 6.4], [-40, 25, 6.8], [-29.6, 42, 6.2], [11.4, 21.5, 6.6], [-11.8, 20.6, 7.2], [40, 27.6, 6.6]].map(([x, z, h], i) => ({ x, z, h, lean: hash(i, 5) * TAU }));

// ---------- The fair ----------
interface House { to: StageId; n: number; r: number; w: number; h: number; wall: RGB; trim: RGB; name: string; neon: string }
const SHUT: RGB = [0.06, 0.17, 0.165], BLUE: RGB = [0.085, 0.16, 0.28], PINE: RGB = [0.07, 0.145, 0.085], WINE: RGB = [0.25, 0.07, 0.07];
/** Eight houses in an arc behind the fair. Their doors lead indoors. */
const HOUSES: House[] = [
  { to: 'club', n: 122, r: 19.6, w: 6.2, h: 5.2, wall: [0.5, 0.42, 0.33], trim: WINE, name: 'CLUB', neon: '#ff3b30' }, { to: 'cafe', n: 99, r: 19.6, w: 6.4, h: 4.6, wall: [0.694, 0.358, 0.224], trim: SHUT, name: 'CAFÉ LUA', neon: '#ffc27a' },
  { to: 'loops', n: 76, r: 20, w: 6, h: 6.8, wall: [0.672, 0.504, 0.269], trim: PINE, name: 'SLIPKNOT', neon: '#a8f0ff' }, { to: 'monolith', n: 54, r: 19.4, w: 5.8, h: 5, wall: [0.403, 0.526, 0.56], trim: BLUE, name: 'MONOLITH', neon: '#d8c4ff' },
  { to: 'warehouse', n: 31, r: 20, w: 6.4, h: 6.4, wall: [0.65, 0.336, 0.269], trim: BLUE, name: 'WAREHOUSE', neon: '#ff9a5a' }, { to: 'arena', n: 8, r: 19.6, w: 6.4, h: 7.2, wall: [0.739, 0.605, 0.448], trim: SHUT, name: 'ARENA', neon: '#8fd0ff' },
  { to: 'lattice', n: -14, r: 20, w: 5.8, h: 5, wall: [0.694, 0.47, 0.437], trim: PINE, name: 'LATTICE', neon: '#9dffc4' }, { to: 'helix', n: -35, r: 20.6, w: 5.4, h: 6, wall: [0.526, 0.47, 0.582], trim: WINE, name: 'HELIX', neon: '#ff8ae0' },
];
const DEEP = 5.4;
const homeOf = (h: House) => ({ x: -sin(h.n * DEG) * (h.r + DEEP / 2), z: -cos(h.n * DEG) * (h.r + DEEP / 2) });
export const HOUSE_DOORS: Door[] = HOUSES.map((h) => ({ to: h.to, x: -sin(h.n * DEG) * h.r, z: -cos(h.n * DEG) * h.r, n: h.n, own: true }));

const WHEEL = { x: 15.5, z: -3, r: 11.6, y: 14.2, seats: 12 }, CAROUSEL = { x: -4.5, z: -4.5, r: 4.6, y: 0.3 };
const PLAY: Playground = {
  sea: SEA, land,
  jets: [{ x: 0, z: 8, r: 1, kick: 14.4 }, { x: -2.6, z: 9.8, r: 0.9, kick: 12 }, { x: 2.6, z: 9.8, r: 0.9, kick: 12 }],
  cloths: [{ x: -11.5, z: 7.2, hx: 1.6, hz: 1.6, y: 0.75, kick: 11 }, { x: -11.5, z: 11.2, hx: 1.6, hz: 1.6, y: 0.75, kick: 12.5 }, { x: -36.5, z: 41.5, hx: 1.6, hz: 1.6, y: 0.75, kick: 11.5 }, { x: 44, z: 34.6, hx: 1.6, hz: 1.6, y: 0.75, kick: 12 }],
  boats: BERTHS,
  wheel: WHEEL, carousel: CAROUSEL, bell: { x: TOWER.x, y: TOWER.top + 1.2, z: TOWER.z }, bellReach: 3.5,
  lanterns: [[0, 6.6, 8], [-11.5, 6, 9.2], [24, 3.6, 27], [2, 4.2, 58.5], [-23, 3.6, 26], [-65.6, 3.6, 8.5], [-59.5, 3.6, -38], [-3, 4, -76.8], [58.6, 3.6, -36], [66, 3.6, 10], [22.4, 3.6, -31], [71.5, 4.4, -14]].map(([x, y, z]) => ({ x, y, z })),
};
export const toys = new Toys(PLAY);

// ---------- What stops you ----------
const turned = (x: number, z: number, n: number, hx: number, hz: number, bottom: number, top: number): Obstacle => ({ x, z, hx, hz, sin: sin(n * DEG), cos: cos(n * DEG), bottom, top });
/** Steps around the lighthouse. */
const STEPS = Array.from({ length: 28 }, (_, i) => { const a = 1.2 + i * 0.285, y = ((i + 1) / 28) * TOWER.top; return { a, y, x: TOWER.x + sin(a) * 3.05, z: TOWER.z + cos(a) * 3.05 }; });
const GALLERY = Array.from({ length: 16 }, (_, i) => STEPS[27].a + 0.34 + i * 0.32).filter((a) => a < STEPS[27].a + TAU - 1.25);
const SOLID: Obstacle[] = [
  ...PIER.map((p) => ({ x: p.x, z: p.z, hx: p.len / 2 + 0.12, hz: WIDE, sin: -p.dz, cos: p.dx, bottom: p.y - 0.42, top: p.y })),
  turned(0, (QUAY.z0 + QUAY.z1) / 2, 0, QUAY.x, (QUAY.z1 - QUAY.z0) / 2, -4, 0), turned(0, (QUAY.z1 + JETTY.z1) / 2, 0, JETTY.x, (JETTY.z1 - QUAY.z1) / 2 + 0.1, -0.4, 0),
  ...HOUSES.map((h) => { const c = homeOf(h); return turned(c.x, c.z, h.n, h.w / 2, DEEP / 2, -1, h.h + 0.8); }),
  ...[0, 45, 90, 135].map((n) => turned(CAROUSEL.x, CAROUSEL.z, n, CAROUSEL.r * 0.95, CAROUSEL.r * 0.42, 0, CAROUSEL.y)), turned(CAROUSEL.x, CAROUSEL.z, 20, 0.7, 0.7, 0, 5),
  ...[0, 45].map((n) => turned(TOWER.x, TOWER.z, n, TOWER.r * 0.86, TOWER.r * 0.86, 0, TOWER.top + 3.4)),
  ...STEPS.map((s) => turned(s.x, s.z, s.a / DEG, 0.62, 0.95, s.y - 0.16, s.y)), ...GALLERY.map((a) => turned(TOWER.x + sin(a) * 3.1, TOWER.z + cos(a) * 3.1, a / DEG, 0.72, 1, TOWER.top - 0.16, TOWER.top)),
  ...PLAY.cloths.map((c) => turned(c.x, c.z, 0, c.hx, c.hz, c.y - 0.08, c.y)),
  turned(SHIP.x, SHIP.z, SHIP.n, SHIP.wide, SHIP.half, -3, SHIP.deck), ...[-1, 1].map((s) => { const p = local(SHIP.x, SHIP.z, SHIP.n)(0, 0, s * (SHIP.half - 2)); return turned(p[0], p[2], SHIP.n, SHIP.wide * 0.8, 2, SHIP.deck, SHIP.deck + 1.2); }),
  ...[-1, 1].map((s) => turned(WHEEL.x + s * 5.4, WHEEL.z, 0, 0.35, 1.9, 0, 3)),
];
const GANG = (() => { const p = PIER.filter((q) => q.run === 5).reduce((a, q) => (abs(q.z + 14) < abs(a.z + 14) ? q : a)); return { x0: p.x + 1.2, x1: SHIP.x - SHIP.wide + 0.5, z: p.z, y: p.y }; })();
SOLID.push(turned((GANG.x0 + GANG.x1) / 2, GANG.z, 0, (GANG.x1 - GANG.x0) / 2, 0.8, -0.2, max(0.2, GANG.y)));

// ---------- Drawing ----------
const paintOf = (c: RGB, rough = 0.72): Finish => ({ c, rough, metal: 0 }), lime = (c: RGB): Finish => ({ c, rough: 16.86, metal: 0 }), canvas = (c: RGB): Finish => ({ c, rough: 15.82, metal: 0 }), TILE: Finish = { c: [0.44, 0.17, 0.085], rough: 13.8, metal: 0 }, STONE: Finish = { c: [0.5, 0.44, 0.35], rough: 13.86, metal: 0 }, BOARD: Finish = { c: [0.33, 0.24, 0.155], rough: 14.82, metal: 0 }, BEAM: Finish = { c: [0.165, 0.118, 0.082], rough: 14.88, metal: 0 }, PLANKS: Finish = { c: [0.3, 0.2, 0.13], rough: 3.7, metal: 0 };
const STRAP: Finish = { c: [0.073, 0.067, 0.061], rough: 0.52, metal: 0.75 };
/** Tells wood which way its grain runs: along the longest side of each piece. */
function grained(raw: ModelBuilder): ModelBuilder {
  const v = new THREE.Vector3(), e = new THREE.Euler(), b = Object.create(raw) as ModelBuilder, way = (f: Finish, x: number, y: number, z: number, rot?: Vec3): Finish => { if (f.rough < 14 || f.rough >= 15) return f; v.set(x, y, z); if (rot) v.applyEuler(e.set(...rot)); v.normalize(); return { ...f, metal: abs(v.y) > 0.75 ? 2 : ((atan2(v.z, v.x) / PI) % 1 + 1) % 1 }; }, most = (w: number, h: number, d: number): Vec3 => (w >= h && w >= d ? [1, 0, 0] : h >= d ? [0, 1, 0] : [0, 0, 1]);
  b.add = (g, f, at, rot, scale) => { const q = (g as THREE.BoxGeometry).parameters; raw.add(g, q && 'depth' in q && 'width' in q ? way(f, ...most(q.width, q.height, q.depth), rot) : way(f, 0, 1, 0), at, rot, scale); return b; };
  b.box = (w, h, d, f, at, rot, bevel) => { raw.box(w, h, d, way(f, ...most(w, h, d), rot), at, rot, bevel); return b; };
  b.tube = (p, q, r, f, sides) => { raw.tube(p, q, r, way(f, q[0] - p[0], q[1] - p[1], q[2] - p[2]), sides); return b; };
  return b;
}
const PANES: Pane[] = [], BULBS: Vec3[] = [];
/** A curved sheet, seen from both sides. `under` is another finish for the back. */
export function sheet(b: ModelBuilder, at: (u: number, v: number) => Vec3, nu: number, nv: number, f: Finish | ((u: number) => Finish), under?: Finish) {
  const make = (u0: number, u1: number, n: number, fin: Finish) => { for (const flip of [0, 1]) { const g = new THREE.BufferGeometry(), p: number[] = [], idx: number[] = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= nv; j++) p.push(...at(lerp(u0, u1, i / n), j / nv)); for (let i = 0; i < n; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, c = a + nv + 1; if (flip) idx.push(a, c, a + 1, a + 1, c, c + 1); else idx.push(a, a + 1, c, a + 1, c + 1, c); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); b.add(g, flip && under ? under : fin); } };
  if (typeof f !== 'function') make(0, 1, nu, f); else for (let i = 0; i < nu; i++) make(i / nu, (i + 1) / nu, 1, f((i + 0.5) / nu));
}
const CLAY: RGB[] = [[0.37, 0.17, 0.1], [0.43, 0.215, 0.13], [0.31, 0.14, 0.085], [0.41, 0.26, 0.17], [0.35, 0.2, 0.135]];
/** One slope of a clay roof: rounded tiles in rows, each lapping over the one below. `at` takes metres along, metres down the slope, and height above it. */
function tiles(b: ModelBuilder, at: (u: number, d: number, up: number) => Vec3, half: number, run: number, seed: number) {
  const cols = Math.round((half * 2) / 0.26), rows = Math.round(run / 0.42), du = (half * 2) / cols, dd = run / rows, S = 3, bins = CLAY.map(() => ({ p: [] as number[], ix: [] as number[] }));
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const n = hash(c + 57 * r, seed), g = bins[floor(n * CLAY.length)], u = -half + (c + 0.5) * du + (hash(c, r + seed) - 0.5) * 0.018, d0 = r * dd - 0.05, d1 = (r + 1) * dd + 0.02 * hash(r, c + seed), base = g.p.length / 3;
    // Three rows of points: the covered end, the open end, and the open end again for its thickness.
    for (const [d, w, h, lift] of [[d0, 0.4, 0.062, 0], [d1, 0.47, 0.075, 0.035], [d1, 0.47, 0.075, 0.035], [d1 - 0.01, 0.4, 0.05, 0.005]]) for (let k = 0; k <= S; k++) { const e = (k / S) * PI; g.p.push(...at(u - cos(e) * w * du, max(0, d), lift + sin(e) * h)); }
    for (const q of [0, 2]) for (let k = 0; k < S; k++) { const o = base + q * (S + 1) + k, m = o + S + 1; g.ix.push(o, m, o + 1, o + 1, m, m + 1); }
  }
  for (const [k, g] of bins.entries()) if (g.ix.length) {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); geo.setIndex(g.ix); geo.computeVertexNormals();
    // The two slopes wind opposite ways: turn whichever looks into the roof.
    const m = geo.getAttribute('normal'); let up = 0; for (let i = 0; i < m.count; i++) up += m.getY(i);
    if (up < 0) { for (let i = 0; i < g.ix.length; i += 3) [g.ix[i], g.ix[i + 1]] = [g.ix[i + 1], g.ix[i]]; geo.setIndex(g.ix); geo.computeVertexNormals(); }
    b.add(geo, { c: CLAY[k], rough: 16.9, metal: 0 });
  }
}
/** What a stall sells, laid out on its counter, and the shelves behind. */
function goods(b: ModelBuilder, at: Local, n: number, name: string, c: RGB) {
  const Y = 1.125, a = n * DEG, CREAM: RGB = [0.72, 0.66, 0.54], put = (g: THREE.BufferGeometry, f: Finish, u: number, y: number, v: number, s: Vec3 = [1, 1, 1], r: Vec3 = [0, a, 0]) => b.add(g, f, at(u, y, v), r, s);
  // Boards down the front, and two shelves of jars and cups.
  for (let i = 0; i < 16; i++) b.box(0.24, 1.02, 0.03, { ...BOARD, c: [0.3, 0.2, 0.125].map((q) => q * (0.8 + 0.4 * hash(i, n))) as RGB }, at(-1.875 + i * 0.25, 0.53, 1.17), [0, a, 0]);
  for (const y of [1.45, 1.95]) { b.box(3.7, 0.04, 0.26, BOARD, at(0, y, -0.92), [0, a, 0]); for (let i = 0; i < 15; i++) { const h = hash(i, y * 9 + n), tall = 0.12 + 0.16 * h; put(new THREE.CylinderGeometry(0.055 + 0.02 * h, 0.05, tall, 8), paintOf(h > 0.6 ? c : h > 0.3 ? CREAM : [0.3, 0.2, 0.12], 0.4), -1.68 + i * 0.24, y + 0.02 + tall / 2, -0.9); } }
  if (name === 'GELADOS') {
    const ICE: RGB[] = [[0.75, 0.3, 0.36], [0.76, 0.7, 0.52], [0.2, 0.1, 0.055], [0.42, 0.62, 0.38], [0.8, 0.52, 0.16], [0.42, 0.22, 0.44]];
    b.box(2.3, 0.1, 0.56, FINISH.steel, at(-0.6, Y + 0.05, 0.92), [0, a, 0]);
    for (let i = 0; i < 12; i++) { const u = -1.55 + (i % 6) * 0.38, v = 0.79 + floor(i / 6) * 0.26; put(new THREE.IcosahedronGeometry(1, 2), paintOf(ICE[(i * 5 + floor(i / 6)) % 6], 0.6), u, Y + 0.1, v, [0.17, 0.09 + 0.04 * hash(i, 3), 0.115]); }
    for (let i = 0; i < 5; i++) { const u = 0.95 + i * 0.2; put(new THREE.CylinderGeometry(0.055, 0.012, 0.2, 9), paintOf([0.5, 0.3, 0.13], 0.8), u, Y + 0.17, 0.95); put(new THREE.IcosahedronGeometry(0.068, 1), paintOf(ICE[i], 0.6), u, Y + 0.3, 0.95); put(new THREE.IcosahedronGeometry(0.05, 1), paintOf(ICE[(i + 2) % 6], 0.6), u, Y + 0.38, 0.95); }
    b.box(1.05, 0.03, 0.18, BOARD, at(1.35, Y + 0.13, 0.95), [0, a, 0]); for (const u of [0.86, 1.84]) b.box(0.03, 0.13, 0.18, BOARD, at(u, Y + 0.065, 0.95), [0, a, 0]);
  } else if (name === 'FARTURAS') {
    const FRIED: RGB[] = [[0.46, 0.24, 0.085], [0.52, 0.3, 0.12], [0.38, 0.185, 0.065]];
    for (const [k, u] of [-1.3, -0.35, 0.6].entries()) {
      b.box(0.82, 0.03, 0.58, FINISH.steel, at(u, Y + 0.015, 0.93), [0, a, 0]);
      if (k < 2) for (let q = 0; q < 2; q++) { const N = 44, coil = (i: number): Vec3 => { const e = (i / N) * TAU * 3.6 + k + q * 2, r = 0.035 + 0.21 * (i / N); return at(u + q * 0.06 + cos(e) * r, Y + 0.065 + q * 0.06 + 0.006 * sin(e * 5), 0.93 + sin(e) * r); }; for (let i = 0; i < N; i++) b.tube(coil(i), coil(i + 1.15), 0.0235, paintOf(FRIED[(k + q + (i % 7 === 0 ? 1 : 0)) % 3], 0.75), 5); }
      else for (let i = 0; i < 15; i++) { const v = 0.72 + (i % 5) * 0.1, y = Y + 0.055 + floor(i / 5) * 0.05, o = (hash(i, 8) - 0.5) * 0.1; b.tube(at(u - 0.3 + o, y, v), at(u + 0.28 + o, y, v + (hash(i, 9) - 0.5) * 0.07), 0.028, paintOf(FRIED[i % 3], 0.75), 6); }
    }
    for (let i = 0; i < 6; i++) { const u = 1.25 + (i % 3) * 0.24, v = 0.8 + floor(i / 3) * 0.25; put(new THREE.CylinderGeometry(0.09, 0.055, 0.24, 8), paintOf(CREAM, 0.9), u, Y + 0.12, v); for (let q = 0; q < 3; q++) b.tube(at(u + (q - 1) * 0.04, Y + 0.15, v), at(u + (q - 1) * 0.07, Y + 0.33 + 0.05 * hash(i, q), v + 0.03), 0.023, paintOf(FRIED[q], 0.75), 5); }
  } else {
    const CORN: RGB[] = [[0.8, 0.72, 0.5], [0.78, 0.62, 0.3], [0.82, 0.77, 0.64]], RED: RGB = [0.5, 0.05, 0.045], GOLD = paintOf([0.6, 0.38, 0.1], 0.35);
    // The machine: a red box, gilt posts, a roof, the kettle, and a drift of popcorn.
    b.box(1.05, 0.2, 0.62, paintOf(RED, 0.4), at(-1.2, Y + 0.1, 0.9), [0, a, 0]).box(1.12, 0.14, 0.68, paintOf(RED, 0.4), at(-1.2, Y + 0.95, 0.9), [0, a, 0]).box(0.8, 0.07, 0.46, GOLD, at(-1.2, Y + 1.05, 0.9), [0, a, 0]);
    for (const p of [-1, 1]) for (const q of [-1, 1]) b.tube(at(-1.2 + p * 0.49, Y + 0.2, 0.9 + q * 0.28), at(-1.2 + p * 0.49, Y + 0.9, 0.9 + q * 0.28), 0.022, GOLD, 6);
    put(new THREE.CylinderGeometry(0.15, 0.12, 0.17, 14), FINISH.steel, -1.2, Y + 0.7, 0.9);
    const pop = (u: number, y: number, v: number, i: number) => put(new THREE.IcosahedronGeometry(0.03 + 0.014 * hash(i, 5), 0), paintOf(CORN[i % 3], 0.85), u, y, v, [1, 0.85, 1], [i, i * 2.3, 0]);
    put(new THREE.IcosahedronGeometry(1, 2), paintOf(CORN[1], 0.9), -1.2, Y + 0.19, 0.9, [0.44, 0.2, 0.25]);
    for (let i = 0; i < 100; i++) { const e = i * 2.4, r = sqrt((i + 0.5) / 100); pop(-1.2 + cos(e) * r * 0.45, Y + 0.21 + 0.2 * sqrt(max(0, 1 - r * r)), 0.9 + sin(e) * r * 0.26, i); }
    for (let k = 0; k < 10; k++) {
      const u = -0.3 + (k % 5) * 0.42, v = 0.8 + floor(k / 5) * 0.25, N = 12;
      for (let i = 0; i < N; i++) sheet(b, (q, w) => { const e = ((i + q) / N) * TAU, r = lerp(0.1, 0.07, w); return at(u + sin(e) * r, Y + 0.26 * (1 - w), v + cos(e) * r); }, 1, 1, paintOf(i % 2 ? RED : CREAM, 0.7));
      for (let i = 0; i < 10; i++) { const e = i * 2.4, r = sqrt(i / 10); pop(u + cos(e) * r * 0.09, Y + 0.255 + 0.05 * (1 - r), v + sin(e) * r * 0.09, i + k * 16); }
    }
  }
}
/** A string of bulbs that hangs between two points. */
function wire(b: ModelBuilder, p: Vec3, q: Vec3, n: number, sag: number) {
  const at = (t: number): Vec3 => [lerp(p[0], q[0], t), lerp(p[1], q[1], t) - 4 * sag * t * (1 - t), lerp(p[2], q[2], t)];
  for (let i = 0; i < 6; i++) b.tube(at(i / 6), at((i + 1) / 6), 0.012, FINISH.rubber, 3);
  for (let i = 0; i < n; i++) { const c = at((i + 0.5) / n); BULBS.push([c[0], c[1] - 0.09, c[2]]); }
}
function parasol(b: ModelBuilder, x: number, z: number, c: RGB, y = 0) { b.tube([x, y, z], [x, y + 2.3, z], 0.035, BOARD, 5); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, e = ((i + 1) / 10) * TAU; sheet(b, (u, v) => { const t = lerp(a, e, u); return [x + cos(t) * 1.45 * v, y + 2.35 - 0.42 * v ** 1.6, z + sin(t) * 1.45 * v]; }, 1, 2, canvas(i % 2 ? c : [0.7, 0.66, 0.58])); sheet(b, (u, v) => { const t = lerp(a, e, u); return [x + cos(t) * 1.45, y + 1.93 - v * (0.17 + 0.05 * sin(u * PI)), z + sin(t) * 1.45]; }, 3, 1, canvas(i % 2 ? c : [0.7, 0.66, 0.58])); } }

function timber(b: ModelBuilder, p: Vec3, q: Vec3, size: number) {
  const x = q[0] - p[0], y = q[1] - p[1], z = q[2] - p[2], rot = new THREE.Euler(0, atan2(-z, x), atan2(y, hypot(x, z)), 'YXZ');
  rot.reorder('XYZ');
  b.box(hypot(x, y, z), size, size, BEAM, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], [rot.x, rot.y, rot.z], 0);
}
function handrails(b: ModelBuilder) {
  for (const run of RUNS.keys()) for (const side of [-1, 1]) {
    const path = PIER.filter((p) => p.run === run), w = side * (WIDE - 0.1);
    const edge = (i: number, h: number): Vec3 => { const p = path[i]; return [p.x - p.dz * w, p.y + h, p.z + p.dx * w]; };
    // Reserve three bays at each landing on its side of the pier.
    const gaps: number[] = [];
    for (const { x, z } of [...BERTHS, { x: GANG.x0, z: GANG.z }]) {
      const distances = path.slice(1).map((_, i) => { const [u,, v] = edge(i, 0), [r,, t] = edge(i + 1, 0); return hypot((u + r) / 2 - x, (v + t) / 2 - z); }), d = min(...distances);
      if (d < 5) { const i = distances.indexOf(d), p = path[i]; if (((z - p.z) * p.dx - (x - p.x) * p.dz) * side > 0) gaps.push(i); }
    }
    // Six spans fenced, three open. Use the lamp posts where they coincide.
    const fenced = (i: number) => i >= 3 && i < path.length - 4 && (i - 3) % 9 < 6 && gaps.every((j) => abs(i - j) > 1) && soil(path[i].x, path[i].z) < SEA;
    const upright = (i: number) => {
      const p = path[i];
      if (Math.round(p.s / 1.1) % 6 !== 2) b.box(0.091, 0.94, 0.091, BEAM, edge(i, 0.56), [0, atan2(-p.dz, p.dx), 0], 0);
    };
    for (let i = 3; i < path.length - 4; i++) {
      if (!fenced(i)) continue;
      upright(i);
      while (fenced(i)) {
        const next = i + (fenced(i + 1) ? 2 : 1);
        for (const h of [0.5, 0.95]) timber(b, edge(i, h), edge(next, h), h > 0.5 ? 0.073 : 0.056);
        upright(next); i = next;
      }
    }
  }
}

function pier({ b }: Decor, raw: ModelBuilder) {
  let last = -1, post: { p: Vec3[] } | null = null;
  handrails(b);
  for (const [j, p] of PIER.entries()) {
    if (p.run !== last) { last = p.run; post = null; }
    const a = atan2(-p.dz, p.dx), i = Math.round(p.s / 1.1), side = (s: number, y: number): Vec3 => [p.x - p.dz * s, p.y + y, p.z + p.dx * s], wet = land(p.x, p.z) < SEA, turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, p.tilt, 'YXZ'))).toArray().slice(0, 3) as Vec3;
    // Share the edge of each fan of five boards with the next one.
    const joint = (sign: number, w: number): Vec3 => {
      const q = PIER[j + sign], other = q?.run === p.run ? q : p;
      return [p.x + sign * p.dx * p.len / 2 - w * (p.dz + other.dz) / 2, (p.y + other.y) / 2, p.z + sign * p.dz * p.len / 2 + w * (p.dx + other.dx) / 2];
    };
    const left = joint(-1, -WIDE), right = joint(-1, WIDE), endL = joint(1, -WIDE), endR = joint(1, WIDE);
    for (let k = 0; k < 5; k++) {
      const seed = j * 5 + k, tone = 0.78 + 0.44 * hash(seed, 8), grey = hash(seed, 9), t = (k + 0.5) / 5;
      const g = new THREE.BoxGeometry(0.22, 0.07, 3.5), pos = g.attributes.position;
      for (let n = 0; n < pos.count; n++) {
        const r = pos.getZ(n) > 0, u = t + Math.sign(pos.getX(n)) * 0.1, from = r ? right : left, to = r ? endR : endL;
        pos.setXYZ(n, lerp(from[0], to[0], u), lerp(from[1], to[1], u) + pos.getY(n) - 0.035, lerp(from[2], to[2], u));
      }
      g.computeVertexNormals();
      const x = lerp(left[0], endL[0], t), z = lerp(left[2], endL[2], t), dx = lerp(right[0], endR[0], t) - x, dz = lerp(right[2], endR[2], t) - z;
      const angle = (atan2(dz, dx) + PI) % PI, centre = (x + dx / 2) * cos(angle) + (z + dz / 2) * sin(angle);
      // The wood shader needs the board centre along the grain and signed width across it.
      raw.add(g, { ...BOARD, metal: angle / PI, rough: 14.3 + centre / 512, c: [0.3 * tone, (0.222 + 0.035 * grey) * tone, (0.158 + 0.055 * grey) * tone], course: (u, _, v) => Math.sign((u - x) * dz - (v - z) * dx) });
    }
    for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(p.len + 0.06, 0.26, 0.14), BEAM, side(s * (WIDE - 0.2), -0.22), turn).add(new THREE.BoxGeometry(p.len + 0.06, 0.12, 0.14), BEAM, side(s * (WIDE - 0.07), 0.06), turn);
    if (i % 4 === 1 && wet) { for (const s of [-1, 1]) b.tube(side(s * (WIDE - 0.3), -0.1), [p.x - p.dz * s * (WIDE - 0.15), SEA - 3, p.z + p.dx * s * (WIDE - 0.15)], 0.14, BEAM, 7); b.add(new THREE.BoxGeometry(0.2, 0.22, WIDE * 2 - 0.4), BEAM, side(0, -0.42), [0, a, 0]); }
    if (i % 6 === 2) {
      const now = [-1, 1].map((s) => side(s * (WIDE - 0.1), 2.95));
      [-1, 1].forEach((s, k) => {
        const w = s * (WIDE - 0.1), foot = side(w, 0.12);
        b.box(0.128, 3.04, 0.128, BEAM, side(w, 1.52), [0, a, 0], 0).box(0.15, 0.115, 0.15, STRAP, side(w, 0.64), [0, a, 0], 0);
        timber(b, side(w, 0.64), [foot[0] + p.dx * 0.48, foot[1] + 0.48 * Math.tan(p.tilt), foot[2] + p.dz * 0.48], 0.076);
        if (post) wire(b, post.p[k], now[k], 5, 0.42);
      });
      post = { p: now };
    }
  }
  for (const l of PLAY.lanterns) if (l.y < 5) {
    const n = PIER.reduce((a, q) => (hypot(q.x - l.x, q.z - l.z) < hypot(a.x - l.x, a.z - l.z) ? q : a));
    if (hypot(n.x - l.x, n.z - l.z) > 4) continue;
    const at = (w: number, y: number): Vec3 => [l.x - n.dz * w, y, l.z + n.dx * w], h = l.y + 0.62, rot: Vec3 = [0, atan2(-n.dz, n.dx), 0];
    for (const s of [-1, 1]) {
      b.box(0.15, h - n.y, 0.15, BEAM, at(s * 1.6, (h + n.y) / 2), rot, 0).box(0.17, 0.15, 0.17, STRAP, at(s * 1.6, h - 0.48), rot, 0);
      timber(b, at(s * 1.6, h - 0.48), at(s * 1.12, h), 0.09);
    }
    timber(b, at(-1.78, h), at(1.78, h), 0.16);
  }
}
function houses({ b, sign, lamp }: Decor) {
  HOUSES.forEach((h, k) => {
    const c = homeOf(h), at = local(c.x, c.z, h.n), a = h.n * DEG, put = (u: number, y: number, v: number, w: number, t: number, d: number, f: Finish, bevel = 0.015) => b.box(w, t, d, f, at(u, y, v), [0, a, 0], bevel), F = DEEP / 2;
    put(0, h.h / 2 - 0.5, 0, h.w, h.h + 1, DEEP, lime(h.wall), 0.04); put(0, 0.3, 0, h.w + 0.08, 0.6, DEEP + 0.08, STONE, 0.03); put(0, h.h, 0, h.w + 0.3, 0.16, DEEP + 0.3, lime([0.72, 0.66, 0.55]), 0.04);
    // Low roof with its ridge along the front, in rows of tiles.
    const rise = 1.35, L = hypot(F + 0.4, rise), t = atan2(rise, F + 0.4);
    for (const s of [-1, 1]) { b.add(new THREE.BoxGeometry(h.w + 0.7, 0.12, L), lime([0.33, 0.23, 0.165]), at(0, h.h + rise / 2 + 0.08, s * (F + 0.4) / 2), new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), s * t))).toArray().slice(0, 3) as Vec3);
      tiles(b, (u, d, up) => at(u, h.h + rise + 0.14 - (rise * d) / (F + 0.4) + up, s * d), h.w / 2 + 0.34, F + 0.46, k * 7 + s); }
    for (let i = 0, u = -h.w / 2 - 0.36; u < h.w / 2 + 0.3; i++, u += 0.36) b.tube(at(u, h.h + rise + 0.17, 0), at(u + 0.4, h.h + rise + 0.2, 0), 0.1, { c: CLAY[floor(hash(i, k + 40) * CLAY.length)], rough: 16.9, metal: 0 }, 7);
    for (const s of [-1, 1]) sheet(b, (u, v) => at(s * h.w / 2, h.h + v * rise * (1 - abs(u * 2 - 1)), (u * 2 - 1) * F), 2, 1, lime(h.wall));
    // Door, windows with shutters, flowers.
    put(0, 1.3, F + 0.02, 1.9, 2.75, 0.14, lime([0.7, 0.64, 0.53])); put(0, 1.22, F + 0.07, 1.4, 2.44, 0.1, paintOf(h.trim)); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) put(s * 0.34, 0.5 + i * 0.72, F + 0.13, 0.52, 0.56, 0.03, paintOf(mix(h.trim, [0.3, 0.3, 0.3], 0.2)));
    sign(h.name, at(0, 3.12, F + 0.12), h.n, 2.9, 0.56, h.neon, 2.4); const rgb = new THREE.Color(h.neon); lamp(at(0, 2.5, F + 1.3), [7 + rgb.r * 9, 3.6 + rgb.g * 7, 1.4 + rgb.b * 6], 0.8);
    if (h.to !== 'club') for (const y of h.h > 5.6 ? [1.7, 4.7] : [1.7]) for (const u of y > 3 ? [-1.75, 0, 1.75] : [-2.15, 2.15]) {
      if (abs(u) + 0.9 > h.w / 2) continue; const w = 0.82, tall = 1.3; put(u, y, F + 0.02, w + 0.24, tall + 0.24, 0.1, lime([0.72, 0.66, 0.55])); put(u, y, F + 0.05, w, tall, 0.06, { c: [0.03, 0.05, 0.07], rough: 0.12, metal: 0 }, 0); if (hash(k * 9 + u * 3 + y, 4) > 0.3) PANES.push({ p: at(u, y, F + 0.07), s: [w, tall, 0.04], ry: a, warm: 0.6 + 0.6 * hash(u + y, k) });
      for (const s of [-1, 1]) put(u + s * (w / 2 + 0.25), y, F + 0.08, 0.4, tall + 0.1, 0.05, paintOf(h.trim)); put(u, y, F + 0.09, 0.04, tall, 0.03, paintOf([0.7, 0.66, 0.58])); put(u, y - 0.8, F + 0.24, 1, 0.2, 0.26, TILE);
      for (let i = 0; i < 22; i++) b.add(new THREE.IcosahedronGeometry(0.06 + 0.05 * hash(i, 8), 0), paintOf(hash(i, k) > 0.5 ? [0.72, 0.05, 0.16] : [0.06, 0.2, 0.05]), at(u + (hash(i, k + 1) - 0.5) * 1, y - 0.66 + hash(i, 2) * 0.2, F + 0.24 + (hash(i, 3) - 0.5) * 0.22));
    }
    for (const y of h.h > 5.6 ? [1.8, 4.6] : [2.6]) for (const u of [-1.6, 1.6]) { put(u, y, -F - 0.02, 1.06, 1.5, 0.1, lime([0.72, 0.66, 0.55])); put(u, y, -F - 0.05, 0.82, 1.26, 0.06, { c: [0.03, 0.05, 0.07], rough: 0.12, metal: 0 }, 0); if (h.to !== 'club') PANES.push({ p: at(u, y, -F - 0.07), s: [0.82, 1.26, 0.04], ry: a, warm: 0.7 }); for (const s of [-1, 1]) put(u + s * 0.68, y, -F - 0.07, 0.42, 1.36, 0.05, paintOf(h.trim)); }
    if (k % 2) for (let i = 0; i < 380; i++) { const q = hash(i, k), y = 0.3 + 3.9 * q ** 0.8, wide = 0.2 + 1.1 * q * q, u = h.w / 2 - 0.35 - hash(i, k + 20) * wide, leaf = hash(i, k + 60) > 0.35 + 0.5 * q; b.add(new THREE.CircleGeometry(0.09 + 0.08 * hash(i, 9), 5), paintOf(leaf ? [0.05, 0.16, 0.04] : [0.68, 0.05, 0.33]), at(u, y, F + 0.06 + 0.32 * hash(i, k + 40) * (0.4 + q)), [(hash(i, 11) - 0.7) * 1.3, a + (hash(i, 12) - 0.5) * 1.7, 0]); }
    if (h.to === 'cafe') { for (let i = 0; i < 8; i++) sheet(b, (u, v) => at(-3 + (i + u) * 0.75, 2.75 - 0.5 * v - 0.05 * sin(u * PI), F + 0.1 + 1.7 * v), 1, 2, canvas(i % 2 ? [0.55, 0.07, 0.05] : [0.7, 0.66, 0.58])); }
  });
}
function lighthouse({ b, lamp }: Decor) {
  const { x, z, r, top } = TOWER;
  b.add(new THREE.CylinderGeometry(r + 0.5, r + 0.9, 1.2, 36), STONE, [x, 0.4, z]);
  for (let i = 0; i < 5; i++) { const h = top / 5; b.add(new THREE.CylinderGeometry(r * (1 - 0.03 * (i + 1)), r * (1 - 0.03 * i), h, 36, 1, true), i % 2 ? paintOf([0.62, 0.07, 0.05], 0.6) : lime([0.84, 0.82, 0.77]), [x, h * (i + 0.5), z]); }
  for (const s of STEPS) { b.box(1.24, 0.12, 1.9, BOARD, [s.x, s.y - 0.06, s.z], [0, s.a, 0]); b.tube([TOWER.x + sin(s.a) * 1.9, s.y - 0.55, TOWER.z + cos(s.a) * 1.9], [x + sin(s.a) * 3.9, s.y - 0.12, z + cos(s.a) * 3.9], 0.035, FINISH.darkAlu, 5).tube([x + sin(s.a) * 3.95, s.y, z + cos(s.a) * 3.95], [x + sin(s.a) * 3.95, s.y + 1, z + cos(s.a) * 3.95], 0.022, FINISH.darkAlu, 5); }
  STEPS.slice(1).forEach((s, i) => { const p = STEPS[i]; b.tube([x + sin(p.a) * 3.95, p.y + 1, z + cos(p.a) * 3.95], [x + sin(s.a) * 3.95, s.y + 1, z + cos(s.a) * 3.95], 0.03, BEAM, 5); if (i % 2 === 0) BULBS.push([x + sin(s.a) * 3.95, s.y + 1.1, z + cos(s.a) * 3.95]); });
  for (const a of GALLERY) b.box(1.46, 0.14, 2, BOARD, [x + sin(a) * 3.1, top - 0.07, z + cos(a) * 3.1], [0, a, 0]).tube([x + sin(a) * 2, top - 0.9, z + cos(a) * 2], [x + sin(a) * 3.8, top - 0.14, z + cos(a) * 3.8], 0.05, FINISH.darkAlu, 5);
  // The lantern room.
  b.add(new THREE.CylinderGeometry(1.5, 1.5, 0.5, 24), paintOf([0.62, 0.07, 0.05]), [x, top + 0.25, z]); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; b.tube([x + cos(a) * 1.4, top + 0.5, z + sin(a) * 1.4], [x + cos(a) * 1.4, top + 2.6, z + sin(a) * 1.4], 0.04, FINISH.darkAlu, 5); }
  b.add(new THREE.ConeGeometry(1.8, 1.2, 24), paintOf([0.62, 0.07, 0.05], 0.5), [x, top + 3.2, z]).add(new THREE.SphereGeometry(0.2, 12, 8), FINISH.steel, [x, top + 3.9, z]);
  lamp([x + 4, 2.6, z + 4], [8, 5, 2.4], 0.8);
}
function ship({ b, lamp }: Decor) {
  const at = local(SHIP.x, SHIP.z, SHIP.n), H = SHIP.half + 1.6, wide = (t: number) => SHIP.wide * (t > 0 ? (1 - t ** 3.2) ** 0.6 : 1 - 0.22 * (-t) ** 3), rim = (t: number) => 1.35 + 1.5 * abs(t) ** 2.6, HULL: Finish = { c: [0.055, 0.032, 0.022], rough: 3.6, metal: 0 };
  // `t` runs from stern (-1) to bow (1).
  for (const s of [-1, 1]) { sheet(b, (u, v) => { const t = u * 2 - 1, y = lerp(-2.6, rim(t), v), w = wide(t) * (0.35 + 0.65 * smooth(0, 0.62, v)); return at(s * w, y, t * H + (t > 0.7 ? (v - 0.5) * 2.4 * (t - 0.7) * 3 : 0)); }, 28, 8, HULL); sheet(b, (u, v) => { const t = u * 2 - 1; return at(s * (wide(t) + 0.03) * (0.985 + 0.02 * v), rim(t) - 0.55 + 0.34 * v, t * H + (t > 0.7 ? 1.4 * (t - 0.7) * 3 * 0.8 : 0)); }, 28, 1, paintOf([0.72, 0.52, 0.2])); }
  sheet(b, (u, v) => { const t = u * 2 - 1; return at((v * 2 - 1) * wide(t) * 0.97, SHIP.deck, t * H); }, 24, 6, PLANKS); for (const s of [-1, 1]) b.box(SHIP.wide * 1.6, 1.2, 4, { c: [0.15, 0.08, 0.045], rough: 0.7, metal: 0 }, at(0, SHIP.deck + 0.6, s * (SHIP.half - 2)), [0, SHIP.n * DEG, 0], 0.04);
  b.tube(at(0, 2.4, H - 0.6), at(0, 5.4, H + 6), 0.16, BEAM, 8);
  const masts: [number, number][] = [[8, 16.5], [0, 19], [-8, 15]];
  masts.forEach(([v, h], k) => {
    b.tube(at(0, 0, v), at(0, h, v), 0.2, BEAM, 9);
    for (const [y, w] of [[0.42, 5.2], [0.64, 4.2], [0.84, 3]]) { b.tube(at(-w, h * y, v + 0.2), at(w, h * y, v + 0.2), 0.09, BEAM, 6); for (let i = 0; i < 9; i++) { const u = (i / 8 - 0.5) * 1.8 * w; b.add(new THREE.SphereGeometry(0.24, 8, 6), paintOf([0.72, 0.67, 0.56]), at(u, h * y + 0.12, v + 0.2), [0, SHIP.n * DEG, 0], [w / 8 / 0.2, 0.9, 1]); } }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.tube(at(s * wide(v / H) * 0.98, 1.3, v - 1.2 + i * 0.8), at(s * 0.2, h * 0.62, v), 0.02, FINISH.rubber, 3);
    // Strings of bulbs from top to top, and down to both ends.
    const next = masts[k + 1]; if (next) wire(b, at(0, h, v), at(0, next[1], next[0]), 16, 1.4); for (const s of [-1, 1]) wire(b, at(0, h, v), at(s * wide(v / H), rim(v / H), v - 0.6), 14, 0.25);
  });
  wire(b, at(0, 16.5, 8), at(0, 5.4, H + 6), 20, 0.7); wire(b, at(0, 15, -8), at(0, 3.4, -H), 16, 0.7);
  b.box(GANG.x1 - GANG.x0 + 0.4, 0.1, 1.6, BOARD, [(GANG.x0 + GANG.x1) / 2, max(0.2, GANG.y) - 0.05, GANG.z]); lamp(at(0, 3, 3), [13, 8, 3.6], 1);
}
/** The five roofs, so that each stage is known from afar. */
function roofs({ b, lamp }: Decor) {
  for (const s of STAGES) {
    const at = local(s.x, s.z, s.n), W = s.w / 2, D = s.d / 2, a = s.n * DEG;
    b.box(s.w, 0.1, s.d, PLANKS, at(0, s.h + 0.02, 0), [0, a, 0]);
    for (let i = 0; i < 3; i++) { const q = at(W + 0.45, 0, -D + 0.8 + i * 0.0); b.box(1, s.h * (1 - i * 0.33), 0.5, BOARD, [q[0], (s.h * (1 - i * 0.33)) / 2, q[2]], [0, a, 0]); }
    if (s.id === 'sail') { // White cloth between two tall masts.
      const cloth = canvas([0.8, 0.77, 0.7]); for (const k of [-1, 1]) { b.tube(at(k * (W + 1.6), -0.5, D - 0.4), at(k * (W + 0.4), 10.2, D - 1.2), 0.13, FINISH.alu, 8).tube(at(k * (W + 4.6), 0, D + 1.6), at(k * (W + 0.4), 10.2, D - 1.2), 0.02, FINISH.darkAlu, 4); }
      sheet(b, (u, v) => { const t = u * 2 - 1, up = abs(t) ** 2.2; return at(t * (W + 0.4 + 1.8 * v * up), lerp(6.1 + 4.1 * up, 1 + 2.4 * (1 - abs(t)), v ** 1.25), lerp(D - 1.2 + 2 * (1 - up), -D - 1.4, v)); }, 28, 12, canvas([0.2, 0.175, 0.15]), cloth);
    } else if (s.id === 'tent') { // Sharp orange points.
      const cloth = canvas([0.8, 0.24, 0.04]), tips: [number, number, number][] = [[-W - 2.4, 8.4, D + 1.2], [0, 6.2, D + 2.6], [W + 2.4, 9.2, D + 0.6], [W + 1.6, 3.4, -D - 1], [0, 9.4, -D - 0.4], [-W - 1.6, 3.4, -D - 1]], mid: Vec3 = [0, 5.6, 0];
      tips.forEach((p, i) => { const q = tips[(i + 1) % tips.length]; sheet(b, (u, v) => { const e = (k: number) => lerp(p[k], q[k], u) * 1, sag = 4 * u * (1 - u); return at(lerp(mid[0], e(0) * (1 - 0.13 * sag), v), lerp(mid[1], e(1) - 0.9 * sag, v ** 1.5), lerp(mid[2], e(2) * (1 - 0.13 * sag), v)); }, 10, 8, cloth); if (p[1] > 5) b.tube(at(p[0] * 1.04, 0, p[2]), at(...p), 0.11, FINISH.alu, 8); });
    } else if (s.id === 'shell') { // Ribs of bent wood, each one bigger than the last.
      for (let i = 0; i < 8; i++) { const t = i / 7, R = 4 + 3.4 * t, z = -D + t * (s.d + 1.6), tone = 0.8 + 0.4 * hash(i, 3); sheet(b, (u, v) => { const q = PI * u; return at(cos(q) * (R + 0.9 * v) * 1.08, max(-0.2, sin(q) * (R + 0.7 * v) + 0.3), z + v * 1.35); }, 26, 3, { c: [0.42 * tone, 0.28 * tone, 0.155 * tone], rough: 14.62, metal: ((-s.n / 180) % 1 + 1) % 1 }); }
      sheet(b, (u, v) => at(cos(PI * u) * 4.3 * v, sin(PI * u) * 4 * v + 0.3, -D - 0.1), 20, 4, BEAM);
    } else if (s.id === 'main') {
      for (const k of [-1, 1]) for (const v of [-D, D]) for (const [e, f] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) b.tube(at(k * (W + 0.6) + e, 0, v + f), at(k * (W + 0.6) + e, 11.4, v + f), 0.05, FINISH.alu, 5);
      b.box(s.w + 3, 0.9, s.d + 1.6, { c: 0.03, rough: 0.7, metal: 0.2 }, at(0, 11.7, 0), [0, a, 0], 0.05); b.box(s.w + 3.2, 0.7, 0.2, { c: 0.02, rough: 0.6, metal: 0.2 }, at(0, 11.4, D + 0.85), [0, a, 0]); b.box(s.w, 9, 0.15, { c: 0.015, rough: 0.9, metal: 0 }, at(0, 6, -D - 0.3), [0, a, 0]);
    } else for (const k of [-1, 1]) { b.tube(at(k * W, 0, D), at(k * W, 4.4, D), 0.08, BEAM, 6).tube(at(k * W, 0, -D), at(k * W, 5, -D), 0.08, BEAM, 6); if (k > 0) sheet(b, (u, v) => at((u * 2 - 1) * (W + 0.4), lerp(5, 4.4, v) - 0.7 * sin(PI * v) * sin(PI * u) - 0.1, (v * 2 - 1) * (D + 0.3)), 10, 8, paintOf([0.2, 0.42, 0.45], 0.8)); }
    lamp(at(0, 3.6, D + 3), s.id === 'main' ? [9, 5, 12] : [8, 5.4, 3.6], 1.2);
  }
}
function decor(given: Decor) {
  const d: Decor = { ...given, b: grained(given.b) }, { b, lamp, sign } = d; PANES.length = BULBS.length = 0;
  // Paved square, harbour wall and jetty.
  b.add(new THREE.CircleGeometry(18.8, 72).rotateX(-PI / 2), STONE, [0, 0.03, 0]).box(QUAY.x * 2, 2.9, QUAY.z1 - QUAY.z0, STONE, [0, -1.41, (QUAY.z0 + QUAY.z1) / 2], [0, 0, 0], 0.05);
  for (const [r, c] of [[6.2, [0.24, 0.14, 0.1]], [12.4, [0.3, 0.26, 0.21]], [17.6, [0.24, 0.14, 0.1]]] as [number, RGB][]) b.add(new THREE.RingGeometry(r, r + 0.34, 96).rotateX(-PI / 2), { ...STONE, c }, [0, 0.036, 0]);
  for (let z = QUAY.z1 + 0.1; z < JETTY.z1; z += 0.24) b.add(new THREE.BoxGeometry(JETTY.x * 2, 0.07, 0.222), { ...BOARD, c: [0.36 * (0.8 + 0.4 * hash(z, 1)), 0.25, 0.16] }, [0, -0.035, z + 0.1]); for (const s of [-1, 1]) { b.box(0.14, 0.26, JETTY.z1 - QUAY.z1, BEAM, [s * 1.5, -0.2, (QUAY.z1 + JETTY.z1) / 2]); for (let z = QUAY.z1 + 1; z < JETTY.z1 + 1; z += 2.6) b.tube([s * 1.6, -4, z], [s * 1.6, 0.5, z], 0.13, BEAM, 7); }
  for (let x = -8.5; x < 9; x += 3.4) b.add(new THREE.CylinderGeometry(0.16, 0.2, 0.42, 12), FINISH.darkAlu, [x, 0.21, QUAY.z1 - 0.5]).add(new THREE.SphereGeometry(0.22, 12, 8), FINISH.darkAlu, [x, 0.44, QUAY.z1 - 0.5], [0, 0, 0], [1, 0.6, 1]);
  pier(d, given.b); houses(d); lighthouse(d); ship(d); roofs(d);
  // Basin of the fountain, with a hole for each jet.
  for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU, e = ((i + 1) / 22) * TAU - 0.006, tone = 0.88 + 0.24 * hash(i, 77), f: Finish = { c: [0.62 * tone, 0.55 * tone, 0.45 * tone], rough: 16.8, metal: 0 }, ring: [number, number][] = [[4.3, 0.04], [4.3, 0.2], [4.34, 0.24], [4.66, 0.24], [4.71, 0.2], [4.71, 0.04]]; for (let k = 0; k < ring.length - 1; k++) { const g = new THREE.BufferGeometry(), p: number[] = [], ix: number[] = [], N = 5; for (let j = 0; j <= N; j++) for (const [r, y] of [ring[k], ring[k + 1]]) { const t = lerp(a, e, j / N); p.push(sin(t) * r, y, 9 + cos(t) * r); } for (let j = 0; j < N; j++) ix.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 1, j * 2 + 3, j * 2 + 2); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); b.add(g, f).add(g.clone().setIndex(ix.slice().reverse()), f); } }
  for (const j of PLAY.jets) b.add(new THREE.CylinderGeometry(0.2, 0.3, 0.16, 20), FINISH.steel, [j.x, 0.1, j.z]);
  // Legs and platform of the wheel.
  for (const o of [-1.7, 1.7]) for (const s of [-1, 1]) b.tube([WHEEL.x, WHEEL.y, WHEEL.z + o * 0.6], [WHEEL.x + s * 5.6, -0.4, WHEEL.z + o], 0.2, paintOf([0.8, 0.78, 0.74], 0.45), 10); b.tube([WHEEL.x, WHEEL.y, WHEEL.z - 1.5], [WHEEL.x, WHEEL.y, WHEEL.z + 1.5], 0.42, paintOf([0.75, 0.2, 0.3], 0.4), 14);
  b.box(4.2, 0.12, 1.6, BOARD, [WHEEL.x, 0.08, WHEEL.z + 2.4]); sign('RODA', [WHEEL.x, 3.5, WHEEL.z + 2.2], 0, 2.4, 0.6, '#ffd27a', 2.2); for (const s of [-1, 1]) b.tube([WHEEL.x + s * 1.5, 0, WHEEL.z + 2.2], [WHEEL.x + s * 1.5, 3.9, WHEEL.z + 2.2], 0.06, FINISH.alu, 6); lamp([WHEEL.x, 3.2, WHEEL.z + 4], [11, 7, 3.4], 1);
  // Carousel: what stands still.
  b.add(new THREE.CylinderGeometry(CAROUSEL.r + 0.1, CAROUSEL.r + 0.25, 0.22, 48), paintOf([0.5, 0.06, 0.08]), [CAROUSEL.x, 0.11, CAROUSEL.z]); lamp([CAROUSEL.x, 2.9, CAROUSEL.z + 2.6], [46, 26, 10], 1.4); lamp([CAROUSEL.x - 2.4, 2.9, CAROUSEL.z - 1.4], [24, 14, 5.4], 1.4);
  for (const [x, z, n, c, name] of [[7, 18.4, -90, [0.5, 0.12, 0.09], 'GELADOS'], [-7, 18.4, 90, [0.1, 0.28, 0.35], 'FARTURAS'], [8.4, 3.6, -100, [0.55, 0.33, 0.09], 'PIPOCAS']] as [number, number, number, RGB, string][]) {
    stall(d, x, z, n, c, name, true, false); const at = local(x, z, n), pale: RGB = [0.62, 0.57, 0.47];
    goods(b, at, n, name, c);
    // Striped canvas hung around it, so that its back is worth looking at too: it falls in folds, deeper towards the hem.
    const drape = (len: number, put: (u: number, y: number, out: number) => Vec3, seed: number) => {
      const N = Math.round(len / 0.4);
      for (let i = 0; i < N; i++) sheet(b, (u, v) => {
        const q = ((i + u) / N) * len, loose = 0.25 + 0.75 * v, fold = sin(q * 9.5 + seed + 0.5 * sin(q * 3.1)) * 0.6 + sin(q * 17 + seed * 2 + v) * 0.25 + sin(q * 4.1 - v * 1.2) * 0.4;
        return put(q - len / 2, 2.66 - 2.58 * v - 0.03 * sin((u + i) * PI) ** 2 * (1 - v) + 0.035 * sin(q * 5 + seed) * v, 0.09 + 0.065 * fold * loose);
      }, 6, 5, canvas(i % 2 ? c : pale));
    };
    // Awning, slack between its poles, with a scalloped edge.
    const top = (u: number, v: number): Vec3 => at(-2.3 + 4.6 * u, 3.02 - 0.24 * v - 0.07 * sin(v * PI) - 0.03 * sin(u * PI * 4) ** 2, -1.4 + 2.9 * v);
    sheet(b, top, 12, 5, (u) => canvas(floor(u * 12) % 2 ? c : pale));
    for (const v of [0, 1]) for (let i = 0; i < 12; i++) sheet(b, (u, w) => { const p = top((i + u) / 12, v); return [p[0], p[1] - w * (0.16 + 0.1 * sin(u * PI)), p[2]]; }, 4, 1, canvas(i % 2 ? c : pale));
    for (const e of [0, 1]) for (let i = 0; i < 8; i++) sheet(b, (u, w) => { const p = top(e, (i + u) / 8); return [p[0], p[1] - w * (0.2 + 0.1 * sin(u * PI)), p[2]]; }, 4, 1, canvas(e ? c : pale));
    drape(4.12, (u, y, o) => at(u, y, -1.14 - o), x); for (const s of [-1, 1]) drape(2.2, (u, y, o) => at(s * (2.04 + o), y, u - 0.02), z + s);
    b.tube(at(-2.14, 2.68, -1.2), at(2.14, 2.68, -1.2), 0.03, BEAM, 5); for (const s of [-1, 1]) b.tube(at(s * 2.12, 2.68, -1.2), at(s * 2.12, 2.68, 1.1), 0.03, BEAM, 5);
  }
  for (const [x, z, k] of [[-12.6, 1.4, 0], [-10.2, 3.6, 1], [4.4, 21.4, 2], [-4.6, 21.6, 0], [11.4, 9.4, 1], [-34, 30.2, 2], [-30.4, 35.4, 0], [-33.6, 44.8, 1], [-41, 45.6, 2], [-38, 31.6, 0], [42.4, 44.4, 1], [28, -56, 2]]) parasol(b, x, z, ([[0.7, 0.12, 0.08], [0.06, 0.32, 0.42], [0.78, 0.42, 0.06]] as RGB[])[k], min(0, land(x, z)));
  // Towels on the sand.
  for (let i = 0; i < 16; i++) { const x = -36 + 9 * hash(i, 91), z = 31 + 17 * hash(i, 92), h = land(x, z); if (h < SEA + 0.35 || nearPier(x, z) < 2.2) continue; b.box(0.9, 0.03, 1.9, paintOf([0.3 + 0.5 * hash(i, 93), 0.15 + 0.5 * hash(i, 94), 0.2 + 0.4 * hash(i, 95)], 0.95), [x, h + 0.05, z], [0.08, hash(i, 96) * 3, 0], 0); }
  // Bunting and bulbs over the square, from the carousel out to the houses.
  for (let i = 0; i < 9; i++) { const a = (62 + i * 34) * DEG, p: Vec3 = [CAROUSEL.x, 6.4, CAROUSEL.z], q: Vec3 = [sin(a) * 17.8, 4.4, cos(a) * 17.8]; if (q[0] > 9 && q[2] < 6 && q[2] > -12) continue; b.tube([q[0], 0, q[2]], q, 0.05, BEAM, 6); wire(b, p, q, 16, 0.9); for (let k = 1; k < 26; k++) { const t = k / 26, c: Vec3 = [lerp(p[0], q[0], t), lerp(p[1], q[1], t) - 3.6 * t * (1 - t) - 0.02, lerp(p[2], q[2], t)], hue = ([[0.7, 0.08, 0.1], [0.75, 0.5, 0.05], [0.05, 0.35, 0.45], [0.75, 0.72, 0.66]] as RGB[])[k % 4]; sheet(b, (u, v) => [c[0] + (u - 0.5) * 0.3 * (1 - v) * cos(a + 1.57), c[1] - v * 0.36, c[2] - (u - 0.5) * 0.3 * (1 - v) * sin(a + 1.57)], 1, 1, canvas(hue)); } }
  for (const c of PLAY.cloths) { for (const s of [-1, 1]) for (const t of [-1, 1]) b.tube([c.x + s * c.hx, 0, c.z + t * c.hz], [c.x + s * c.hx, c.y, c.z + t * c.hz], 0.05, FINISH.alu, 6); for (const s of [-1, 1]) b.tube([c.x - c.hx, c.y - 0.02, c.z + s * c.hz], [c.x + c.hx, c.y - 0.02, c.z + s * c.hz], 0.06, paintOf([0.05, 0.3, 0.5]), 6).tube([c.x + s * c.hx, c.y - 0.02, c.z - c.hz], [c.x + s * c.hx, c.y - 0.02, c.z + c.hz], 0.06, paintOf([0.05, 0.3, 0.5]), 6); }
  for (const [n, p] of PALMS.entries()) {
    const y0 = min(0.1, land(p.x, p.z)), top: Vec3 = [p.x + cos(p.lean) * 1.3, y0 + p.h, p.z + sin(p.lean) * 1.3], at = (t: number): Vec3 => [lerp(p.x, top[0], t * t), lerp(y0 - 0.3, top[1], t), lerp(p.z, top[2], t * t)];
    // Trunk: one skin with a low ridge for every old leaf, thick at the foot, shaggy under the crown.
    const N = Math.round(p.h * 7), S = 9, ring: number[] = [], ix0: number[] = [];
    for (let i = 0; i <= N * 2; i++) { const t = i / (N * 2), a = at(t), k = i >> 1, r = (0.15 + 0.13 * (1 - t) ** 5 + 0.035 * smooth(0.82, 1, t)) * (0.98 + 0.05 * hash(k, n)) * [0.95, 1.065][i % 2]; for (let j = 0; j < S; j++) { const e = (j / S) * TAU, q = r * (1 + 0.03 * sin(e * 3 + k * 1.9)); ring.push(a[0] + cos(e) * q, a[1] + 0.012 * sin(e * 2 + k), a[2] + sin(e) * q); if (i < N * 2) { const o = i * S + j, o2 = i * S + ((j + 1) % S); ix0.push(o, o + S, o2, o2, o + S, o2 + S); } } }
    const bark = new THREE.BufferGeometry(); bark.setAttribute('position', new THREE.Float32BufferAttribute(ring, 3)); bark.setIndex(ix0); bark.computeVertexNormals();
    for (let i = 0; i < N; i++) { const g = new THREE.BufferGeometry().setAttribute('position', bark.attributes.position).setAttribute('normal', bark.attributes.normal), tone = 0.55 + 0.65 * hash(i, n + 5); g.setIndex(ix0.slice(i * S * 12, (i + 1) * S * 12)); b.add(g.toNonIndexed(), { c: [0.235 * tone, 0.2 * tone, 0.165 * tone], rough: 14.92, metal: 2 }); }
    for (let i = 0; i < 26; i++) { const a = i * 2.4, k = at(0.9 + 0.1 * hash(i, 3)); b.tube([k[0] + cos(a) * 0.12, k[1] - 0.06, k[2] + sin(a) * 0.12], [k[0] + cos(a) * 0.34, k[1] + 0.2, k[2] + sin(a) * 0.34], 0.035, BEAM, 5); }
    for (let i = 0; i < 7; i++) { const a = i * 2.2; b.add(new THREE.SphereGeometry(0.11, 10, 8), paintOf([0.14, 0.11, 0.04], 0.5), [top[0] + cos(a) * 0.24, top[1] - 0.16 - 0.08 * (i % 2), top[2] + sin(a) * 0.24]); }
    // Crown: young leaves stand, old ones hang and dry.
    const F = 28; for (let i = 0; i < F; i++) {
      const age = i / F, a = i * 2.4 + n, up = lerp(1.35, -0.5, age ** 0.8), L = (2.5 + 0.8 * hash(i, 8)) * (0.85 + p.h / 40), bend = 1.5 + 0.9 * hash(i, n), ca = cos(a), sa = sin(a), twist = (hash(i, 21) - 0.5) * 0.9;
      const line: Vec3[] = [[top[0], top[1], top[2]]], M = 14; let ang = up; for (let k = 0; k < M; k++) { const c = line[k], d = L / M; line.push([c[0] + ca * cos(ang) * d, c[1] + sin(ang) * d, c[2] + sa * cos(ang) * d]); ang -= (bend / M) * (0.5 + 1.1 * (k / M)); }
      const dry = age > 0.88, tone = 0.7 + 0.5 * hash(i, 9), c: RGB = dry ? [0.27 * tone, 0.19 * tone, 0.09 * tone] : mix([0.06 * tone, 0.105 * tone, 0.035 * tone], [0.105 * tone, 0.145 * tone, 0.045 * tone], hash(i, 31)), leaf: Finish = { c, rough: 17.5, metal: 0 };
      for (let k = 0; k < M; k += 2) b.tube(line[k], line[k + 2], 0.026 * (1 - (k / M) * 0.8), { c: [0.17, 0.17, 0.06], rough: 17.5, metal: 0 }, 4);
      const P: number[] = [], ix: number[] = [], K = 34; for (let k = 2; k < K; k++) for (const sd of [-1, 1]) {
        const t = k / K, q = t * M, m = min(M - 1, floor(q)), o = q - m, base = line[m].map((v, w) => lerp(v, line[m + 1][w], o)) as Vec3, dir = new THREE.Vector3(...line[m + 1]).sub(new THREE.Vector3(...line[m])).normalize(), l = 0.62 * sin(PI * min(1, 0.2 + t * 0.8)) ** 0.8 * (0.85 + 0.3 * hash(k * 2 + sd, i)), out3 = new THREE.Vector3(-sa * sd, 0.42 + twist * sd * 0.5, ca * sd).normalize(), away = dir.clone().multiplyScalar(0.75).add(out3).normalize(), wide = dir.clone().multiplyScalar(0.035), i0 = P.length / 3;
        for (const e of [0, 0.5, 1]) { const x = base[0] + away.x * l * e, y = base[1] + away.y * l * e - (dry ? 0.7 : 0.38) * l * e * e, z = base[2] + away.z * l * e, w = 1 - e * e * 0.92; P.push(x - wide.x * w, y - wide.y * w, z - wide.z * w, x + wide.x * w, y + wide.y * w, z + wide.z * w); } for (const f of [0, 2]) ix.push(i0 + f, i0 + f + 1, i0 + f + 2, i0 + f + 1, i0 + f + 3, i0 + f + 2);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(ix); g.computeVertexNormals(); b.add(g, leaf).add(g.clone().setIndex(ix.slice().reverse()).toNonIndexed(), leaf);
    }
  }
  // The arches themselves are built for every place; here the back of the board says where you are coming back to.
  for (const q of DOORS.town) if (q.look === 'arch') { const a = q.n * DEG; sign('ILHAS', [q.x - sin(a) * 0.05, 3.25, q.z - cos(a) * 0.05], q.n + 180, 3, 0.62, '#ffe2b0', 1.1); }
  // Far islets, so the sea has a distance.
  for (let i = 0; i < 9; i++) { const a = 0.4 + i * 0.71, R = 380 + 260 * hash(i, 81), s = 16 + 34 * hash(i, 82); sheet(b, (u, v) => { const t = u * TAU, e = 1 - v, q = e * (0.75 + 0.5 * noise(cos(t) * 2 + 9, sin(t) * 2 + 9, i)); return [cos(a) * R + cos(t) * s * q, SEA - 0.6 + s * 0.26 * (1 - e ** 1.5) * (0.55 + 0.9 * noise(cos(t) * e * 3 + 20, sin(t) * e * 3 + 20, i + 5)), sin(a) * R + sin(t) * s * 0.5 * q]; }, 30, 9, { c: [0.13, 0.17, 0.17], rough: 1, metal: 0 }); }
}

const people = (s: Spot, gap: number) => { const c = local(s.x, s.z, s.n)(0, 0, s.d / 2 + 6.2), q = s.id === 'main' ? 10 : 7; return { x0: c[0] - q, x1: c[0] + q, z0: c[2] - q, z1: c[2] + q, gap, y: 0, face: [s.x, s.z] as [number, number] }; };
export const town: Venue = {
  id: 'town', en: 'Festival Isles', pt: 'Ilhas do Festival', place: true, toys,
  rig: { cx: 0, cy: 9, cz: -26, floor: 0, halfWidth: 60, rest: 0.55, top: 14 },
  crowd: [{ x0: -14, x1: 14, z0: -12, z1: 21, gap: 3.4, y: 0, mingle: true }, ...STAGES.filter((s) => s.id !== 'light').map((s) => people(s, s.id === 'main' ? 1.25 : 1.35)), { x0: -40, x1: -30, z0: 30, z1: 47, gap: 3.2, y: 0, mingle: true }],
  outside: (x, z) => {
    if (hypot(x, z) < 26) return hypot(x - CAROUSEL.x, z - CAROUSEL.z) < 6 || hypot(x, z - 9) < 5.6 || abs(x - WHEEL.x) < 6 || abs(x) < 1.7 || (x < -8.5 && z > 4.5) || hypot(x, z) > (z > 12 && abs(x) < 8.6 ? 22.6 : 16.5) || [[7, 18.4], [-7, 18.4], [8.4, 3.6]].some(([a, c]) => hypot(a - x, c - z) < 2.6);
    if (land(x, z) < -0.12 || land(x, z) > 0.1 || nearPier(x, z) < 2.4) return true;
    if (PLAY.cloths.some((c) => hypot(c.x - x, c.z - z) < 2.8) || DOORS.town.some((d) => hypot(d.x - x, d.z - z) < 3.4) || PALMS.some((p) => hypot(p.x - x, p.z - z) < 0.8)) return true;
    return STAGES.some((s) => { const [u, v] = back(s.x, s.z, s.n, x, z); return hypot(x - s.x, z - s.z) < 22 && (v < s.d / 2 + 1.4 || abs(u) > s.w / 2 + 2.4) && !(x > -40 && x < -30 && z > 30); });
  },
  cameras: { crowd: { pos: [2.4, 1.9, 30], look: [-0.6, 5.4, 0], fov: 66 }, wide: { pos: [-14, 40, 92], look: [2, 0, -4], fov: 58 }, drone: { pos: [22, 74, 112], look: [2, 0, -8], fov: 52 }, stage: { pos: [TOWER.x + 3.2, TOWER.top + 2, TOWER.z + 2.6], look: [12, 1, 4], fov: 66 } },
  mirror: { y: SEA, rect: [-110, -110, 110, 110], wet: 1 }, far: 9000,
  ground: 'void', sky: 'dusk', room: null, haze: 0.0042, fog: 0.00022, air: 0.2, contact: 0.85, sunHigh: 0.62, stars: true, grade: [0.3, 0.26, 0.74], nightLight: [0.044, 0.054, 0.085], bounds: [-98, -104, 98, 84], walk: [-98, -104, 98, 84],
  solid: SOLID, decor,
  scene: (shared) => townScene(shared, toys, { sea: SEA, land: soil, paint, shore, glow, roof: (x, z) => smooth(3.4, 0.9, nearPier(x, z)), rocks: ROCKS, grass: GRASSES, ponds: [{ x: 0, z: 9, r: 4.35, y: 0.13, jets: PLAY.jets }], box: [-90, -98, 82, 64], cell: 0.8, plants: PLANTS }, { panes: PANES, bulbs: BULBS, stages: STAGES.map((s) => ({ ...s })), tower: TOWER, cabin: CABIN }),
  build() {
    const k = new StageKit(), side = (x: number) => ((x + 540) % 360) - 180;
    for (const s of STAGES) {
      const at = local(s.x, s.z, s.n), W = s.w / 2, D = s.d / 2, big = s.id === 'main', top = big ? 10.9 : s.id === 'light' ? 4.2 : 5;
      k.add('deck', 'stages', at(0, s.h / 2, 0), { r: [0, s.n, 0], s: [s.w, s.h, s.d] });
      const n = big ? 9 : s.id === 'light' ? 2 : 4, u = (i: number) => (i / (n - 1)) * 2 - 1;
      for (let i = 0; i < n; i++) k.add('beam', big ? 'main' : `${s.id}`, at(u(i) * (W - 0.8), big ? top : s.h, big ? D - 0.4 : -D + 0.7), big ? { aim: [side(s.n + u(i) * 28), 16] } : { r: FLOOR, aim: [side(s.n + u(i) * 34), 40] });
      if (big) for (let i = 0; i < 6; i++) k.add('beam', 'main floor', at((i / 5 - 0.5) * 15, s.h, -D + 1), { r: FLOOR, aim: [side(s.n + (i - 2.5) * 12), 52] });
      // Washes on the deck light the roof from inside.
      for (const e of big ? [-1, -0.35, 0.35, 1] : [-1, 1]) k.add('wash', 'roofs', at(e * (W - 0.7), s.h, D - 0.5), { r: FLOOR, aim: [side(s.n + 180 + e * 14), 34] });
      if (s.id !== 'light') for (const e of [-1, 1]) k.add('speaker', 'subs', at(e * (W + 1.3), 0, D + 0.2), { r: [0, s.n, 0], s: [1, big ? 4 : 2, 1], content: 'sub' });
      if (big) {
        for (const [x, w, h] of [[0, 9, 5.4], [-7.4, 3.2, 7], [7.4, 3.2, 7]]) k.add('screen', 'screens', at(x, s.h + 1.2 + h / 2, -D + 0.35), { r: [0, s.n, 0], s: [w, h, 0.2], content: 'show' });
        for (const e of [-1, 1]) { k.add('strobe', 'strobes', at(e * 5, top - 0.2, D - 0.6), { r: [0, s.n, 0] }); k.add('confetti', 'paper', at(e * 9, s.h, D - 0.4)); for (const f of [2.6, 6.4]) k.add('flame', 'flames', at(e * f, s.h, D - 0.4)); k.add('co2', 'co2', at(e * 4.6, s.h, D - 0.5)); k.add('laser', 'lasers', at(e * 3.4, s.h + 0.3, -D + 1.6), { aim: [side(s.n + e * 10), 12] }); }
      }
    }
    const S = local(SHIP.x, SHIP.z, SHIP.n); for (const v of [-7, -3.5, 3.5, 7]) k.add('beam', 'ship', S(-2.6, SHIP.deck, v), { r: FLOOR, aim: [side(SHIP.n - 90 + v * 4), 44] }); for (const v of [-8, 0, 8]) k.add('wash', 'masts', S(0.9, SHIP.deck, v + 1.4), { r: FLOOR, aim: [side(SHIP.n + 200), 78] });
    for (const [x, z] of [[-13.6, -10], [-2, -17.6], [10.4, -13.6]]) k.add('wash', 'square', [x, 0.05, z], { r: FLOOR, aim: [side((atan2(x, z) / DEG)), 40] });
    for (const [x, z] of [[-20, 70], [20, 74], [0, -98], [66, -86], [-84, 24]]) k.add('firework', 'rockets', [x, SEA + 0.2, z]);
    return { id: 'town', items: k.items };
  },
};

