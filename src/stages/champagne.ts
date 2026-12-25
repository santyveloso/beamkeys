/**
 * "Champagne Pool": a flower of light over hot springs, between the bush and the sea. Seven leaves of stretched film rise
 * behind the desk; the water in front runs from burnt orange to teal, as it does at Waiotapu, New Zealand.
 * Built after concept images supplied by the project owner; the real spring was studied from photos on Wikimedia Commons.
 */
import * as THREE from 'three';
import { clamp, hash } from '../core/math';
import type { RGB, Vec3 } from '../core/types';
import type { Obstacle } from '../explore/walk';
import { FINISH } from '../render/builder';
import type { Plant } from '../render/plants';
import { outline, springs, type Leaf, type Look, type Springs, type VenueScene } from '../render/springs';
import { DOORS } from './doors';
import { fence } from './grounds';
import type { Decor, Venue } from './index';
import { FLOOR, StageKit } from './kit';

const { PI, sin, cos, hypot, max, min, abs, floor, atan2 } = Math;
/** Middle of the island, height of its deck, level of the main spring, and radius of the fence around the terraces. */
const SX = 0, SZ = -6, DECK = 2.4, POOL = 1.3, RING = 27, FOOT = 21.4;
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mixc = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const noise = (x: number, z: number, seed = 0) => { const i = floor(x), j = floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), h = (p: number, q: number) => hash(p + seed * 17.3, q - seed * 9.1); return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; };
const fbm = (x: number, z: number, seed = 0) => noise(x, z, seed) * 0.55 + noise(x * 2.1, z * 2.1, seed + 1) * 0.3 + noise(x * 4.3, z * 4.3, seed + 2) * 0.15;

// ---------- The land ----------

interface Pool { c: [number, number, number][]; y: number; deep: number; blue: number }
export const POOLS: Pool[] = [
  { c: [[-10, 0, 9.4], [8, 2.6, 8.2], [0, -6, 11.8]], y: POOL, deep: 2.3, blue: 0 },
  { c: [[12.4, 10.6, 5.3]], y: 0.62, deep: 3, blue: 1 },
  { c: [[19.6, 2.4, 3.6]], y: 0.42, deep: 2.6, blue: 0.75 },
  { c: [[6.2, 15.4, 3.1]], y: 0.36, deep: 1.5, blue: 0.35 },
  { c: [[-14.8, 9.6, 4.4]], y: 0.66, deep: 2.1, blue: 0.1 },
  { c: [[-7.6, 14.6, 3.5]], y: 0.42, deep: 1.2, blue: 0 },
  { c: [[-21, 0.6, 2.7]], y: 0.45, deep: 1.1, blue: 0 },
  { c: [[-3.8, 16.6, 1.8]], y: 0.24, deep: 0.8, blue: 0 },
  { c: [[18.4, 8, 1.7]], y: 0.3, deep: 0.9, blue: 0.5 },
  { c: [[11, 16.6, 1.6]], y: 0.28, deep: 0.9, blue: 0.6 },
];
/** Distance to the lip of a pool, negative over the water. The lips swell outwards in lobes, like the real ones. */
function lip(p: Pool, x: number, z: number, wob: number) {
  let d = 1e9;
  for (const [a, b, r] of p.c) { const q = hypot(x - a, z - b) - r, h = max(2.4 - abs(d - q), 0) / 2.4; d = min(d, q) - h * h * 0.6; }
  return d + wob;
}
const wobble = (x: number, z: number) => 1.5 * abs(noise(x * 0.42, z * 0.42, 3) * 2 - 1) - 0.55 + 0.4 * (noise(x * 1.15, z * 1.15, 4) - 0.5);
/** The coast runs behind the island and turns towards the audience on the right. */
const sea = (x: number, z: number) => {
  const right = max(0, x - 15), left = max(0, -x - 20), line = -20.5 + right * 1.45 - left * 0.95 - 1.2 * left * left / 60, steep = x > 15 ? 1.76 : x < -20 ? 1.38 : 1;
  return (line - z) / steep + 5 * (fbm(x * 0.09 + 3, z * 0.09, 6) - 0.5) + 2 * (noise(x * 0.4, z * 0.4, 7) - 0.5);
};
/** Bush on the left, and more behind the audience. */
const wild = (x: number, z: number) => max(-x - 37 + 7 * fbm(x * 0.06, z * 0.06, 8), z - 60 + 6 * fbm(x * 0.05, z * 0.05, 9) - max(0, 9 - abs(x)) * 2.5, (x * 0.6 + z * 0.8) - 55 - max(0, 20 - x) * 0.4);

