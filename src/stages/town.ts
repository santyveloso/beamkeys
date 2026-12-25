/** A white town of flat roofs around a mirror of water. The jets throw you up, the awnings bounce, and the roofs are the way round. On trial beside the old street. */
import * as THREE from 'three';
import { hash } from '../core/math';
import type { Vec3 } from '../core/types';
import type { Obstacle } from '../explore/walk';
import { Toys, type Playground } from '../explore/toys';
import { FINISH, type Finish } from '../render/builder';
import { townScene, type Pane } from '../render/town';
import type { Decor, Venue } from './index';
import { FLOOR, StageKit } from './kit';

/** Half the square, and how far the town you can walk on goes. */
const S = 15, EDGE = 24.5;
const BLUE: Vec3 = [0.03, 0.14, 0.42], OCHRE: Vec3 = [0.62, 0.3, 0.05], GREEN: Vec3 = [0.05, 0.2, 0.12], ROSE: Vec3 = [0.5, 0.13, 0.1], CLAY: Vec3 = [0.4, 0.17, 0.09];
interface House { x0: number; x1: number; z0: number; z1: number; h: number; trim: Vec3; wall?: Vec3; /** Which side looks at the square. */ face?: 'e' | 'w' | 'n' | 's'; id?: string; bare?: boolean }
export const HOUSES: House[] = [
  // West: Slipknot, the café, and a tall one.
  { x0: -EDGE, x1: -15.4, z0: -14.2, z1: -5.6, h: 6.6, trim: BLUE, face: 'e' }, { x0: -EDGE, x1: -14.8, z0: -5.6, z1: 5, h: 4.2, trim: ROSE, face: 'e', id: 'cafe' }, { x0: -EDGE, x1: -15.2, z0: 5, z1: 14.4, h: 5.8, trim: GREEN, face: 'e', id: 'loops' },
  // East: the club is the one black house.
  { x0: 15.3, x1: EDGE, z0: -14.2, z1: -5.2, h: 7.6, trim: OCHRE, face: 'w' }, { x0: 14.9, x1: EDGE, z0: -5.2, z1: 5, h: 5.2, trim: [0.3, 0.02, 0.015], wall: [0.035, 0.034, 0.038], face: 'w', id: 'club' }, { x0: 15.4, x1: EDGE, z0: 5, z1: 14.4, h: 3.8, trim: BLUE, face: 'w' },
  // North: the bell tower stands over the way to the festival.
  { x0: -15.4, x1: -2.7, z0: -23.5, z1: -15, h: 8.4, trim: OCHRE, face: 's' }, { x0: 2.7, x1: 15.3, z0: -23.5, z1: -15.4, h: 6.2, trim: GREEN, face: 's' },
  // South: the way back to the old street runs between these.
  { x0: -15.2, x1: -2.6, z0: 15.2, z1: 23.5, h: 5, trim: BLUE, face: 'n' }, { x0: 2.6, x1: 15.4, z0: 14.8, z1: 23.5, h: 4.4, trim: ROSE, face: 'n' },
  // Corners.
  { x0: -EDGE, x1: -15.4, z0: -23.5, z1: -14.2, h: 9, trim: ROSE }, { x0: 15.3, x1: EDGE, z0: -23.5, z1: -14.2, h: 5, trim: BLUE }, { x0: -EDGE, x1: -15.2, z0: 14.4, z1: 23.5, h: 3.8, trim: OCHRE }, { x0: 15.4, x1: EDGE, z0: 14.4, z1: 23.5, h: 7, trim: GREEN },
];
const TOWER = { x: 0, z: -18.2, half: 2.7, h: 14 };
/** Small rooms and chimneys up on the roofs: x, z, half sizes, base, height. */
const TOPS: [number, number, number, number, number, number][] = [
  [-22, -10, 1.6, 1.8, 6.6, 2], [-21.8, 1.5, 1.7, 1.7, 4.2, 2.2], [-22.4, 11.6, 1.3, 1.6, 5.8, 1.9], [21.8, -9, 1.7, 1.7, 7.6, 2], [21.6, 1, 1.8, 2, 5.2, 2.1],
  [22, 9.5, 1.6, 1.7, 3.8, 2.2], [-12, -21, 1.6, 1.6, 8.4, 2], [12, -21, 1.7, 1.5, 6.2, 2.2], [-9, 21, 1.8, 1.6, 5, 2], [9.5, 21, 1.7, 1.6, 4.4, 2.1], [21.6, 20.4, 1.8, 1.8, 7, 2],
];
const JETS = [{ x: 0, z: 0, r: 1.15, kick: 16.4 }, ...[[-4, -4], [4, -4], [-4, 4], [4, 4]].map(([x, z]) => ({ x, z, r: 0.95, kick: 14.6 }))];
/** Awnings over the doors, low enough to jump on, and washing stretched out on the roofs. */
const CLOTHS = [
  { x: -13.6, z: 1.6, hx: 1.2, hz: 2.6, y: 2.36, kick: 12 }, { x: 14.1, z: 6.7, hx: 1.2, hz: 1.4, y: 2.36, kick: 11.5 }, { x: 9, z: -14.2, hx: 2.6, hz: 1.2, y: 2.36, kick: 13 }, { x: -9, z: 14, hx: 2.4, hz: 1.2, y: 2.36, kick: 12 },
  { x: -5.6, z: -18.6, hx: 1.6, hz: 1.6, y: 9.1, kick: 11.8 }, { x: 18.4, z: 18, hx: 1.6, hz: 1.6, y: 7.7, kick: 11.5 },
  // The way up to the bell without running: café roof, tall house, north roof.
  { x: -17.4, z: -3.7, hx: 1.5, hz: 1.4, y: 4.9, kick: 11 }, { x: -18, z: -12.2, hx: 1.6, hz: 1.4, y: 7.3, kick: 10.5 },
];
const PLAY: Playground = {
  jets: JETS, cloths: CLOTHS, bell: { x: 0, y: TOWER.h + 1.7, z: TOWER.z },
  lanterns: [
    { x: 0, y: 7.6, z: 0 }, { x: -18.2, y: 6.4, z: -1 }, { x: -18.6, y: 8, z: 9.5 }, { x: -18.4, y: 8.8, z: -9 }, { x: -19.5, y: 11.2, z: -18.8 }, { x: -9.4, y: 10.6, z: -18.4 },
    { x: 7.6, y: 8.4, z: -18.6 }, { x: 18.6, y: 9.8, z: -9.6 }, { x: 18.2, y: 7.4, z: 1.4 }, { x: 18.6, y: 6, z: 10 }, { x: 9, y: 6.6, z: 18 }, { x: -9.6, y: 7.2, z: 17.6 },
  ],
};
export const toys = new Toys(PLAY);

