/**
 * "Paperbark": a dance floor in the bush under one huge upside-down flower. Hundreds of cloth strips hang in rings
 * from timber posts, the winches lift ring after ring, and stretched sails give shade around it.
 * Own design; the mood comes from photos of a forest festival supplied by the project owner.
 */
import * as THREE from 'three';
import type { V3 } from '../core/cloth';
import { hash } from '../core/math';
import type { Vec3 } from '../core/types';
import { FINISH } from '../render/builder';
import type { Drape, FabricPlan } from '../render/fabric';
import { DOORS } from './doors';
import { fence } from './grounds';
import type { Decor, Venue } from './index';
import { FLOOR, StageKit } from './kit';

const CZ = 11, DECK = 1.3, NET = 13.2, TAU = Math.PI * 2;
/** Rings of the flower: radius, height, how far the winches move it. The outer ring is tied to the posts. */
const RINGS = [{ r: 2.4, y: 11.6, k: 0.3 }, { r: 6.6, y: 7.9, k: 0.75 }, { r: 11.6, y: 9.7, k: 0.35 }, { r: 17, y: 7.5, k: 0.6 }, { r: 23, y: 10.4, k: 0 }];
const PER = [26, 44, 60, 72], SAG = [0.5, 0.9, 1, 1.1];
const on = (r: number, a: number, y: number): V3 => [Math.sin(a) * r, y, CZ + Math.cos(a) * r];

const drapes: Drape[] = [];
const LEN = 9;
for (let k = 0; k < 4; k++) for (let i = 0; i < PER[k]; i++) {
  const A = RINGS[k], B = RINGS[k + 1], a = ((i + 0.5 * (k % 2)) / PER[k]) * TAU, w = ((A.r + B.r) / 2 / PER[k]) * TAU * (0.82 + 0.3 * hash(i, k)), sag = SAG[k] * (0.6 + 0.8 * hash(i, k + 9)), h = hash(i, k + 20);
  // Paper white, with lilac, shell pink and a little mint running around the flower.
  const s = 0.5 + 0.5 * Math.sin(a * 2 + k * 1.3), dye: V3 = h > 0.86 ? [0.6, 0.86, 0.78] : [0.9 - 0.12 * s, 0.76 + 0.04 * s, 0.8 + 0.12 * s];
  drapes.push({
    cols: 3, rows: LEN, dye, row: 0, opacity: 0.8, weight: 1.1, fine: [5, 2], gather: [0.05, 0.24],
    at: (c, r) => {
      const u = r / (LEN - 1), R = A.r + (B.r - A.r) * u, p = on(R, a, A.y + (B.y - A.y) * u - sag * 4 * u * (1 - u)), side = (c / 2 - 0.5) * w * (0.5 + 0.5 * Math.sin(Math.PI * u));
      return [p[0] + Math.cos(a) * side, p[1], p[2] - Math.sin(a) * side];
    },
    pinned: (_c, r) => r === 0 || r === LEN - 1, swell: (r) => (r === 0 ? A.k : B.k),
    ...(i % 2 ? {} : { cables: [{ col: 1, to: on(A.r, a, NET) }] }),
  });
}
// Curtain behind the desk and skirt in front of it.
for (let i = 0; i < 26; i++) { const a = Math.PI + (i / 25 - 0.5) * 1.05, w = 0.95; drapes.push({ cols: 4, rows: 10, dye: i % 5 === 2 ? [0.95, 0.5, 0.42] : [0.88, 0.78, 0.86], opacity: 0.88, weight: 1.3, slack: 1.04, fine: [4, 2], gather: [0.05, 0.22], at: (c, r) => { const p = on(20.4 + (i % 2) * 0.12, a, 8 - (r / 9) * 6.4), s = (c / 3 - 0.5) * w; return [p[0] + Math.cos(a) * s, p[1], p[2] - Math.sin(a) * s]; }, pinned: (_c, r) => r === 0 }); }