const CREAM: RGB = [0.47, 0.42, 0.34], OCHRE: RGB = [0.5, 0.27, 0.08], RUST: RGB = [0.42, 0.13, 0.03], SINTER: RGB = [0.36, 0.32, 0.26], MOSS: RGB = [0.27, 0.27, 0.09], EARTH: RGB = [0.19, 0.145, 0.1], ROCK: RGB = [0.085, 0.07, 0.06];
const memo = new Map<number, Look>();
function ground(x: number, z: number): Look {
  const key = Math.round((x + 500) * 32) * 65536 + Math.round((z + 500) * 32), hit = memo.get(key);
  if (hit) return hit;
  const r = hypot(x - SX, z - SZ), off = sea(x, z), bush = wild(x, z);
  let h = 0, c: RGB = mixc(EARTH, SINTER, 0.45 * smooth(0.4, 0.7, fbm(x * 0.13, z * 0.13, 10))), wet = 0;
  const bed = 1 - smooth(RING - 2.6, RING - 0.3, r + 1.4 * (noise(x * 0.3, z * 0.3, 11) - 0.5));
  if (bed > 0 && off < 3) {
    // Small terraces: every step holds a film of water of its own colour behind a pale lip.
    const v = fbm(x * 0.12, z * 0.12, 12) * 11 + max(0, 24 - r) * 0.1 + 0.5 * noise(x * 0.9, z * 0.9, 13), step = floor(v), t = v - step, edge = smooth(0.62, 0.86, t) * (1 - smooth(0.93, 1, t)), k = hash(step, 21), tone = k < 0.3 ? OCHRE : k < 0.55 ? RUST : k < 0.75 ? CREAM : MOSS;
    h = bed * (0.05 + 0.05 * (step - 2) + 0.05 * smooth(0.94, 1, t) + 0.09 * edge);
    c = mixc(c, mixc(tone, CREAM, max(edge, 0.25 * smooth(0.5, 0.75, fbm(x * 0.5, z * 0.5, 14)))), bed); wet = bed * (1 - 0.75 * edge);
    const wob = wobble(x, z);
    let own: { y: number; d: number; deep: number; k: number } | null = null, top = h, tc = c, tw = wet;
    for (const p of POOLS) {
      const d = lip(p, x, z, wob);
      if (d < 0 && (!own || p.y > own.y)) own = { y: p.y, d, deep: p.deep, k: min(1, p.c[0][2] / 7.5) };
      else if (d >= 0 && d < 5) {
        // Outside: the lip, then a curtain of drips in two falls.
        const a = atan2(z - p.c[0][1], x - p.c[0][0]), flute = 0.14 * abs(sin(a * p.c[0][2] * 2.6 + 3 * noise(x, z, 15))), t2 = max(0, d - 0.34 + flute) / (0.35 + p.y * 1.15), fall = 0.62 * smooth(0, 0.42, t2) + 0.38 * smooth(0.55, 1, t2), y = p.y + 0.13 - (p.y + 0.3) * fall;
        if (y > top) { top = y; const drip = noise(a * p.c[0][2] * 1.7, y * 0.7, 16); tc = mixc(mixc(CREAM, OCHRE, smooth(0.35, 0.8, drip) * smooth(0, 0.3, t2) * 0.8), RUST, 0.45 * smooth(0.6, 0.9, drip) * smooth(0.2, 0.9, t2)); tw = 0.25 + 0.5 * smooth(0.02, 0.2, t2); }
      }
    }
    if (own && top < own.y + 0.02) { const q = -own.d, d = 0.16 * smooth(0, 0.3, q) + 0.2 * smooth(0.2, 1.3 * own.k, q) + own.deep * smooth(0.75 * own.k, 5 * own.k, q); top = max(top, own.y + 0.13 - d); tc = mixc(RUST, OCHRE, smooth(0, 0.4, q)); tw = 0.3; }
    h = top; c = tc; wet = tw;
  }
  if (off > -9) {
    // Shore: broken shelves of dark rock down to the surf.
    const t = smooth(-9, 7, off), crag = fbm(x * 0.24, z * 0.24, 17), big = floor(crag * 7) / 7 + 0.12 * smooth(0, 1, crag * 7 - floor(crag * 7)), k = smooth(-8.5, -4.5, off);
    h = h * (1 - k) + k * (2.6 * big - 0.2 - 6.6 * t * t + 0.7 * noise(x * 0.9, z * 0.9, 18) + 0.3 * noise(x * 2, z * 2, 22));
    c = mixc(c, mixc(ROCK, [0.2, 0.15, 0.1], smooth(0.4, 0.75, fbm(x * 0.6, z * 0.6, 19))), k); wet = wet * (1 - k) + k * 0.5 * smooth(-3.5, 0, off);
  }
  if (bush > -3) { const k = smooth(-3, 1, bush); h += k * (0.5 + 1.3 * fbm(x * 0.3, z * 0.3, 20)) + 21 * smooth(0, 62, bush) * smooth(6, -8, off); c = mixc(c, [0.055, 0.058, 0.026], k * 0.85); }
  const out: Look = { h, c, wet: wet * (1 - smooth(-3, 0, bush)) }; memo.set(key, out);
  return out;
}
function spring(x: number, z: number) {
  if (hypot(x - SX, z - SZ) > RING) return null;
  const wob = wobble(x, z); let best: Pool | null = null;
  for (const p of POOLS) if (lip(p, x, z, wob) < 0.12 && (!best || p.y > best.y) && ground(x, z).h < p.y + 0.16) best = p;
  return best && { y: best.y, blue: best.blue };
}