const box = (x0: number, x1: number, z0: number, z1: number, bottom: number, top: number): Obstacle => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, sin: 0, cos: 1, bottom, top });
/** Outside steps up to the lowest roof, for whoever does not feel like flying. */
const STAIRS = Array.from({ length: 8 }, (_, i) => box(13.9, 15.4, 13.6 - (i + 1) * 0.62, 13.6 - i * 0.62, 0, 0.48 * (i + 1)));
const SOLID: Obstacle[] = [
  ...HOUSES.map((h) => box(h.x0, h.x1, h.z0, h.z1, 0, h.h)), box(-TOWER.half, TOWER.half, TOWER.z - 2.7, TOWER.z + 2.7, 0, TOWER.h),
  // Low walls close the alleys beside the tower and behind the gate.
  box(-2.7, 2.7, -23.5, TOWER.z - 2.7, 0, 5), box(-2.6, 2.6, 19, 23.5, 0, 3.6),
  ...TOPS.map(([x, z, a, b, y, h]) => box(x - a, x + a, z - b, z + b, y, y + h)), ...CLOTHS.map((c) => box(c.x - c.hx, c.x + c.hx, c.z - c.hz, c.z + c.hz, c.y - 0.08, c.y)), ...STAIRS,
];

const lime = (c: Vec3 = [0.8, 0.775, 0.72]): Finish => ({ c, rough: 11.86, metal: 0 }), paint = (c: Vec3): Finish => ({ c, rough: 0.72, metal: 0 }), tile: Finish = { c: CLAY, rough: 13.8, metal: 0 };
/** Windows, for the light that comes on in them at night. */
const PANES: Pane[] = [];