/** Timber posts: outer ring, inner ring, and the masts of the sails. */
const POSTS = Array.from({ length: 10 }, (_, i) => ((i + 0.5) / 10) * TAU), INNER = Array.from({ length: 5 }, (_, i) => (i / 5) * TAU);
const SAILS: [number, V3][] = [[0, [0.3, 0.72, 0.6]], [2, [0.9, 0.27, 0.22]], [1, [0.1, 0.1, 0.115]], [8, [0.95, 0.72, 0.36]], [9, [0.3, 0.72, 0.6]], [7, [0.9, 0.27, 0.22]], [3, [0.1, 0.1, 0.115]], [6, [0.3, 0.72, 0.6]]];
const mast = (i: number, up: boolean) => on(36, ((i + 0.5) / 10) * TAU, up ? 10.8 : 5.2);
for (const [i, dye] of SAILS) {
  // Four corners at different heights pull the cloth into a saddle, as sailmakers do.
  const j = i + 1, q: V3[] = [on(23.4, POSTS[i], i % 2 ? 11.6 : 8.2), on(23.4, ((j + 0.5) / 10) * TAU, i % 2 ? 8.2 : 11.6), mast(j, i % 2 === 1), mast(i, i % 2 === 0)], N = 11;
  drapes.push({ cols: N, rows: N, dye, opacity: 0.94, slack: 1.004, weight: 2.2, fine: [2, 2], gather: [0, 1],
    // The edges curve inwards between the corners.
    at: (c, r) => { const u = c / (N - 1), v = r / (N - 1), U = u + 0.1 * Math.sin(Math.PI * v) * (1 - 2 * u), V = v + 0.1 * Math.sin(Math.PI * u) * (1 - 2 * v); return [0, 1, 2].map((e) => (q[0][e] * (1 - U) + q[1][e] * U) * (1 - V) + (q[3][e] * (1 - U) + q[2][e] * U) * V) as V3; },
    pinned: (c, r) => (c === 0 || c === N - 1) && (r === 0 || r === N - 1) });
}
const fabric: FabricPlan = { drapes, centre: [0, CZ], wind: 0.75 };