// ---------- The flower ----------

const HEART = new THREE.Vector3(0, 5.2, -11.2), TILT = 0.26, RIGHT = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, cos(TILT), -sin(TILT)), OUT = new THREE.Vector3(0, sin(TILT), cos(TILT));
/** From the left: angle from upright, length, half width, colours at the edge and at the tip. */
const PETALS: { a: number; l: number; w: number; c: RGB; tip: RGB }[] = [
  { a: -1.5, l: 16.6, w: 2.51, c: [0.16, 1, 0.1], tip: [0.75, 0.85, 0.06] },
  { a: -1, l: 17.6, w: 2.64, c: [1, 0.16, 0.025], tip: [1, 0.34, 0.03] },
  { a: -0.5, l: 18.8, w: 2.81, c: [1, 0.12, 0.03], tip: [1, 0.4, 0.04] },
  { a: 0, l: 20, w: 2.94, c: [1, 0.085, 0.025], tip: [1, 0.3, 0.05] },
  { a: 0.5, l: 18.8, w: 2.81, c: [1, 0.42, 0.03], tip: [1, 0.62, 0.06] },
  { a: 1, l: 17.6, w: 2.64, c: [0.5, 0.95, 0.05], tip: [0.1, 1, 0.16] },
  { a: 1.5, l: 16.6, w: 2.51, c: [0.05, 0.5, 1], tip: [0.12, 0.85, 1] },
];
/** How far the frame stands out from the edge of a petal. */
const rimAt = (s: number) => 0.42 * (0.2 + 0.8 * smooth(0, 0.4, s)), HALF = 0.25, OPEN = 0.56;
/** Each petal fills its share of the fan, so the frames of neighbours meet; past OPEN it closes to its own point. */
const half = (k: number, s: number) => {
  const u = clamp((s - OPEN) / (1 - OPEN), 0, 1);
  return ((2 + PETALS[k].l * s) * Math.tan(HALF) - rimAt(s) / cos(HALF)) * max(0, 1 - u ** 1.9) ** 0.85;
};
export function petal(k: number, s: number, v: number, lift = 0): THREE.Vector3 {
  const a = PETALS[k].a, w = half(k, s), side = v * w, along = 2 + PETALS[k].l * s, q = (along - 2) / 18.4;
  // They lean back at the foot and curl forward to the tip. The curl follows the distance from the heart, so edges that meet also line up in depth.
  const bow = 8 * q ** 2.1 - 0.9 * sin(PI * min(1, q)) + 0.55 * (v * v - 0.4) * (w / 3) + lift;
  return HEART.clone().addScaledVector(RIGHT, sin(a) * along + cos(a) * side).addScaledVector(UP, cos(a) * along - sin(a) * side).addScaledVector(OUT, bow);
}
/** The desk: curved shells with a lit window in each. Centre, turn, tilt, half length and height, colour. */
const PODS: { p: Vec3; ry: number; tilt: number; l: number; h: number; c: RGB }[] = [
  { p: [-1.75, 0.66, -3.15], ry: -0.3, tilt: -0.1, l: 1.75, h: 0.46, c: [1, 0.36, 0.04] }, { p: [1.75, 0.66, -3.15], ry: 0.3, tilt: 0.1, l: 1.75, h: 0.46, c: [0.4, 1, 0.08] },
  { p: [-4.6, 0.75, -4.3], ry: -0.62, tilt: 0.16, l: 1.7, h: 0.56, c: [1, 0.2, 0.04] }, { p: [4.6, 0.75, -4.3], ry: 0.62, tilt: -0.16, l: 1.7, h: 0.56, c: [0.06, 0.6, 1] },
  { p: [-3.7, 2.1, -7.2], ry: -0.4, tilt: 0.62, l: 1.9, h: 0.6, c: [0.95, 0.5, 0.05] }, { p: [3.7, 2.1, -7.2], ry: 0.4, tilt: -0.62, l: 1.9, h: 0.6, c: [0.12, 1, 0.25] },
];
const podAt = (q: (typeof PODS)[number], s: number, v: number) => { const x = (s * 2 - 1) * q.l, y = v * q.h * max(0, 1 - (s * 2 - 1) ** 2) ** 0.75 + 0.12 * sin((s * 2 - 1) * 2.4), z = 0.22 * (1 - v * v); return new THREE.Vector3(x * cos(q.tilt) - y * sin(q.tilt), x * sin(q.tilt) + y * cos(q.tilt), z).applyAxisAngle(new THREE.Vector3(0, 1, 0), q.ry).add(new THREE.Vector3(q.p[0], q.p[1] + DECK, q.p[2])); };
/** Arched window behind the DJ. */
const archAt = (s: number, v: number) => new THREE.Vector3(v * 1.75 * (1 - 0.55 * s ** 2.2) * min(1, 1.02 - s ** 7), DECK + 0.1 + s * 3.5, -8.5 - 0.5 * s + 0.3 * (1 - v * v));

