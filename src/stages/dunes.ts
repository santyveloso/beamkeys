/**
 * "Dunes": a hall carved out of pale clay. Broad ribbons of wall flow around the room, part, and meet again;
 * the light hides in the hollows behind them. Built after concept images supplied by the project owner.
 */
import * as THREE from 'three';
import { hash } from '../core/math';
import type { Vec3 } from '../core/types';
import { sculpt, type Field, type Hidden } from '../render/sculpt';
import type { Decor, Venue } from './index';
import { FLOOR, StageKit } from './kit';

const CZ = 11, AX = 23, AY = 16.5, AZ = 25, SHELL = 1.27, LONG = 17, DECK = 2.3;
/** Point of the hall from its angle (0 = behind the stage, + = right), height along the wall in metres, and depth (1 = the lip of the ribbons). */
const place = (th: number, h: number, n: number): Vec3 => { const p = h / LONG, c = Math.cos(p); return [Math.sin(th) * c * AX * n, Math.sin(p) * AY * n, CZ - Math.cos(th) * c * AZ * n]; };
const bump = (th: number, at: number, w: number) => { let d = th - at; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return Math.exp(-((d / w) ** 2)); };
/** The ribbons, from the floor to the skylight: height, half width and how far they lean into the room. */
interface Ribbon { h: (t: number) => number; w: (t: number) => number; n: (t: number) => number }
const { sin } = Math;
const RIBBONS: Ribbon[] = [
  // Sweeps in from the left, dives under the desk and climbs away to the right.
  { h: (t) => 5.6 + 0.8 * sin(t + 0.6) - 4.1 * bump(t, 0.0, 0.3) + 2.2 * bump(t, 1.05, 0.45), w: (t) => 0.95 + 0.3 * sin(2 * t + 1) + 0.9 * bump(t, -0.62, 0.3), n: (t) => 0.92 + 0.03 * sin(2 * t) },
  // Rises over the desk like a wave, comes down to touch the first one, and leaves again.
  { h: (t) => 8.6 + 1.5 * sin(2 * t + 2.9) - 0.6 * sin(3 * t) + 1.1 * bump(t, -0.12, 0.25) - 1.9 * bump(t, 0.52, 0.24), w: (t) => 0.75 + 0.25 * sin(3 * t + 2) + 0.5 * bump(t, 0.5, 0.3), n: (t) => 0.97 + 0.05 * sin(2 * t + 1.1) },
  { h: (t) => 12.4 + 1.7 * sin(2 * t - 0.5) + 0.9 * sin(3 * t + 1.6) - 1.7 * bump(t, 0.12, 0.3), w: (t) => 0.95 + 0.35 * sin(2 * t + 0.4), n: (t) => 0.93 + 0.05 * sin(3 * t) },
  { h: (t) => 16.3 + 1.4 * sin(2 * t + 2.1) + 0.6 * sin(t) + 0.9 * bump(t, -0.4, 0.4), w: (t) => 1.15 + 0.4 * sin(t + 2), n: (t) => 0.9 + 0.05 * sin(2 * t + 2) },
  { h: (t) => 20.6 + 0.9 * sin(2 * t + 0.6), w: (t) => 1.25 + 0.3 * sin(3 * t), n: () => 0.93 },
];
const blend = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const field: Field = (x, y, z) => {
  const ux = x / AX, uy = y / AY, uz = (z - CZ) / AZ, flat = Math.hypot(ux, uz), n = Math.hypot(flat, uy), th = Math.atan2(ux, -uz), h = Math.atan2(uy, flat) * LONG;
  let d = (SHELL - n) * 20;
  if (n > 0.72) for (const r of RIBBONS) {
    const s = Math.min(1, n), a = (Math.abs(h - r.h(th)) - r.w(th)) * s + 0.8, b = (r.n(th) - n) * 21 + 0.8;
    d = blend(d, Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - 0.8, 2.4);
  }
  // The floor swells up into a stage under the desk.
  const mx = x / 10.5, mz = (z + 8.2) / 6.4, cut = x > 2.9 ? Math.max(0, DECK * (1 - (x - 3.4) / 3.96) - 0.12) + Math.max(0, Math.abs(z + 6.6) - 1.05) * 4 : 9, mound = y - Math.min(cut, (DECK + 0.02) * Math.max(0, 1 - (mx * mx + mz * mz) ** 1.5));
  // Two tunnels lead out through the wall.
  for (const s of [-1, 1]) { const ox = x - s * 13.4, oz = z - 30.8, along = ox * s * 0.559 + oz * 0.829, side = ox * 0.829 - oz * s * 0.559; if (along > -1 && Math.abs(side) < 4) d = Math.max(d, Math.min(1.75 - Math.hypot(side, Math.max(0, y - 1.3)), 12 - along)); }
  return blend(d, Math.max(mound, -0.6), 0.9);
};
/** Cool light on the right, warm everywhere else. */
const cool = (t: number) => bump(t, 1.25, 0.55) > 0.45 || bump(t, -2.2, 0.4) > 0.5;
const HIDDEN: Hidden[] = [];
for (let i = 0; i < 30; i++) {
  const t = ((i + 0.5) / 30) * 2 * Math.PI - Math.PI;
  for (let j = 0; j < 4; j++) {
    const lo = RIBBONS[j].h(t), up = RIBBONS[j + 1].h(t);
    if (up - lo < 2.6 || hash(i * 5 + j, 3) < 0.2) continue;
    const [x, y, z] = place(t, lo + (up - lo) * 0.34, 1.13);
    HIDDEN.push({ x, y, z, channel: cool(t) ? 1 : 0, power: 24 + 34 * hash(i * 5 + j, 4), reach: 12 });
  }
  if (Math.abs(t) > 0.75) { const [x, , z] = place(t, 0.6, 1.14); HIDDEN.push({ x, y: 0.9, z, channel: cool(t) ? 1 : 0, power: 26, reach: 10 }); }
}
HIDDEN.push({ x: 0, y: 3.4, z: -13.2, channel: 0, power: 70, reach: 14 }, { x: -4.6, y: 2.6, z: -12, channel: 0, power: 34, reach: 9 }, { x: 4.6, y: 2.6, z: -12, channel: 0, power: 34, reach: 9 }, { x: 0, y: 17.6, z: CZ - 1, channel: 2, power: 190, reach: 24 },
  // Soft daylight that shows the clay itself.
  { x: -3, y: 10.5, z: 12, channel: 2, power: 170, reach: 48 }, { x: 5, y: 5, z: 4, channel: 2, power: 26, reach: 30 });