const WOOD = { c: [0.24, 0.14, 0.08] as Vec3, rough: 3.82, metal: 0 };
function decor(d: Decor) {
  const { b, glow, line, lamp } = d;
  fence(d, [[-35.5, -2], [-35.5, 46.6], [35.5, 46.6], [35.5, -2]], DOORS.paperbark);
  // Trunks painted from orange at the top to pink at the foot.
  const post = (x: number, z: number, h: number, r: number) => { for (let k = 0; k < 6; k++) { const t = k / 5; b.tube([x, (h * k) / 6, z], [x, (h * (k + 1)) / 6 + 0.02, z], r * (1.08 - 0.16 * t), { c: [0.78, 0.2 + 0.05 * t, 0.36 * (1 - t) + 0.04], rough: 0.85, metal: 0 }, 12); } };
  for (const a of POSTS) { const p = on(23.4, a, 0); post(p[0], p[2], 13.4, 0.3); }
  for (const a of INNER) { const p = on(11.6, a, 0); post(p[0], p[2], 13.4, 0.27); b.tube(on(11.6, a, NET), on(2.4, a, NET), 0.03, FINISH.darkAlu, 5); }
  for (let i = 0; i < 10; i++) { b.tube(on(23.4, POSTS[i], NET), on(11.6, INNER[Math.floor(i / 2)], NET), 0.025, FINISH.darkAlu, 5); }
  // Circular wires that carry the winches, and the outer wire the cloth is tied to.
  const hoop = (r: number, y: number, w: number) => { for (let i = 0; i < 60; i++) b.tube(on(r, (i / 60) * TAU, y), on(r, ((i + 1) / 60) * TAU, y), w, FINISH.darkAlu, 5); };
  for (const g of RINGS.slice(0, 4)) hoop(g.r, NET, 0.025);
  hoop(23, 10.4, 0.03); hoop(23.4, NET, 0.03);
  for (const d of drapes) for (const c of d.cables ?? []) b.box(0.16, 0.24, 0.16, FINISH.black, [c.to[0], c.to[1] - 0.1, c.to[2]]);
  for (let i = 0; i < 10; i++) if (i < 4 || i > 5) { const p = mast(i, true); b.tube([p[0] * 1.02, 0, (p[2] - CZ) * 1.02 + CZ], [p[0], 11, p[2]], 0.16, WOOD, 9); const g = on(41, POSTS[i], 0); b.tube([p[0], 10.9, p[2]], g, 0.02, FINISH.darkAlu, 5); }
  // Festoon bulbs swing from post to post.
  for (let i = 0; i < 10; i++) for (let k = 0; k < 12; k++) {
    const t = k / 12, t2 = (k + 1) / 12, A = on(23.2, POSTS[i], 6.2), B = on(23.2, POSTS[i] + TAU / 10, 6.2), P = (u: number): V3 => [A[0] + (B[0] - A[0]) * u, 6.2 - Math.sin(u * Math.PI) * 1.1, A[2] + (B[2] - A[2]) * u];
    b.tube(P(t), P(t2), 0.014, FINISH.black, 4); const p = P(t); glow([p[0], p[1] - 0.1, p[2]], [0.07, 0.1, 0.07], 0, [7, 4, 1.5]);
  }
  for (let i = 0; i < 10; i += 2) lamp(on(20, POSTS[i], 4.6), [15, 8, 3], 1.2);
  lamp([0, 4.6, -6.4], [15, 9, 8], 1.4); lamp([0, 9.4, CZ], [30, 19, 15], 2.4);
  // Deck front in raw boards, and crates beside the desk.
  for (let i = 0; i < 44; i++) b.box(0.36, DECK, 0.06, { c: [0.3 + 0.1 * hash(i, 1), 0.18 + 0.06 * hash(i, 2), 0.1], rough: 3.78, metal: 0 }, [-8.4 + i * 0.39, DECK / 2, -3.93]);
  for (const [x, z, y] of [[-6.6, -7, 0], [-7.4, -7.4, 0], [-6.9, -7.2, 0.62], [6.8, -7.1, 0], [7.5, -6.7, 0]]) b.box(0.62, 0.6, 0.62, WOOD, [x, DECK + 0.3 + y, z], [0, x, 0], 0.02);
  // Totems people carry to find each other: abstract, lit, no words.
  const T: [number, number, number, V3][] = [[-7, 8, 0, [4.5, 0.7, 2.4]], [5.6, 12, 1, [0.6, 3.6, 3]], [-3, 17, 2, [5, 2.6, 0.5]], [9.5, 19, 0, [1.6, 1, 5]], [-12, 20, 1, [4.6, 1.6, 0.5]], [1.8, 24, 2, [0.8, 4, 1.4]], [13, 9, 2, [4.4, 0.8, 1.1]], [-14.5, 11, 0, [0.7, 2.4, 5]]];
  T.forEach(([x, z, kind, c], i) => {
    const y = 3.5 + (i % 3) * 0.35, R = 0.42, P = (a: number, r: number): V3 => [x + Math.cos(a) * r, y + Math.sin(a) * r, z];
    b.tube([x + 0.12, 1.1, z], [x, y - R, z], 0.018, FINISH.alu, 6);
    if (kind === 0) for (let k = 0; k < 14; k++) line(P((k / 14) * TAU, k % 2 ? R : R * 0.45), P(((k + 1) / 14) * TAU, k % 2 ? R * 0.45 : R), 0.03, c);
    if (kind === 1) for (let k = 0; k < 18; k++) { line(P((k / 18) * TAU, R), P(((k + 1) / 18) * TAU, R), 0.03, c); if (k % 2) line(P((k / 18) * TAU, R * 0.62), P(((k + 2) / 18) * TAU, R * 0.62), 0.03, [c[2], c[0], c[1]]); }
    if (kind === 2) for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) line(P((j / 3) * TAU + k * 0.35, R * (1 - k * 0.28)), P(((j + 1) / 3) * TAU + k * 0.35, R * (1 - k * 0.28)), 0.028, c);
  });
  // Scrub and low hills close the view behind the trunks.
  for (let i = 0; i < 150; i++) { const a = (i / 150) * TAU, r = 96 + 40 * hash(i, 51), h = 2 + 4 * hash(i, 52); b.add(new THREE.IcosahedronGeometry(1, 1), { c: [0.07, 0.068, 0.035], rough: 1, metal: 0 }, [Math.sin(a) * r, h * 0.3, CZ + Math.cos(a) * r], [0, i, 0], [6 + 4 * hash(i, 53), h, 6]); }
  for (let i = 0; i < 50; i++) { const a = (i / 50) * TAU; b.add(new THREE.IcosahedronGeometry(1, 2), { c: [0.05, 0.05, 0.036], rough: 1, metal: 0 }, [Math.sin(a) * 330, -6, Math.cos(a) * 330], [0, i, 0], [46, 16 + 18 * hash(i, 54), 40]); }
  // Eucalyptus: pale, thin, leaning trunks that fork, with leaves only at the top.
  for (let i = 0; i < 190; i++) {
    const a = (i / 190) * TAU, r = 50 + 60 * hash(i, 31) ** 1.4, x = Math.sin(a) * r, z = CZ + Math.cos(a) * r, h = 13 + 10 * hash(i, 32), lx = (hash(i, 33) - 0.5) * 3, lz = (hash(i, 34) - 0.5) * 3, k = 0.7 + 0.6 * hash(i, 35), bark = { c: [0.4 * k, 0.33 * k, 0.27 * k] as Vec3, rough: 0.95, metal: 0 };
    if (Math.abs(x) < 4 && z > 40) continue;
    const fork: V3 = [x + lx * 0.5, h * 0.55, z + lz * 0.5]; b.tube([x, 0, z], fork, 0.2, bark, 6);
    for (let j = 0; j < 4; j++) { const t: V3 = [x + lx + (hash(i * 3 + j, 36) - 0.5) * h * 0.4, h * (0.8 + 0.2 * hash(i * 3 + j, 37)), z + lz + (hash(i * 3 + j, 38) - 0.5) * h * 0.4]; b.tube(fork, t, 0.09, bark, 5); for (let q = 0; q < 3; q++) { const n = i * 12 + j * 3 + q; b.add(new THREE.IcosahedronGeometry(1, 1), { c: [0.1 * k, 0.11 * k, 0.055 * k], rough: 1, metal: 0 }, [t[0] + (hash(n, 41) - 0.5) * 2.4, t[1] + 0.2 - q * 0.9 * hash(n, 42), t[2] + (hash(n, 43) - 0.5) * 2.4], [n, j, 0], [0.9 + 0.8 * hash(n, 44), 0.55 + 0.4 * hash(n, 45), 0.9 + 0.8 * hash(n, 46)]); } }
  }
}