const LEAVES: Leaf[] = [
  ...PETALS.map((p, k): Leaf => ({ at: (s, v) => petal(k, s, v), colour: p.c, tip: p.tip, width: p.w, row: (k - 3) / 3, neon: 0.075, ribs: 11, rows: 48, cols: 12 })),
  ...PODS.map((q, k): Leaf => ({ at: (s, v) => podAt(q, s, v), colour: q.c, tip: q.c, width: q.h, row: (k % 2 ? 1 : -1) * 0.3, neon: 0.028, ribs: 5, rows: 18, cols: 6 })),
  { at: archAt, colour: [1, 0.3, 0.06], tip: [1, 0.55, 0.16], width: 1.7, row: 0, neon: 0.04, ribs: 4, rows: 20, cols: 8 },
];

const trees = () => {
  const out: Springs['trees'] = [];
  for (let i = 0; i < 5200 && out.length < 760; i++) {
    const far = i % 3 === 0, x = -150 + 250 * hash(i, 31), z = -96 + 210 * hash(i, 32), b = wild(x, z);
    if (b < 1.5 || (far ? b < 14 : b > 26) || sea(x, z) > -3) continue;
    const size = 2.4 + 2.6 * hash(i, 33) + min(1.6, b * 0.06);
    if (out.some((t) => abs(t.x - x) < 9 && hypot(t.x - x, t.z - z) < (t.size + size) * 0.56)) continue;
    out.push({ x, y: ground(x, z).h - size * 0.36, z, size });
  }
  // Low scrub hides where the bush begins.
  for (let i = 0; i < 1500 && out.length < 1050; i++) { const x = -90 + 160 * hash(i, 41), z = -60 + 150 * hash(i, 42), b = wild(x, z); if (b > -1.2 && b < 3.4 && sea(x, z) < -3 && !DOORS.champagne.some((d) => hypot(d.x - x, d.z - z) < 5)) out.push({ x, y: ground(x, z).h - 0.5, z, size: 0.8 + 1.1 * hash(i, 43) }); }
  return out;
};
const vapour = () => {
  const out: Springs['steam'] = [];
  for (let i = 0; i < 54; i++) {
    const p = POOLS[i < 34 ? 0 : 1 + (i % (POOLS.length - 1))], [cx, cz, r] = p.c[i < 34 ? i % 3 : 0], a = hash(i, 51) * 2 * PI, q = r * (0.35 + 0.6 * hash(i, 52)), x = cx + cos(a) * q, z = cz + sin(a) * q;
    if (hypot(x - SX, z - SZ) > 9.6 && abs(x) > 1.5) out.push([x, p.y + 0.2, z, 1.5 + 1.6 * hash(i, 53)]);
  }
  return out;
};
/** The same places, planted: coastal trees with bent trunks near the edge, taller ones up the slope, and shrubs wherever light reaches. */
let planting: Plant[] | null = null;
const planted = (): Plant[] => planting ??= (() => {
  const out: Plant[] = trees().map((t, i) => { const low = t.size < 2, b = wild(t.x, t.z); return { kind: low ? 'bush' : b < 12 && hash(i, 71) < 0.7 ? 'coast' : 'canopy', x: t.x, y: ground(t.x, t.z).h - (low ? 0.12 : 0.085 * t.size), z: t.z, tall: low ? 1.1 + 1.3 * hash(i, 72) : (b < 12 ? 1.15 : 1.5) * t.size, turn: hash(i, 73) * 6.283, tint: hash(i, 74) }; });
  // Young growth and ferns of leaf along the edge and between the trunks.
  for (let i = 0, n = 0; i < 16000 && n < 1300; i++) {
    const x = -84 + 170 * hash(i, 81), z = -60 + 160 * hash(i, 82), b = wild(x, z);
    if (b < 0.2 || b > 24 || sea(x, z) > -3 || hash(i, 83) > 1.15 * fbm(x * 0.2, z * 0.2, 84)) continue;
    n++; out.push({ kind: 'bush', x, y: ground(x, z).h - 0.1, z, tall: 0.3 + 0.8 * hash(i, 85) ** 3, turn: hash(i, 86) * 6.283, tint: hash(i, 87) });
  }
  return out;
})();
/** How much of the sun and sky reaches the ground under the crowns, and the leaves that lie there. */
const shadeAt = (() => {
  const cells = new Map<number, Plant[]>(), key = (x: number, z: number) => Math.floor((x + 400) / 8) * 1000 + Math.floor((z + 400) / 8);
  return (x: number, z: number) => {
    if (!cells.size) for (const p of planted()) if (p.tall > 2) for (let a = -8; a <= 8; a += 8) for (let b = -8; b <= 8; b += 8) { const k = key(p.x + a, p.z + b), l = cells.get(k) ?? []; if (!l.includes(p)) l.push(p); cells.set(k, l); }
    let open = 1; for (const p of cells.get(key(x, z)) ?? []) { const r = p.tall * (p.kind === 'coast' ? 0.78 : 0.62), d = hypot(x - p.x, z - p.z) / r; if (d < 1.25) open *= 1 - 0.62 * (1 - smooth(0.55, 1.25, d)); }
    return open;
  };
})();
const shaded = (x: number, z: number): Look => { const g = ground(x, z); if (wild(x, z) < -6) return g; const open = shadeAt(x, z), k = smooth(-1, 3, wild(x, z)); return { ...g, open: (g.open ?? 1) * open, c: mixc(g.c, [0.04, 0.027, 0.015], k * (0.62 + 0.33 * (1 - open))) }; };
let place: VenueScene | null = null;
const scene: Venue['scene'] = (shared) => (place ??= { kept: true, ...springs(shared, {
  ground: shaded, spring, sea, seaLevel: -1.5, fine: { box: [-30, -31, 30, 23], cell: 0.25 }, wide: { box: [-150, -99, 102, 117], cell: 1.5 }, trees: trees(), plants: planted(), steam: vapour(), leaves: LEAVES,
  lights: [...PETALS.map((_, k) => { const p = petal(k, 0.6, 0, 2.4); return { leaf: k, at: [p.x, p.y, p.z] as Vec3, power: 62, radius: 3 }; }), { leaf: LEAVES.length - 1, at: [0, DECK + 2.4, -6.9], power: 5, radius: 0.8 }],
}) });