/** Nobody stands here. The wind has drawn something in the sand. */
export const BARE = { x: 0, z: 29.5, r: 4.6 };

let hall: THREE.BufferGeometry | null = null;
const CLAY: Vec3 = [0.58, 0.47, 0.41];
function decor({ b, lamp }: Decor) {
  // The desk stands on a boulder, split into facets.
  const g = new THREE.IcosahedronGeometry(1, 3), p = g.getAttribute('position'), v = new THREE.Vector3();
  const cuts = Array.from({ length: 26 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 26, a = i * 2.39996, q = Math.sqrt(1 - y * y); return { d: new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q), r: 0.74 + 0.2 * hash(i, 8) }; });
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); let r = 1; for (const c of cuts) { const k = v.dot(c.d); if (k > 0.05) r = Math.min(r, c.r / k); } v.multiplyScalar(r); p.setXYZ(i, v.x * 4.4, Math.min(1.02, v.y * 1.6), v.z * 1.8); }
  g.computeVertexNormals();
  b.add(g, { c: [0.09, 0.085, 0.09], rough: 9.62, metal: 0.05 }, [0, DECK - 0.1, -5.7]);
  lamp([0, 4.6, -10.6], [16, 6.6, 2.8], 1.6); lamp([0, 6.8, 3], [5, 3, 2.2], 3); lamp([13, 5, 4], [2, 2, 8], 3); lamp([-13, 3, 10], [8, 3, 1.2], 3);
  // Two ways out, lit from inside the wall.
  for (const [x, z, c] of [[-16.2, 35, [16, 6, 2]], [16.2, 35, [4, 4.6, 18]]] as [number, number, Vec3][]) lamp([x, 1.8, z], c, 0.6);
}
const ring = Array.from({ length: 46 }, (_, i) => { const t = (i / 46) * 2 * Math.PI, [x, , z] = place(t, 0, 1.235); const tx = Math.cos(t) * AX, tz = Math.sin(t) * AZ, a = Math.atan2(-tz, tx); return { x, z, hx: 2.1, hz: 0.3, sin: Math.sin(a), cos: Math.cos(a), bottom: 0, top: 6 }; }).filter((o) => Math.abs(Math.abs(o.x) - 16.2) > 3.2 || o.z < 28);