function decor({ b, sign, lamp }: Decor) {
  PANES.length = 0;
  const flat = (x0: number, z0: number, x1: number, z1: number, y: number, f: Finish) => b.add(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), f, [(x0 + x1) / 2, y, (z0 + z1) / 2]);
  const solid = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, f: Finish, bevel = 0) => { const at: Vec3 = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]; if (bevel) b.box(x1 - x0, y1 - y0, z1 - z0, f, at, undefined, bevel); else b.add(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), f, at); };
  // The square: pale paving with black waves running round the water.
  flat(-300, -300, 300, 300, -0.012, { c: [0.3, 0.23, 0.15], rough: 7.9, metal: 0 });
  { const f: Finish = { c: [0.46, 0.42, 0.36], rough: 13.86, metal: 0 }; flat(-S - 2, -S - 2, S + 2, -6, 0.002, f); flat(-S - 2, 6, S + 2, S + 9, 0.002, f); flat(-S - 2, -6, -6, 6, 0.002, f); flat(6, -6, S + 2, 6, 0.002, f); }
  for (const R of [8.4, 10.2, 12]) {
    const N = 288, pos: number[] = [], idx: number[] = [], nor: number[] = [];
    // Rounded squares, so the bands follow the houses.
    const at = (a: number, r: number): [number, number] => { const c = Math.cos(a), s = Math.sin(a), k = (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** (-1 / 5); return [c * k * r, s * k * r]; };
    for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2, w = 0.4 * Math.sin(a * 24); for (const e of [-0.34, 0.34]) { const [x, z] = at(a, R + w + e); pos.push(x, 0.014, z); nor.push(0, 1, 0); } if (i < N) { const o = i * 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    b.add(g, { c: [0.05, 0.052, 0.058], rough: 13.7, metal: 0 });
  }
  for (const s of [-1, 1]) { solid(-6.35, 6.35, 0, 0.06, s * 6.17 - 0.18, s * 6.17 + 0.18, { c: [0.6, 0.57, 0.5], rough: 0.6, metal: 0 }, 0.02); solid(s * 6.17 - 0.18, s * 6.17 + 0.18, 0, 0.06, -5.99, 5.99, { c: [0.6, 0.57, 0.5], rough: 0.6, metal: 0 }, 0.02); }
  for (const j of JETS) b.add(new THREE.CylinderGeometry(0.34, 0.4, 0.05, 20), FINISH.steel, [j.x, 0.02, j.z]);

  /** Something on a house front: `u` along the wall, `out` away from it. */
  const front = (h: House) => {
    const f = h.face ?? 's', s = f === 'e' || f === 's' ? 1 : -1, across = f === 'e' || f === 'w', w = f === 'e' ? h.x1 : f === 'w' ? h.x0 : f === 's' ? h.z1 : h.z0, mid = across ? (h.z0 + h.z1) / 2 : (h.x0 + h.x1) / 2;
    const at = (u: number, y: number, out: number): Vec3 => (across ? [w + s * out, y, mid + u] : [mid + u, y, w + s * out]), size = (along: number, y: number, deep: number): Vec3 => (across ? [deep, y, along] : [along, y, deep]);
    return { at, size, half: (across ? h.z1 - h.z0 : h.x1 - h.x0) / 2, ry: f === 'e' ? 90 : f === 'w' ? -90 : f === 's' ? 0 : 180 };
  };
  const put = (p: Vec3, s: Vec3, f: Finish, bevel = 0.015) => b.box(s[0], s[1], s[2], f, p, undefined, bevel);
  const pane = (p: Vec3, s: Vec3, warm: number) => { put(p, s, { c: [0.03, 0.05, 0.07], rough: 0.12, metal: 0 }, 0); PANES.push({ p, s: [s[0] * 1.02, s[1] * 0.98, s[2] * 1.02], warm }); };
  const windowAt = (F: ReturnType<typeof front>, u: number, y: number, trim: Vec3, seed: number) => {
    put(F.at(u, y, 0.02), F.size(1.36, 1.86, 0.1), paint(trim)); pane(F.at(u, y, 0.05), F.size(1.02, 1.5, 0.08), hash(seed, 3) > 0.42 ? 0.5 + 0.5 * hash(seed, 4) : 0);
    put(F.at(u, y, 0.1), F.size(0.05, 1.5, 0.04), lime()); put(F.at(u, y + 0.2, 0.1), F.size(1.02, 0.05, 0.04), lime()); put(F.at(u, y - 0.98, 0.12), F.size(1.5, 0.1, 0.26), lime([0.66, 0.62, 0.55]));
    if (hash(seed, 5) > 0.45) for (const d of [-1, 1]) put(F.at(u + d * 1.03, y, 0.06), F.size(0.62, 1.6, 0.06), paint(trim));
    else if (hash(seed, 6) > 0.3) { put(F.at(u, y - 0.78, 0.26), F.size(1.1, 0.22, 0.24), tile); for (let i = 0; i < 26; i++) { const c: Vec3 = hash(i, seed) > 0.5 ? [0.7, 0.04, 0.08] : [0.06, 0.2, 0.05]; b.add(new THREE.IcosahedronGeometry(0.07 + 0.05 * hash(i, 8), 0), paint(c), F.at(u + (hash(i, seed + 1) - 0.5) * 1.1, y - 0.62 + hash(i, seed + 2) * 0.2, 0.26 + (hash(i, seed + 3) - 0.5) * 0.22)); } }
  };
  HOUSES.forEach((h, n) => {
    // Every wall a slightly different white.
    const k = 0.93 + 0.09 * hash(n, 1), w = h.wall ?? ([0.8 * k, 0.775 * k, (0.72 - 0.05 * hash(n, 2)) * k] as Vec3), P = 0.36;
    solid(h.x0, h.x1, 0, h.h, h.z0, h.z1, lime(w));
    flat(h.x0 + 0.2, h.z0 + 0.2, h.x1 - 0.2, h.z1 - 0.2, h.h + 0.012, tile);
    // A low rim round the roof with a stripe of the house's colour under it.
    for (const [a, c, d, e] of [[h.x0, h.x1, h.z0, h.z0 + 0.22], [h.x0, h.x1, h.z1 - 0.22, h.z1], [h.x0, h.x0 + 0.22, h.z0, h.z1], [h.x1 - 0.22, h.x1, h.z0, h.z1]]) { solid(a - 0.04, c + 0.04, h.h - 0.06, h.h + P, d - 0.04, e + 0.04, lime(w), 0.03); solid(a - 0.02, c + 0.02, h.h - 0.34, h.h - 0.06, d - 0.02, e + 0.02, paint(h.trim)); }
    if (!h.face) return;
    const F = front(h), door = { cafe: 1, club: 1, loops: 1 }[h.id ?? ''];
    if (!h.wall) put(F.at(0, 0.45, 0.012), F.size(F.half * 2 - 0.02, 0.9, 0.03), paint(h.trim), 0);
    if (h.id === 'club') return;
    for (let y = door || h.h < 4.3 ? 4.9 : 2; y < h.h - 1.2; y += 2.9) for (let u = -F.half + 2; u <= F.half - 1.9; u += 2.9) windowAt(F, u, y, h.trim, n * 40 + Math.round(u * 3 + y * 7));
  });
  for (const [x, z, a, c, y, h] of TOPS) { solid(x - a, x + a, y, y + h, z - c, z + c, lime()); solid(x - a - 0.08, x + a + 0.08, y + h - 0.1, y + h + 0.03, z - c - 0.08, z + c + 0.08, tile); const s = Math.sign(-x), d: Vec3 = [x + s * a, y + 0.85, z]; put(d, [0.08, 1.7, 0.85], paint(BLUE)); }
  // Chimneys of the south, pierced like lace.
  [[-23.4, -6.8], [-17.4, 12], [17.4, -12], [17, 12], [-13.4, -16.6], [13.6, -17], [-13.4, 17], [13.4, 17.4]].forEach(([x, z], i) => { const h = HOUSES.find((q) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1)!; solid(x - 0.3, x + 0.3, h.h, h.h + 1.1, z - 0.3, z + 0.3, lime(), 0.03); for (let k = 0; k < 4; k++) solid(x - 0.22 + (k % 2) * 0.28, x - 0.06 + (k % 2) * 0.28, h.h + 1.1, h.h + 1.45, z - 0.22 + (k >> 1) * 0.28, z - 0.06 + (k >> 1) * 0.28, lime()); b.add(new THREE.ConeGeometry(0.44, 0.42, i % 2 ? 4 : 12), lime(), [x, h.h + 1.65, z], [0, Math.PI / 4, 0]); });

  // The tower: an arch at the bottom, an open belfry on top.
  { const { x, z, half: q, h } = TOWER, w = lime([0.83, 0.8, 0.74]), zf = z + q;
    solid(x - q, x + q, 0, h, z - q, zf, w); flat(x - q + 0.1, z - q + 0.1, x + q - 0.1, zf - 0.1, h + 0.012, tile);
    for (const y of [5.4, 9.6, h - 0.2]) solid(x - q - 0.12, x + q + 0.12, y, y + 0.3, z - q - 0.12, zf + 0.12, paint(OCHRE), 0.03);
    for (const s of [-1, 1]) for (const t of [-1, 1]) solid(x + s * (q - 0.32) - 0.28, x + s * (q - 0.32) + 0.28, h, h + 3.6, z + t * (q - 0.32) - 0.28, z + t * (q - 0.32) + 0.28, w, 0.03);
    solid(x - q, x + q, h + 3.6, h + 4, z - q, zf, w, 0.04); b.add(new THREE.SphereGeometry(q * 0.86, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), paint([0.05, 0.2, 0.46]), [x, h + 4, z]).tube([x, h + 6, z], [x, h + 7.6, z], 0.05, FINISH.darkAlu);
    b.tube([x - q + 0.4, h + 3.3, z], [x + q - 0.4, h + 3.3, z], 0.09, { c: [0.16, 0.09, 0.05], rough: 0.8, metal: 0 }, 8);
    // Clock face and two slits.
    b.add(new THREE.CylinderGeometry(1.15, 1.15, 0.12, 40).rotateX(Math.PI / 2), paint([0.78, 0.74, 0.64]), [x, 11.8, zf + 0.04]).add(new THREE.TorusGeometry(1.15, 0.08, 8, 40), paint(BLUE), [x, 11.8, zf + 0.08]);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; b.box(0.07, i % 3 ? 0.14 : 0.26, 0.04, paint([0.03, 0.03, 0.04]), [x + Math.sin(a) * 0.93, 11.8 + Math.cos(a) * 0.93, zf + 0.11], [0, 0, -a], 0); }
    b.box(0.08, 0.86, 0.04, paint([0.03, 0.03, 0.04]), [x + 0.16, 12.16, zf + 0.13], [0, 0, -0.4], 0).box(0.09, 0.6, 0.04, paint([0.03, 0.03, 0.04]), [x - 0.24, 11.95, zf + 0.13], [0, 0, 1.0], 0);
    pane([x, 7.6, zf + 0.02], [0.8, 1.9, 0.08], 0.8);
    // Arch to the festival.
    const dark = paint([0.05, 0.02, 0.05]); solid(x - 1.7, x + 1.7, 0, 2.6, zf, zf + 0.05, dark); for (let i = 0; i < 7; i++) PANES.push({ p: [x - 1.32 + i * 0.44, 1.5 + 0.9 * Math.cos((i - 3) * 0.42), zf + 0.08], s: [0.05, 3 + 1.8 * Math.cos((i - 3) * 0.42) - 0.4, 0.03], warm: 1.6 }); b.add(new THREE.CircleGeometry(1.7, 32, 0, Math.PI), dark, [x, 2.6, zf + 0.05]).add(new THREE.TorusGeometry(1.8, 0.16, 8, 32, Math.PI), paint(OCHRE), [x, 2.6, zf + 0.06]); for (const s of [-1, 1]) solid(x + s * 1.8 - 0.16, x + s * 1.8 + 0.16, 0, 2.6, zf - 0.1, zf + 0.22, paint(OCHRE), 0.03);
    sign('FESTIVAL', [x, 4.85, zf + 0.12], 0, 3.6, 0.8, '#ff7ad0', 2.6); lamp([x, 2.6, zf + 1.4], [16, 5, 12], 0.9);
    solid(-2.7, 2.7, 0, 5, -23.5, z - q, w); solid(-2.6, 2.6, 0, 3.6, 19, 23.5, lime());
  }
  /** Door: painted leaf set in a frame, with a step. */
  const door = (h: House, u: number, w: number, c: Vec3, frame: Vec3) => { const F = front(h); put(F.at(u, 1.3, 0.05), F.size(w + 0.4, 2.7, 0.16), paint(frame)); put(F.at(u, 1.22, 0.1), F.size(w, 2.42, 0.12), paint(c)); for (let i = 0; i < 3; i++) for (const d of [-1, 1]) put(F.at(u + d * w * 0.25, 0.5 + i * 0.72, 0.17), F.size(w * 0.36, 0.56, 0.03), paint(c)); };
  const by = (id: string) => HOUSES.find((h) => h.id === id)!;
  // Café: big windows, tables under the awning.
  { const h = by('cafe'), F = front(h); door(h, -2.7, 1.3, [0.3, 0.05, 0.03], [0.6, 0.55, 0.45]); for (const u of [0.1, 3]) { put(F.at(u, 1.45, 0.03), F.size(2.3, 1.9, 0.12), paint([0.18, 0.08, 0.04])); pane(F.at(u, 1.45, 0.08), F.size(2.02, 1.62, 0.08), 1.3); for (const d of [-0.34, 0.34]) put(F.at(u + d, 1.45, 0.13), F.size(0.05, 1.62, 0.04), paint([0.18, 0.08, 0.04])); }
    sign('CAFÉ LUA', F.at(-0.2, 3.35, 0.12), F.ry, 3.6, 0.7, '#ffc27a', 2.8); lamp(F.at(0.6, 2, 1.8), [10, 5.6, 2.2], 0.8);
    for (const z of [0.4, 2.9]) { b.tube([-12.9, 0, z], [-12.9, 0.74, z], 0.035, FINISH.darkAlu).add(new THREE.CylinderGeometry(0.38, 0.38, 0.035, 24), paint([0.75, 0.73, 0.68]), [-12.9, 0.76, z]); for (const d of [-0.72, 0.72]) b.box(0.42, 0.045, 0.4, paint(BLUE), [-12.9, 0.46, z + d]).box(0.42, 0.46, 0.04, paint(BLUE), [-12.9, 0.72, z + d * 1.27]).tube([-12.9, 0, z + d], [-12.9, 0.46, z + d], 0.03, FINISH.darkAlu); } }
  { const h = by('loops'), F = front(h); door(h, -1.6, 1.4, [0.02, 0.16, 0.2], [0.55, 0.62, 0.62]); sign('SLIPKNOT', F.at(-1.6, 3.2, 0.12), F.ry, 3.4, 0.62, '#a8f0ff', 2.4); lamp(F.at(-1.6, 2.4, 1.4), [3.4, 11, 13], 0.8); }
  { const h = by('club'), F = front(h); put(F.at(0, 1.25, 0.05), F.size(1.7, 2.5, 0.1), paint([0.012, 0.012, 0.014])); put(F.at(0, 1.25, 0.02), F.size(2.1, 2.72, 0.08), FINISH.darkAlu); sign('CLUB', F.at(0, 3.3, 0.12), F.ry, 2.5, 0.9, '#ff3b30', 3); lamp(F.at(0, 2.4, 1.4), [14, 1, 0.6], 0.8); }
  // A gate in the south wall, back to the old street.
  { for (const s of [-1, 1]) solid(s * 2.1 - 0.5, s * 2.1 + 0.5, 0, 4.2, 18.4, 19.2, lime(), 0.03); solid(-2.6, 2.6, 3.2, 4.3, 18.4, 19.2, lime(), 0.03); solid(-1.6, 1.6, 0, 3.2, 18.95, 19.05, paint([0.03, 0.03, 0.045])); sign('CIDADE', [0, 3.72, 18.34], 180, 2.5, 0.56, '#ffcf9a', 1.8); lamp([0, 2.6, 17], [9, 5.4, 2.6], 0.8); }
  for (const s of STAIRS) solid(s.x - s.hx, s.x + s.hx, 0, s.top, s.z - s.hz, s.z + s.hz, lime(), 0.02);

  // Frames of the cloths; the cloths themselves move, so they are drawn apart.
  for (const c of CLOTHS.slice(0, 4)) { const out = Math.abs(c.x) > Math.abs(c.z); for (const s of [-1, 1]) { const o = out ? Math.sign(-c.x) : Math.sign(-c.z), p: Vec3 = out ? [c.x + o * c.hx, c.y - 0.05, c.z + s * c.hz] : [c.x + s * c.hx, c.y - 0.05, c.z + o * c.hz]; b.tube([p[0], 0, p[2]], p, 0.035, FINISH.darkAlu, 8).tube(p, out ? [c.x - o * c.hx, c.y - 0.05, p[2]] : [p[0], c.y - 0.05, c.z - o * c.hz], 0.025, FINISH.darkAlu, 8); } }
  for (const c of CLOTHS.slice(4)) for (const s of [-1, 1]) for (const t of [-1, 1]) b.tube([c.x + s * c.hx, c.y - 0.75, c.z + t * c.hz], [c.x + s * c.hx, c.y, c.z + t * c.hz], 0.04, { c: [0.3, 0.19, 0.1], rough: 0.8, metal: 0 }, 8);
  // Posts that hold the lanterns, and the wire over the water.
  PLAY.lanterns.forEach((l, i) => { if (!i) { b.tube([-15.2, 6.2, -9], [0, 8.1, 0], 0.012, FINISH.rubber, 4).tube([0, 8.1, 0], [15.4, 7.4, -8], 0.012, FINISH.rubber, 4); return; } const h = HOUSES.find((q) => l.x > q.x0 && l.x < q.x1 && l.z > q.z0 && l.z < q.z1)!, s = Math.sign(l.x) || 1; b.tube([l.x + s * 0.8, h.h, l.z], [l.x + s * 0.8, l.y + 0.75, l.z], 0.04, FINISH.darkAlu, 8).tube([l.x + s * 0.8, l.y + 0.7, l.z], [l.x, l.y + 0.62, l.z], 0.028, FINISH.darkAlu, 8); });
  // Flowers that climb the corners.
  [[-15.3, 5.6, 1, 0], [-15.3, -13.2, 1, 0], [15.2, -13, -1, 0], [-3.6, -14.9, 0, 1], [12.6, -15.3, 0, 1], [3.4, 14.7, 0, -1], [-14, 15.1, 0, -1]].forEach(([x, z, nx, nz], k) => {
    for (let i = 0; i < 420; i++) { const t = hash(i, k), y = 0.2 + 4.4 * t ** 0.8, wide = 0.25 + 1.5 * t * t, u = (hash(i, k + 20) - 0.5) * 2 * wide, o = 0.04 + 0.34 * hash(i, k + 40) * (0.4 + t), leaf = hash(i, k + 60) > 0.35 + 0.5 * t, r = 0.1 + 0.08 * hash(i, 9);
      b.add(new THREE.CircleGeometry(r, 5), paint(leaf ? [0.05, 0.16, 0.04] : k % 2 ? [0.62, 0.05, 0.3] : [0.7, 0.14, 0.05]), [x + nx * o + (nx ? 0 : u), y, z + nz * o + (nz ? 0 : u)], [(hash(i, 11) - 0.7) * 1.3, Math.atan2(nx, nz) + (hash(i, 12) - 0.5) * 1.7, 0]); }
  });
  // Two orange trees by the water.
  for (const [x, z] of [[-9.4, -9.4], [9.4, 9.6], [9.6, -9.4]]) { b.tube([x, 0, z], [x + 0.1, 2.2, z], 0.12, { c: [0.16, 0.11, 0.07], rough: 0.9, metal: 0 }, 8); solid(x - 0.9, x + 0.9, 0, 0.42, z - 0.9, z + 0.9, lime(), 0.03);
    for (let i = 0; i < 900; i++) { const y = 1 - (2 * (i + 0.5)) / 900, a = i * 2.39996, q = Math.sqrt(1 - y * y), r = 1.35 * (0.72 + 0.36 * hash(i, 3)), fruit = hash(i, 5) > 0.965, N: Vec3 = [Math.sin(a) * q, y, Math.cos(a) * q]; if (fruit) b.add(new THREE.IcosahedronGeometry(0.085, 1), paint([0.8, 0.25, 0.02]), [x + N[0] * 1.45, 3.1 + N[1] * 1.25, z + N[2] * 1.45]); else b.add(new THREE.PlaneGeometry(0.2, 0.34), paint([0.045 + 0.05 * hash(i, 6), 0.13 + 0.08 * hash(i, 7), 0.03]), [x + N[0] * r, 3.1 + N[1] * r * 0.9, z + N[2] * r], [-Math.asin(y) + (hash(i, 8) - 0.5) * 1.2, a + (hash(i, 9) - 0.5) * 1.2, hash(i, 10) * 3]); } }
  // The rest of the town, going down the hill, too far to walk to.
  for (let i = 0; i < 230; i++) { const a = hash(i, 71) * Math.PI * 2, R = 31 + 62 * hash(i, 72) ** 0.8, x = Math.round((Math.cos(a) * R) / 6.4) * 6.4, z = Math.round((Math.sin(a) * R) / 6.4) * 6.4; if (Math.abs(x) < 29.5 && Math.abs(z) < 28.5) continue; const h = 2.6 + 4 * hash(i, 73) - R * 0.012, w = 5.4 + 1.6 * hash(i, 74), d = 5.4 + 1.6 * hash(i, 75), k = 0.86 + 0.14 * hash(i, 76); solid(x - w / 2, x + w / 2, 0, h, z - d / 2, z + d / 2, lime([0.78 * k, 0.75 * k, 0.69 * k])); flat(x - w / 2 + 0.3, z - d / 2 + 0.3, x + w / 2 - 0.3, z + d / 2 - 0.3, h + 0.03, tile); const s = Math.sign(-x) || 1; PANES.push({ p: [x + s * (w / 2 + 0.02), h * 0.55, z + 1.1], s: [0.04, 1.1, 0.8], warm: hash(i, 77) > 0.4 ? 0.8 : 0 }, { p: [x - 1, h * 0.55, z - Math.sign(z) * (d / 2 + 0.02)], s: [0.8, 1.1, 0.04], warm: hash(i, 78) > 0.4 ? 0.8 : 0 }); }
  for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2, R = 225 + 50 * hash(i, 81), h = 7 + 13 * hash(i, 82) ** 2; b.add(new THREE.SphereGeometry(1, 28, 14), { c: [0.13, 0.15, 0.13], rough: 0.95, metal: 0 }, [Math.cos(a) * R, -2, Math.sin(a) * R], [0, 0, 0], [70, h, 40]); }
}