// ---------- Steel, stone and timber ----------

const SHELL = { c: [0.4, 0.385, 0.37] as Vec3, rough: 0.38, metal: 0.25 }, BRONZE = { c: [0.13, 0.105, 0.09] as Vec3, rough: 0.35, metal: 0.3 }, BASALT = { c: [0.035, 0.034, 0.036] as Vec3, rough: 9.52, metal: 0 }, PLANK = { c: [0.13, 0.082, 0.052] as Vec3, rough: 3.78, metal: 0 };
const arr = (p: THREE.Vector3): Vec3 => [p.x, p.y, p.z];
/** Room between two neighbours at its tightest, seen from the front, with the metal rims counted in. */
export function petalGap(k: number): number {
  const flat = (i: number, v: number) => Array.from({ length: 121 }, (_, n) => { const s = n / 120, p = petal(i, s, v).sub(HEART); return { x: p.dot(RIGHT), y: p.dot(UP), rim: rimAt(s) }; });
  let best = 1e9; const a = flat(k, 1), b = flat(k + 1, -1);
  for (const p of a) for (const q of b) best = min(best, hypot(p.x - q.x, p.y - q.y) - p.rim - q.rim);
  return best;
}
/** Carries a closed profile around the edge of a leaf. `prof` holds (outwards, towards the audience) in metres. */
function frame(l: Leaf, n: number, prof: [number, number][], front: THREE.Vector3, slim = false): THREE.BufferGeometry {
  const line = outline(l, n), M = line.length, K = prof.length, pos: number[] = [], idx: number[] = [], mid = l.at(0.55, 0);
  line.forEach(({ p, s }, i) => {
    const t = line[(i + 1) % M].p.clone().sub(line[(i + M - 1) % M].p).normalize(), o = t.clone().cross(front).normalize();
    if (i !== 0 && o.dot(p.clone().sub(l.at(clamp(line[i].s, 0.02, 0.98), 0))) < 0) o.negate(); else if (i === 0 && o.dot(p.clone().sub(mid)) < 0) o.negate();
    for (const [a0, b] of prof) { const a = a0 * (slim ? 0.2 + 0.8 * smooth(0, 0.4, s) : 1); pos.push(p.x + o.x * a + front.x * b, p.y + o.y * a + front.y * b, p.z + o.z * a + front.z * b); }
  });
  for (let i = 0; i < M; i++) for (let j = 0; j < K; j++) { const a = i * K + j, b = i * K + ((j + 1) % K), c = ((i + 1) % M) * K + j, d = ((i + 1) % M) * K + ((j + 1) % K); idx.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const flat = g.toNonIndexed(); flat.computeVertexNormals();
  // Outside must face out, whichever way the edge was walked.
  const q = flat.getAttribute('position'), nn = flat.getAttribute('normal'), centre = new THREE.Vector3(); let good = 0;
  for (let f = 0; f < q.count; f += 3) { const i = floor(f / 6 / K); if (i >= M) break; centre.set(0, 0, 0); for (let j = 0; j < K; j++) centre.add(new THREE.Vector3(pos[(i * K + j) * 3], pos[(i * K + j) * 3 + 1], pos[(i * K + j) * 3 + 2])); centre.divideScalar(K); good += Math.sign((q.getX(f) - centre.x) * nn.getX(f) + (q.getY(f) - centre.y) * nn.getY(f) + (q.getZ(f) - centre.z) * nn.getZ(f)); }
  if (good < 0) { const a = q.array as Float32Array; for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const v = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = v; } flat.computeVertexNormals(); }
  return flat;
}
function lattice(b: Decor['b'], a: THREE.Vector3, z: THREE.Vector3, w: number, r: number) {
  const d = z.clone().sub(a), len = d.length(), n = max(2, Math.round(len / (w * 1.5))), t = d.normalize(), u = new THREE.Vector3(0, 0, 1).cross(t).normalize(), v = t.clone().cross(u), at = (i: number, k: number) => a.clone().addScaledVector(t, (len * i) / n).addScaledVector(u, cos((k / 3) * 2 * PI) * w * 0.58).addScaledVector(v, sin((k / 3) * 2 * PI) * w * 0.58);
  for (let k = 0; k < 3; k++) { b.tube(arr(at(0, k)), arr(at(n, k)), r, FINISH.darkAlu, 6); for (let i = 0; i < n; i++) b.tube(arr(at(i, k)), arr(at(i + 1, (k + 1) % 3)), r * 0.55, FINISH.darkAlu, 4); }
}
function decor(d: Decor) {
  const { b, line, lamp } = d;
  // The island: dark stone, flat where the bridge lands.
  const isle = new THREE.Shape(), R = 9.8;
  for (let i = 0; i <= 72; i++) { const a = (i / 72) * 2 * PI, x = cos(a) * R, z = min(3, SZ - 1 + sin(a) * R); if (i) isle.lineTo(x, -z); else isle.moveTo(x, -z); }
  b.add(new THREE.ExtrudeGeometry(isle, { depth: DECK - 0.03, bevelEnabled: false }).rotateX(-PI / 2), BASALT);
  for (let i = 0; i < 60; i++) { const a = (i / 60) * 2 * PI, x = cos(a) * (R + 0.12), z = SZ - 1 + sin(a) * (R + 0.12); if (z < 2.7) b.box(1.12, 0.16, 0.34, { c: 0.09, rough: 0.45, metal: 0.3 }, [x, DECK - 0.1, z], [0, -a + PI / 2, 0], 0.02); }
  // Petals: a deep metal rim, a spine, and curved ribs behind the film.
  const RIM: [number, number][] = [[-0.03, 0.1], [0.07, 0.24], [0.34, 0.16], [0.42, -0.35], [0.24, -0.85], [0.02, -0.6]];
  PETALS.forEach((_, k) => {
    const l = LEAVES[k]; b.add(frame(l, 44, RIM, OUT, true), SHELL);
    for (let i = 1; i < 11; i++) { const s = 0.06 + i * 0.083; for (let j = 0; j < 8; j++) { const at = (v: number) => arr(petal(k, clamp(s - 0.05 * (1 - v * v), 0, 1), v, -0.09)); b.tube(at(j / 4 - 1), at((j + 1) / 4 - 1), 0.035, FINISH.darkAlu, 4); } }
    // Cross truss that carries the lamps.
    const q = 0.5, L = petal(k, q, -0.98, 0.5), Z = petal(k, q, 0.98, 0.5); lattice(b, L, Z, 0.42, 0.028);
    // Every petal is propped from behind.
    const back = petal(k, 0.55, 0, -0.7), low = new THREE.Vector3(PETALS[k].a * 6.2, 0.6, -21.5 + abs(PETALS[k].a) * 4.6); lattice(b, back, low, 0.9, 0.07);
    lattice(b, petal(k, 0.86, 0, -0.5), back.clone().lerp(low, 0.42), 0.6, 0.05);
    if (k) for (const s of [0.36, 0.6]) lattice(b, petal(k - 1, s, 0, -1), petal(k, s, 0, -1), 0.6, 0.045);
    b.box(1.9, 1.5, 1.9, { c: 0.16, rough: 6.85, metal: 0 }, [low.x, 0.4, low.z], [0, k, 0], 0.05);
  });
  // The desk: three shells inside one another around each window.
  const facing = (ry: number) => new THREE.Vector3(sin(ry), 0, cos(ry));
  PODS.forEach((q, i) => { const l = LEAVES[7 + i], n = facing(q.ry); b.add(frame(l, 18, [[0, 0.05], [0.09, 0.14], [0.2, 0.02], [0.16, -0.5], [0, -0.4]], n), SHELL).add(frame(l, 18, [[0.24, -0.03], [0.34, 0.06], [0.45, -0.08], [0.4, -0.7], [0.24, -0.6]], n), BRONZE); });
  const door = LEAVES[LEAVES.length - 1], F = facing(0);
  for (const [a, f] of [[0, SHELL], [0.3, BRONZE], [0.62, SHELL], [0.95, BRONZE]] as const) b.add(frame(door, 24, [[a, 0.1 - a * 0.3], [a + 0.11, 0.24 - a * 0.3], [a + 0.25, 0.08 - a * 0.3], [a + 0.2, -0.6], [a, -0.5]], F), f);
  b.box(4.6, 0.1, 1.25, BRONZE, [0, DECK + 1.0, -3.95], undefined, 0.04);
  // Bridge: heavy beams, piles in the water, boards that overhang.
  const Z0 = 3, run = FOOT + 0.1 - Z0, y = (z: number) => DECK - (DECK * (z - Z0)) / run;
  for (const s of [-1, 1]) { b.tube([s * 0.95, y(Z0) - 0.3, Z0], [s * 0.95, y(Z0 + run) - 0.02, Z0 + run], 0.12, PLANK, 6); for (let z = 5.2; z < FOOT - 3; z += 3.1) b.tube([s * 0.92, ground(s * 0.92, z).h - 0.6, z], [s * 0.92, y(z) - 0.1, z], 0.1, PLANK, 8); }
  for (let z = Z0 + 0.1; z < FOOT; z += 0.24) b.box(2.1, 0.05, 0.2, { c: [0.13 + 0.05 * hash(z, 5), 0.085 + 0.03 * hash(z, 5), 0.055], rough: 3.82, metal: 0 }, [0, y(z) - 0.02, z], [2.4 / run, 0, 0], 0);
  for (let z = 5; z < FOOT; z += 3.1) for (const s of [-1, 1]) line([s * 0.8, y(z) + 0.12, z], [s * 0.8, y(z) + 0.12, z + 0.3], 0.035, [5, 2.9, 1.2]);
  // Fence around the springs, with a gap for the bridge.
  const arc = (a: number): [number, number] => [SX + sin(a) * RING, SZ + cos(a) * RING], pts = (a: number, z: number) => Array.from({ length: 25 }, (_, i) => arc(a + ((z - a) * i) / 24));
  fence(d, pts(-1.75, -0.056), [], { steel: true, step: 2.4, tall: 1.12 }); fence(d, pts(0.056, 1.02), [], { steel: true, step: 2.4, tall: 1.12 });
  lamp([-3, 3.2, FOOT + 6], [5, 3, 1.7], 2);
  // Loose stones where the bush begins.
  for (let i = 0; i < 260; i++) { const x = -48 + 92 * hash(i, 61), z = -26 + 88 * hash(i, 62), e = wild(x, z), s = 0.2 + 0.8 * hash(i, 63) ** 3; if ((e > -3.4 && e < 0 || sea(x, z) > -8 && sea(x, z) < 1) && hypot(x, z - SZ) > RING + 1.5) b.add(new THREE.IcosahedronGeometry(s, 1), { c: [0.15, 0.125, 0.1], rough: 9.92, metal: 0 }, [x, ground(x, z).h + s * 0.15, z], [i, i * 2, 0], [1.3, 0.75, 1]); }
}

