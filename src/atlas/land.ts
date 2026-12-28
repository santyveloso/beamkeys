/** The lie of the land: where every place stands, its ground and its light, the heights between them and the roads. Pure, no graphics. */
import { hash, smooth } from '../core/math';
import type { RGB, StageId } from '../core/types';

export type P2 = [number, number];
export interface Spot {
  /** x to the right, z towards you, and the height of the ground. */
  x: number; z: number; y: number;
  /** Width of the model on the map, and radius of the land that belongs to the place. */
  w: number; r: number;
  /** Colour of its ground and of the light that falls on it. */
  soil: RGB; light: RGB;
  /** Direction to that light. */
  from: RGB;
}
const spot = (x: number, z: number, y: number, w: number, r: number, soil: RGB, light: RGB, from: RGB = [-0.74, 0.52, 0.42]): Spot => ({ x, z, y, w, r, soil, light, from });
const MAP: Record<Exclude<StageId, 'town' | 'works'>, Spot> = {
  festival: spot(0, -52, 6, 31, 21, [0.07, 0.13, 0.055], [0.64, 0.91, 1.3]), helix: spot(-49, -46, 9, 21, 14, [0.05, 0.06, 0.075], [0.69, 0.96, 1.25]),
  shards: spot(-73, -14, 0.5, 17, 11, [0.03, 0.045, 0.075], [0.53, 0.75, 1.6]), eightball: spot(-50, 13, 3.6, 27, 18, [0.42, 0.27, 0.09], [1.5, 1.0, 0.68]),
  paperbark: spot(63, -38, 4.8, 28, 18, [0.42, 0.17, 0.07], [1.45, 0.85, 0.62]), wicker: spot(71, -2, 2.4, 22, 14, [0.44, 0.19, 0.09], [1.6, 0.79, 0.54]),
  dunes: spot(47, 37, 2.4, 26, 18, [0.62, 0.36, 0.2], [1.5, 1.04, 0.83]), salt: spot(0, 45, 0.6, 27, 19, [0.8, 0.62, 0.7], [1.3, 0.82, 1.05]), lagoon: spot(-78.5, 18, 0.5, 16, 10, [0.72, 0.3, 0.38], [1.5, 1.2, 1.25]), bando: spot(-82, -47, 0.7, 23, 14, [0.05, 0.053, 0.06], [1.0, 0.95, 1.2]), dam: spot(34.5, -51, 7, 19, 10.5, [0.12, 0.1, 0.085], [1.1, 0.92, 1.0]), wave: spot(79, 21.5, 2.6, 17, 10, [0.4, 0.15, 0.07], [1.5, 0.78, 0.46]), champagne: spot(-60, 48, 2, 23, 14, [0.24, 0.17, 0.1], [1.45, 0.88, 0.66]),
  street: spot(0, -4, 6, 13, 10, [0.07, 0.07, 0.085], [0.9, 0.53, 0.95]), club: spot(-19, -20, 6, 11, 8, [0.05, 0.06, 0.05], [0.64, 1.35, 0.53]), warehouse: spot(-21, -3, 6, 13, 9, [0.1, 0.06, 0.06], [0.91, 0.68, 1.5]),
  cafe: spot(-18, 14, 6, 9, 7, [0.14, 0.09, 0.05], [1.5, 1.0, 0.68]), arena: spot(24, -23, 6, 21, 13, [0.06, 0.055, 0.075], [1.4, 0.57, 1.03]), loops: spot(41, -10, 6, 17, 10, [0.05, 0.065, 0.075], [0.44, 1.1, 1.15]),
  lattice: spot(18, 4, 6, 12, 8, [0.085, 0.07, 0.045], [1.45, 0.95, 0.58]), monolith: spot(32, 14.5, 6, 14, 9, [0.09, 0.09, 0.1], [1.05, 1.08, 1.2]), cellar: spot(-20, 28, 1.6, 11, 7, [0.1, 0.045, 0.035], [1.5, 0.5, 0.48]), well: spot(-36, 34, 1, 10, 7, [0.09, 0.06, 0.04], [1.5, 0.73, 0.49]),
};
/** The festival isles are on trial: until it is part of the world it stands where the city does. */
export const SPOTS: Record<StageId, Spot> = { ...MAP, town: MAP.street, works: MAP.warehouse };
export const WORLD = { x0: -150, x1: 150, z0: -118, z1: 84 };
const GROUNDS = Object.values(MAP);

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Corner values of the noise, kept once worked out: neighbours ask for the same ones again and again. 0 is "not yet". */
const SIDE = 640, kept = new Float64Array(SIDE * SIDE);
function corner(ix: number, iz: number) {
  const a = ix + SIDE / 2, b = iz + SIDE / 2; if (!(a >= 0 && a < SIDE && b >= 0 && b < SIDE)) return hash(ix, iz);
  const at = b * SIDE + a; return kept[at] || (kept[at] = hash(ix, iz));
}
function noise(x: number, z: number) {
  const ix = Math.floor(x), iz = Math.floor(z), u = x - ix, v = z - iz, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return mix(mix(corner(ix, iz), corner(ix + 1, iz), a), mix(corner(ix, iz + 1), corner(ix + 1, iz + 1), a), b);
}
export function fbm(x: number, z: number, n = 4) { let s = 0, k = 0.5; for (let i = 0; i < n; i++) { s += noise(x, z) * k; const t = x * 1.6 + z * 1.2; z = z * 1.6 - x * 1.2; x = t; k *= 0.5; } return s; }
// The noise lies between 0 and 1. Below, where even its extremes could not change the result it is not worked out: the heights are the same to the last bit.
/** The larger of `best` and the depth into a disc of land, r - distance. */
const disc = (best: number, r: number, dx: number, dz: number) => { const k = r - best; return k > 0 && dx * dx + dz * dz < k * k * 1.000001 ? Math.max(best, r - Math.hypot(dx, dz)) : best; };
let coastAt = NaN, coastX = 0;
/** Where the coast crosses this line of the map; the terrain is made line by line. */
function coast(z: number) { if (z !== coastAt) { coastAt = z; coastX = -66 + 7 * Math.sin(z * 0.06 + 1.2) + 12 * (fbm(z * 0.05 + 9, 3, 3) - 0.45) + (z < -28 ? 4 : 0); } return coastX; }
/** Depth into the sea before its edge is roughened: positive is land. The coast runs down the left side; Shards stands out in the water. */
function inland(x: number, z: number) {
  const { shards, helix, lagoon, bando } = SPOTS; let d = x - coast(z);
  if (d > -17) { const dx = (x - shards.x) / 1.2, dz = z - shards.z, k = d + 17; if (dx * dx + dz * dz < k * k * 1.000001) d = Math.min(d, Math.hypot(dx, dz) - 17); }
  return disc(disc(disc(disc(d, 8.5, x - shards.x, z - shards.z), 13, x - helix.x, z - helix.z), 9, x - lagoon.x, z - lagoon.z), 14, x - bando.x, z - bando.z);
}
const STEP = 1.9;
/** The land before it is cut into slabs. */
function raw(x: number, z: number): number {
  let d = inland(x, z); const west = smooth(-92, -130, x);
  // Open sea or solid land, whatever the roughness adds (-2.35 to 2.65).
  if (d < -4.2) return -3.4;
  if (d < 5.4 || west > 0) d += 5 * (fbm(x * 0.12, z * 0.12) - 0.47);
  const land = smooth(-1.5, 3, d); if (land === 0) return -3.4;
  const far = Math.max(smooth(-66, -104, z), smooth(84, 124, x), west * smooth(0, 10, d));
  let h = mix(-3.4, 2.4 + 7.5 * (fbm(x * 0.026 + 2, z * 0.026, 3) - 0.3), land);
  if (far > 0) { const ridge = 1 - Math.abs(2 * fbm(x * 0.026 + 3, z * 0.026, 3) - 1); h += far * land * (4 + 15 * ridge * ridge); }
  // Wicker burns at the bottom of a canyon.
  const rim = smooth(-0.1, 0.55, (z < 6 ? 1 : 0) + Math.abs(x - 63) / 26 - 0.4), wx = x - SPOTS.wicker.x, wz = (z - SPOTS.wicker.z) * 1.1;
  if (rim > 0 && wx * wx + wz * wz < 31.4 * 31.4) { const c = Math.hypot(wx, wz) + 5 * (fbm(x * 0.13, z * 0.13) - 0.47); h += 9 * smooth(12.5, 15.5, c) * smooth(29, 19, c) * rim; }
  // The city stands on one plateau that breaks off towards you.
  const side = Math.max(Math.abs(x - 7) - 45, -35 - z); if (side > 3.7 || z > 26.1) return h;
  const edge = Math.max(side, z - (21.5 + 1.6 * (fbm(x * 0.12, 4) - 0.5))) + 3 * (fbm(x * 0.1 + 7, z * 0.1) - 0.47);
  return mix(h, 6, smooth(2.2, 0, edge) * land);
}
/** Slabs of stone, one on top of the other, like the contour model an architect would cut. Where it is too steep for slabs it stays a plain slope. */
export function height(x: number, z: number): number {
  let h = raw(x, z);
  const k = h / STEP, f = Math.floor(k), steep = h > 6.5 ? Math.hypot(raw(x + 0.7, z) - h, raw(x, z + 0.7) - h) : 0;
  if (h > -1) h = mix((f + smooth(0.8, 1, k - f)) * STEP, h, smooth(0.35, 0.7, steep));
  // Every place gets level ground, cut into the slabs. Its rim wanders by up to 1.13 inwards.
  let bend = NaN;
  for (const s of GROUNDS) {
    const dx = x - s.x, dz = z - s.z, reach = s.r * 1.12 + 1.2; if (dx * dx + dz * dz > reach * reach) continue;
    if (bend !== bend) bend = 2.4 * (fbm(x * 0.16 + 11, z * 0.16) - 0.47);
    h = mix(h, s.y, smooth(s.r * 1.12, s.r * 1.02, Math.hypot(dx, dz) + bend));
  }
  return h;
}