export const paperbark: Venue = {
  id: 'paperbark', en: 'Paperbark', pt: 'Paperbark',
  rig: { cx: 0, cy: 7, cz: 4, floor: DECK, halfWidth: 17, rest: 0.24, top: 10 },
  crowd: [{ x0: -21, x1: 21, z0: -2.4, z1: 32, gap: 0.8, y: 0 }, { x0: -33, x1: 33, z0: 8, z1: 42, gap: 3.1, y: 0, mingle: true }],
  cameras: {
    crowd: { pos: [-2.2, 2.7, 20.6], look: [0.6, 6.2, -4], fov: 78 }, wide: { pos: [-18, 3.4, 27], look: [2, 6.2, 2], fov: 76 },
    drone: { pos: [-31, 27, 56], look: [1, 5, 7], fov: 50 }, stage: { pos: [0.6, DECK + 2.3, -8.3], look: [0, 6.2, 12], fov: 88 },
  },
  mirror: { y: DECK, rect: [-8.6, -9.6, 8.6, -4], wet: 0 },
  ground: 'field', soil: [0.3, 0.19, 0.1], room: null, sky: 'dusk', skyLight: [0.26, 0.155, 0.126], bounce: 1.15, floorRough: 3.65, haze: 0.02, fog: 0.004, bounds: [-54, -34, 54, 62], walk: [-34, -3, 34, 46],
  solid: [...POSTS.map((a) => on(23.4, a, 0)), ...INNER.map((a) => on(11.6, a, 0))].map((p) => ({ x: p[0], z: p[2], hx: 0.3, hz: 0.3, sin: 0, cos: 1, bottom: 0, top: 13 })),
  fabric, decor,
  build() {
    const k = new StageKit();
    k.add('deck', 'deck', [0, DECK / 2, -6.8], { s: [17.2, DECK, 5.6] });
    k.add('booth', 'booth', [0, DECK, -5.6], { s: [1.15, 1, 1] });
    k.add('barrier', 'barrier', [0, 0, -3.1], { s: [18, 1, 1] });
    // Heads on collars around the posts, as if the trees grew them.
    INNER.forEach((a) => { const p = on(11.6, a, 0); for (let j = 0; j < 4; j++) { const q = (j / 4) * TAU + a; k.add(j % 2 ? 'wash' : 'beam', j % 2 ? 'petals' : 'posts', [p[0] + Math.sin(q) * 0.75, 6.3, p[2] + Math.cos(q) * 0.75], { aim: j % 2 ? [(q * 180) / Math.PI, 50] : [(q * 180) / Math.PI, -30], ...(j % 2 ? { r: FLOOR } : {}) }); } });
    POSTS.forEach((a, i) => { const p = on(22.7, a, 7.4); k.add('beam', 'ring', p, { aim: [(a * 180) / Math.PI + 180, -14] }); if (i % 2) k.add('wash', 'uplight', on(21.6, a, 0.15), { r: FLOOR, aim: [(a * 180) / Math.PI + 180, 58] }); });
    k.mirror((s) => {
      // Fire bowls stand out in the clearing, far away from anything made of cloth.
      for (let i = 0; i < 3; i++) k.add('flame', 'flames', on(45, s * (0.95 + i * 0.62), 0), { s: [0.9, 1, 1] });
      k.add('firework', 'fireworks', [s * 18, 0, -46]);
      for (let i = 0; i < 2; i++) k.add('spark', 'sparks', [s * (5.6 + i * 2.2), DECK, -4.3], { s: [0.7, 1, 1] });
      k.truss('towers', [s * 9.9, 0, -5.2], [s * 9.9, 8, -5.2], { width: 0.6 });
      k.add('speaker', 'pa', [s * 9.9, 7.4, -4.5], { s: [8, 1, 1], content: 'array', r: [0, s * -8, 0] });
      for (let i = 0; i < 2; i++) k.add('speaker', 'pa', [s * (10 + i * 1.4), 0, -3.8], { s: [1, 2, 1], content: 'sub' });
      for (let i = 0; i < 4; i++) k.add('spot', 'floor', [s * (2.6 + i * 1.7), DECK, -4.7], { r: FLOOR, aim: [s * (6 + i * 10), 34 + i * 4] });
      for (let i = 0; i < 2; i++) k.add('strobe', 'strobes', [s * (4 + i * 3), 6.4 - i * 1.2, -8.8]);
      k.add('blinder', 'blinders', [s * 6.4, 5.4, -8.4], { aim: [0, -8] });
      k.add('laser', 'lasers', [s * 5.2, DECK + 0.5, -8.6], { aim: [s * 2, 12] }); k.add('laser', 'lasers', [s * 9.9, 5.6, -4.6], { aim: [s * -6, 2] });
      k.add('co2', 'co2', [s * 4.4, DECK, -4.4], { r: [22, 0, s * 12] });
      k.add('confetti', 'confetti', [s * 7.8, DECK, -4.6], { r: [28, 0, s * -12] });
    });
    return { id: 'paperbark', items: k.items };
  },
};