const ring: Obstacle[] = Array.from({ length: 60 }, (_, i) => { const a = -1.75 + ((i + 0.5) / 60) * 2.95; return { x: SX + sin(a) * RING, z: SZ + cos(a) * RING, hx: 0.72, hz: 0.12, sin: sin(a), cos: cos(a), bottom: 0, top: 1.3 }; }).filter((o) => abs(o.x) > 1.55);
/** Where people cannot go: over the fence, into the bush, down the rocks. */
const closed = (x: number, z: number) => hypot(x - SX, z - SZ) < RING + 0.5 || wild(x, z) > -2.4 || sea(x, z) > -10.5;
/** The same limits for whoever walks, as a row of posts. */
const edge: Obstacle[] = [];
for (let x = -46; x <= 46; x += 1.5) for (let z = -30; z <= 66; z += 1.5) if (hypot(x - SX, z - SZ) > RING + 1 && closed(x, z) && [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].some(([a, b]) => !closed(x + a, z + b)) && Math.hypot(x, z - 58) > 5) edge.push({ x, z, hx: 0.78, hz: 0.78, sin: 0, cos: 1, bottom: 0, top: 4 });

export const champagne: Venue = {
  id: 'champagne', en: 'Champagne Pool', pt: 'Champagne Pool',
  rig: { cx: 0, cy: 10, cz: -8, floor: DECK, halfWidth: 20, rest: 0.16, top: 18 },
  crowd: [{ x0: -26, x1: 27, z0: 12, z1: 40, gap: 0.86, y: 0, face: [0, -6] }, { x0: -44, x1: 40, z0: -14, z1: 58, gap: 1.75, y: 0, face: [0, -6] }],
  cameras: {
    crowd: { pos: [-1.5, 5.2, 31.5], look: [0, 9, -8], fov: 56 }, wide: { pos: [27, 7.5, 27], look: [-2.5, 7.4, -7], fov: 56 },
    drone: { pos: [0, 21, 54], look: [0, 5.5, -4], fov: 50 }, stage: { pos: [0.6, DECK + 2.7, -7.7], look: [-0.5, 3.1, 16], fov: 68 },
  },
  mirror: { y: POOL, rect: [-40, -24, 40, 62], wet: 1 },
  ground: 'void', sky: 'coast', skyLight: [0.86, 0.64, 0.62], room: null, bounce: 1.15, haze: 0.011, fog: 0.0008, bounds: [-44, -34, 44, 62], walk: [-44, -14, 42, 60], foot: FOOT,
  scene, decor, solid: [...ring, ...edge], outside: closed,
  build() {
    const k = new StageKit(), aim = (p: Vec3, q: Vec3): [number, number] => { const v = new THREE.Vector3(...q).sub(new THREE.Vector3(...p)).normalize(); return [(atan2(v.x, v.z) * 180) / PI, (Math.asin(v.y) * 180) / PI]; };
    k.add('deck', 'deck', [0, DECK / 2, -5.5], { s: [9, DECK, 17] });
    k.add('booth', 'booth', [0, DECK, -5.1], { s: [0.95, 1, 1] });
    // Lamps along the edges of the petals, looking out over the water.
    for (let i = 0; i < 7; i++) for (const v of [-1, 1]) for (const s of [0.3, 0.44, 0.58]) { if ((i === 0 && v < 0) || (i === 6 && v > 0)) continue; const p = arr(petal(i, s, v * 1.02, 0.75)); k.add('beam', 'petals', p, { r: [-20, 0, 0], aim: aim(p, [p[0] * 2.1, 2 + s * 5, 26]) }); }
    // Seven behind the flower, straight into the sky.
    for (let i = 0; i < 7; i++) { const p = arr(petal(i, 0.8, 0, -0.6)), u = (i - 3) / 3; k.add('beam', 'crown', p, { r: FLOOR, aim: aim(p, [p[0] + u * 26, p[1] + 30 - abs(u) * 9, p[2] - 9]) }); }
    // On the cross trusses: patterns on the deck and the springs.
    for (let i = 0; i < 7; i++) for (const v of [-0.5, 0.5]) { const p = arr(petal(i, 0.5, v, 0.72)); k.add('spot', 'trusses', p, { aim: aim(p, [p[0] * 0.75 + v * 5, 1, 4 + abs(i - 3)]) }); }
    k.mirror((s) => {
      for (let i = 0; i < 4; i++) { const a = 0.35 + i * 0.36, p: Vec3 = [s * sin(a) * 9, DECK, SZ - 1 + cos(a) * 9]; k.add('beam', 'island', p, { r: FLOOR, aim: aim(p, [s * (12 + i * 9), 12 - i, 22 - i * 6]) }); }
      for (let i = 0; i < 4; i++) { const p: Vec3 = [s * (5.6 + i * 0.9), DECK, -7.4 - i * 0.7]; k.add('wash', 'washes', p, { r: FLOOR, aim: aim(p, arr(petal(3 + s * min(3, i + (i ? 0 : 0)), 0.5, 0))) }); }
      for (const i of [1, 2]) { const p = arr(petal(3 + s * i, 0.2, 0, 0.8)); k.add('strobe', 'strobes', p, { r: [-8, s * i * 9, 0] }); }
      k.add('blinder', 'blinders', [s * 6.9, DECK + 0.45, -2.2], { aim: [s * 14, 6] });
      k.add('laser', 'lasers', [s * 7.6, DECK + 0.3, -4.2], { aim: [s * 8, 7] }); { const p = arr(petal(3 + s * 3, 0.62, -s, 0.9)); k.add('laser', 'lasers', p, { aim: [s * -12, 1] }); }
      for (const a of [0.62, 0.95, 1.28]) k.add('flame', 'flames', [s * sin(a) * 9.3, DECK, SZ - 1 + cos(a) * 9.3], { s: [0.9, 1, 1] });
      for (const a of [0.75, 1.15]) k.add('co2', 'co2', [s * sin(a) * 9.2, DECK, SZ - 1 + cos(a) * 9.2], { r: [16, 0, s * 12] });
      for (const a of [0.5, 0.86]) k.add('spark', 'sparks', [s * sin(a) * 9.3, DECK, SZ - 1 + cos(a) * 9.3], { s: [0.9, 1, 1] });
      k.add('confetti', 'confetti', [s * 8, DECK, -1.6], { r: [30, 0, s * 10] });
      k.add('firework', 'fireworks', [s * 6.4, DECK, -14.2]);
      k.add('speaker', 'pa', [s * 9.2, 10.4, -3.8], { s: [11, 1, 1], content: 'array', r: [0, s * 10, 0] });
      k.add('speaker', 'subs', [s * 7.4, DECK, -8.4], { s: [1, 2, 1], content: 'sub', r: [0, s * 14, 0] });
    });
    return { id: 'champagne', items: k.items };
  },
};