export const town: Venue = {
  id: 'town', en: 'Rooftops', pt: 'Telhados', place: true, toys,
  rig: { cx: 0, cy: 8, cz: -18, floor: 0, halfWidth: 20, rest: 0.75 },
  crowd: [{ x0: -13, x1: 13, z0: -13, z1: 13, gap: 4.6, y: 0, mingle: true }],
  outside: (x, z) => (Math.abs(x) < 7.4 && Math.abs(z) < 7.4) || (Math.abs(x) < 2 && z > 4) || [[-9.4, -9.4], [9.4, 9.6], [9.6, -9.4], [-12.9, 0.4], [-12.9, 2.9]].some(([a, c]) => Math.hypot(a - x, c - z) < 1.7) || (x > 12.5 && z > 7),
  cameras: { crowd: { pos: [1.2, 1.75, 14], look: [-0.4, 4.6, -10], fov: 64 }, wide: { pos: [18, 12.5, 21], look: [-3, 3, -7], fov: 58 }, drone: { pos: [0, 22, 34], look: [0, 3, -4], fov: 55 }, stage: { pos: [0.5, 15.9, -15.3], look: [-0.6, 3, 3], fov: 70 } },
  mirror: { y: 0.03, rect: [-6, -6, 6, 6], wet: 1 }, lake: true,
  ground: 'street', room: null, bounce: 1, haze: 0.012, fog: 0.0022, air: 0.35, bounds: [-30, -30, 30, 30], walk: [-EDGE, -23.5, EDGE, 23.5],
  solid: SOLID, scene: (shared) => townScene(shared, toys, PANES), decor,
  build() {
    const k = new StageKit();
    // Washes at the edge of the water paint the white walls.
    k.mirror((s) => { for (const z of [-5, 0, 5]) k.add('wash', 'walls', [s * 7, 0.12, z], { r: FLOOR, aim: [s * 90, 17] }); });
    for (const x of [-5, 5]) { k.add('wash', 'walls', [x, 0.12, -7], { r: FLOOR, aim: [180, 20] }); k.add('wash', 'walls', [x, 0.12, 7], { r: FLOOR, aim: [0, 17] }); }
    k.mirror((s) => { k.add('wash', 'tower', [s * 3.4, 6.3, -15.2], { r: FLOOR, aim: [s * -115, 62] }); });
    k.mirror((s) => { for (const [x, y, z] of [[2.2, 18.1, -16], [2.2, 18.1, -20.4], [23.6, 5.3, -4], [23.6, 5.3, 4]]) k.add('beam', 'roofs', [s * x, x > 20 && s < 0 ? 4.3 : y, z], { r: FLOOR, aim: [s * 40, 58] }); });
    k.mirror((s) => { k.add('beam', 'corners', [s * 23.4, s < 0 ? 9.1 : 5.1, -22.4], { r: FLOOR, aim: [s * 150, 62] }); k.add('confetti', 'paper', [s * 14, s < 0 ? 5.1 : 6.3, s < 0 ? 16 : -16.4]); k.add('firework', 'rockets', [s * 12, 0.2, -34]); });
    k.add('firework', 'rockets', [0, 0.2, -38]);
    return { id: 'town', items: k.items };
  },
};