export const dunes: Venue = {
  id: 'dunes', en: 'Dunes', pt: 'Dunas',
  rig: { cx: 0, cy: 8, cz: 0, floor: DECK, halfWidth: 18, rest: 0.1, top: 14 },
  crowd: [{ x0: -23, x1: 23, z0: -4, z1: 34, gap: 0.8, y: 0 }],
  cameras: {
    crowd: { pos: [0.6, 3, 13.5], look: [0.2, 6.9, -8], fov: 74 }, wide: { pos: [-11, 5.2, 24], look: [2, 6.2, -7], fov: 70 },
    drone: { pos: [0, 7.6, 20], look: [0, 5.2, -5], fov: 70 }, stage: { pos: [0.4, 5.2, -10.6], look: [0, 5.4, 12], fov: 86 },
  },
  mirror: { y: 0, rect: [-30, -22, 30, 44], wet: 0.3 },
  ground: 'floor', room: { half: 22, height: 15, back: -14, front: 35, style: 'vault' }, bounce: 1.15, floorRough: 6.45, haze: 0.022, fog: 0.004, bounds: [-30, -22, 30, 44], walk: [-27.5, -14, 27.5, 41],
  solid: [...ring, ...[-1, 1].flatMap((s) => [-1, 1].map((e) => ({ x: s * (16.4 + e * 1.9 * 0.829), z: 35.4 - e * 1.9 * 0.559, hx: 0.25, hz: 3.4, sin: s * 0.559, cos: 0.829, bottom: 0, top: 6 })))], decor, glow: [[1, 0.27, 0.11], [0.2, 0.14, 1]],
  sculpture: () => (hall ??= sculpt(field, [-31, -0.45, -22], [31, 22, 45], 0.32, { c: CLAY, rough: 6.82 }, HIDDEN)),
  outside: (x, z) => Math.hypot(x - BARE.x, z - BARE.z) < BARE.r || Math.hypot(x / AX, (z - CZ) / AZ) > 1.17 || Math.hypot(x / 10.2, (z + 8) / 6.4) < 1,
  build() {
    const k = new StageKit(), aim = (p: Vec3, q: Vec3): [number, number] => { const d = new THREE.Vector3(...q).sub(new THREE.Vector3(...p)).normalize(); return [(Math.atan2(d.x, d.z) * 180) / Math.PI, (Math.asin(d.y) * 180) / Math.PI]; };
    k.add('deck', 'deck', [0, DECK / 2, -7.4], { s: [6.6, DECK - 0.06, 3.6] });
    k.add('booth', 'booth', [0, DECK, -6.6], { s: [0.8, 1, 1] });
    // Nothing hangs in here: every lamp hides on top of a ribbon and only its light is seen.
    const lip = (t: number, j: number, n = 1.02): Vec3 => place(t, RIBBONS[j].h(t) + RIBBONS[j].w(t) + 0.45, n * RIBBONS[j].n(t));
    for (let i = 0; i < 18; i++) { const t = ((i + 0.5) / 18 - 0.5) * 2.7, p = lip(t, 1); k.add('beam', 'low', p, { r: FLOOR, aim: aim(p, [t * -3, 13.5, 12]) }).content = 'mirror'; }
    for (let i = 0; i < 16; i++) { const t = ((i + 0.5) / 16 - 0.5) * 2.9, p = lip(t, 2); k.add('beam', 'high', p, { r: FLOOR, aim: aim(p, [t * 6, 3, 20]) }).content = 'mirror'; }
    for (let i = 0; i < 14; i++) { const t = ((i + 0.5) / 14) * 2 * Math.PI - Math.PI, p = place(t, 22.6, 0.93); k.add('spot', 'skylight', p, { aim: aim(p, [p[0] * -0.5, 0, CZ + (p[2] - CZ) * -0.5]) }).content = 'mirror'; }
    for (let i = 0; i < 16; i++) {
      const t = ((i + 0.5) / 16) * 2 * Math.PI - Math.PI, j = i % 3, lo = RIBBONS[j].h(t) + RIBBONS[j].w(t), p = place(t, lo + 0.5, 1.03), q = place(t, lo + 2.6, 1.25);
      k.add('wash', 'hollows', p, { r: FLOOR, aim: aim(p, q) }).content = 'mirror';
    }
    k.mirror((s) => {
      for (let i = 0; i < 3; i++) { const t = s * (0.5 + i * 0.42), p = lip(t, 0, 1.09); k.add('strobe', 'strobes', p, { r: [-15, (-t * 180) / Math.PI, 0] }); }
      k.add('blinder', 'blinders', [s * 6.4, 1.9, -3.6], { aim: [s * 8, 8] });
      for (const x of [4.4, 5.6]) k.add('laser', 'lasers', [s * x, DECK + 0.1, -6.4 - x * 0.2], { aim: [s * 6, 11] });
      k.add('flame', 'flames', [s * 6.6, 1.6, -5], { s: [0.8, 1, 1] }); k.add('flame', 'flames', [s * 9.6, 0.2, -4.6], { s: [0.8, 1, 1] });
      k.add('co2', 'co2', [s * 5.2, 1.6, -4.4], { r: [22, 0, s * 12] }); k.add('spark', 'sparks', [s * 5, 1.7, -5.4], { s: [0.8, 1, 1] }); k.add('spark', 'sparks', [s * 8.4, 0.9, -5], { s: [0.8, 1, 1] });
      k.add('confetti', 'confetti', [s * 11, 0, -4], { r: [30, 0, s * -6] });
      k.add('firework', 'fireworks', [s * 7, 0, -9], { s: [0.6, 1, 1] });
      k.add('speaker', 'subs', [s * 13, 0, -3.8], { s: [1, 3, 1], content: 'sub', r: [0, s * -20, 0] });
    });
    return { id: 'dunes', items: k.items };
  },
};