export interface Road { a: StageId; b: StageId; path: P2[] }
const road = (a: StageId, b: StageId, ...path: P2[]): Road => ({ a, b, path });
/** The same connections as the doors you walk through. */
export const ROADS: Road[] = [
  road('street', 'festival', [0, -19], [0, -28], [0, -38]), road('street', 'helix', [-3, -19], [-9, -30], [-22, -38], [-38, -43]), road('street', 'eightball', [-6, 9], [-12, 6], [-28, 8], [-36, 11]),
  road('warehouse', 'shards', [-28, -4], [-40, -9], [-52, -12], [-65, -14]), road('street', 'paperbark', [7, -11], [14, -12], [34, -23], [42, -32], [50, -36]), road('street', 'wicker', [7, -4], [24, -5], [34, 1], [46, 4], [55, 4], [62, 3]),
  road('street', 'club', [-6, -15], [-13, -19]), road('street', 'warehouse', [-6, -3], [-14, -3]), road('street', 'cafe', [-6, 9], [-13, 13]), road('street', 'arena', [7, -14], [13, -19]), road('street', 'loops', [7, -7], [22, -10], [33, -10]), road('street', 'lattice', [7, 3], [11, 3]), road('street', 'monolith', [7, 13], [14, 17], [24, 18]),
  road('cafe', 'cellar', [-18, 19], [-19.5, 23]), road('cellar', 'well', [-25, 32], [-31, 34]), road('wicker', 'dunes', [70, 10], [66, 20], [58, 28]), road('eightball', 'lagoon', [-64, 16], [-68, 17], [-72, 18]), road('helix', 'bando', [-61, -44], [-66, -44], [-71, -45]), road('festival', 'dam', [19, -47], [23, -46], [28, -47]), road('wicker', 'wave', [77, 11], [79, 14]), road('dunes', 'salt', [33, 42], [24, 46], [15, 46]), road('salt', 'champagne', [-15, 48], [-27, 49], [-40, 48], [-50, 49]),
];
const curve = (p: readonly P2[], n: number): P2[] => { const out: P2[] = [], at = (i: number) => p[Math.max(0, Math.min(p.length - 1, i))]; for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < n; k++) { const t = k / n, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); out.push([f(0), f(1)]); } out.push(p[p.length - 1]); return out; };
export const roadLine = (r: Road) => curve(r.path, 16);
/** Which roads you take from one place to another. */
export function route(from: StageId, to: StageId): Set<Road> {
  const back = new Map<StageId, Road | null>([[from, null]]), q = [from], out = new Set<Road>();
  for (const n of q) for (const r of ROADS) for (const [p, o] of [[r.a, r.b], [r.b, r.a]]) if (p === n && !back.has(o)) { back.set(o, r); q.push(o); }
  for (let n = to; back.get(n);) { const r = back.get(n)!; out.add(r); n = r.a === n ? r.b : r.a; }
  return out;
}
