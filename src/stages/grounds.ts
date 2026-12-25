/** What surrounds an open-air venue: ways in, fences that show how far you can go, food stalls and a big wheel. */
import * as THREE from 'three';
import { hash } from '../core/math';
import type { Vec3 } from '../core/types';
import { FINISH } from '../render/builder';
import type { Door } from './doors';
import type { Decor } from './index';

const WOOD = { c: [0.2, 0.13, 0.085] as Vec3, rough: 0.85, metal: 0 }, ROPE = { c: [0.32, 0.26, 0.18] as Vec3, rough: 0.95, metal: 0 };
const WARM: Vec3 = [9, 5.2, 2.1];

/** An open way out: no door leaf, just posts, a name and lights that lead to it. */
export function gate({ b, line, sign, lamp }: Decor, d: Door, name: string) {
  const a = (d.n * Math.PI) / 180, nx = Math.sin(a), nz = Math.cos(a), w = Math.max(1.3, d.w ?? 0.9) + 0.35;
  const at = (side: number, y: number, out: number): Vec3 => [d.x + nz * side + nx * out, y, d.z - nx * side + nz * out];
  if (d.look === 'arch') {
    const N = 18, arc = (t: number, r: number, out: number): Vec3 => at(Math.cos(Math.PI * t) * (w + 1.4) * r, 2.6 + Math.sin(Math.PI * t) * 2.6 * r, out);
    for (const o of [-0.28, 0.28]) {
      for (const s of [-1, 1]) b.tube(at(s * (w + 1.4), 0, o), at(s * (w + 1.4), 2.6, o), 0.06, FINISH.darkAlu, 7);
      for (let i = 0; i < N; i++) b.tube(arc(i / N, 1, o), arc((i + 1) / N, 1, o), 0.06, FINISH.darkAlu, 7);
    }
    for (let i = 0; i <= N; i++) b.tube(arc(i / N, 1, -0.28), arc(i / N, 1, 0.28), 0.035, FINISH.darkAlu, 5);
    for (let i = 0; i < 26; i++) { const p = arc((i + 0.5) / 26, 0.95, 0.3); line([p[0], p[1] - 0.05, p[2]], [p[0], p[1] + 0.05, p[2]], 0.09, WARM); }
    b.add(new THREE.BoxGeometry(3.3, 0.72, 0.06), { c: 0.02, rough: 0.8, metal: 0 }, at(0, 3.25, 0), [0, a, 0]);
    sign(name.toUpperCase(), at(0, 3.25, 0.05), d.n, 3, 0.62, '#ffe2b0', 1.1);
    lamp(at(0, 3.6, 0.9), [9, 5.4, 2.4], 0.8);
  } else {
    // Trail: two posts, a plank with the name, and lanterns on stakes that lead away.
    for (const s of [-1, 1]) b.tube(at(s * w, 0, 0), at(s * w, 2.9, 0), 0.085, WOOD, 7);
    b.tube(at(-w - 0.25, 2.75, 0), at(w + 0.25, 2.8, 0), 0.075, WOOD, 7);
    b.add(new THREE.BoxGeometry(1.9, 0.44, 0.05), WOOD, at(0, 2.35, 0.03), [0, a, 0.02]);
    for (const s of [-0.7, 0.7]) b.tube(at(s, 2.75, 0.03), at(s, 2.55, 0.03), 0.012, ROPE, 4);
    sign(name, at(0, 2.35, 0.07), d.n, 1.7, 0.4, '#ffe9c8', 0.7);
    for (let i = -3; i < 4; i++) for (const s of [-1, 1]) { const p = at(s * (w + 0.1 * Math.sin(i * 2)), 0, i * 2.3); if (i === 0) continue; b.tube(p, [p[0], 0.75, p[2]], 0.025, WOOD, 5); line([p[0], 0.6, p[2]], [p[0], 0.78, p[2]], 0.1, WARM); }
    lamp(at(0, 1.4, 1.6), [5, 2.8, 1.1], 0.8);
  }
}
/** Posts with two ropes along a line of points; `gaps` keeps the ways out open. */
export function fence({ b }: Decor, points: [number, number][], gaps: readonly { x: number; z: number; w?: number }[] = [], o: { step?: number; tall?: number; steel?: boolean } = {}) {
  const step = o.step ?? 3.2, tall = o.tall ?? 1.1, f = o.steel ? FINISH.darkAlu : WOOD, free = (x: number, z: number) => !gaps.some((g) => Math.hypot(g.x - x, g.z - z) < (g.w ?? 0.9) + 2.1);
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i], [bx, bz] = points[i + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 0; k < n; k++) {
      const p = (t: number): [number, number] => [ax + ((bx - ax) * t) / n, az + ((bz - az) * t) / n], [x, z] = p(k), [x2, z2] = p(k + 1);
      if (!free(x, z)) continue;
      b.tube([x, 0, z], [x, tall, z], 0.05, f, 6);
      if (!free(x2, z2)) continue;
      const m = [(x + x2) / 2, (z + z2) / 2], sag = o.steel ? 0 : 0.09;
      for (const y of [tall * 0.52, tall * 0.94]) b.tube([x, y, z], [m[0], y - sag, m[1]], 0.022, o.steel ? f : ROPE, 4).tube([m[0], y - sag, m[1]], [x2, y, z2], 0.022, o.steel ? f : ROPE, 4);
    }
  }
}
/** Market stall with a striped awning and something warm inside. Faces `ry` degrees. */
export function stall({ b, glow, sign, lamp }: Decor, x: number, z: number, ry: number, stripe: Vec3, name: string, lit = true, dressed = true) {
  const a = (ry * Math.PI) / 180, at = (s: number, y: number, o: number): Vec3 => [x + Math.cos(a) * s + Math.sin(a) * o, y, z - Math.sin(a) * s + Math.cos(a) * o], dark = { c: 0.05, rough: 0.8, metal: 0 };
  b.box(4, 1.05, 0.5, WOOD, at(0, 0.52, 0.9), [0, a, 0]).box(4.2, 0.07, 0.75, { c: 0.2, rough: 0.5, metal: 0 }, at(0, 1.09, 0.92), [0, a, 0]);
  b.box(4, 2.7, 0.08, dark, at(0, 1.35, -1.1), [0, a, 0]); for (const s of [-1, 1]) b.box(0.08, 2.7, 2.2, dark, at(s * 2, 1.35, 0), [0, a, 0]);
  if (dressed) for (let i = 0; i < 10; i++) b.add(new THREE.BoxGeometry(0.44, 0.04, 2.9), { c: i % 2 ? stripe : [0.45, 0.42, 0.37], rough: 0.85, metal: 0 }, at(-1.98 + i * 0.44, 2.86, 0.35), [0.2, a, 0]);
  if (dressed) for (let i = 0; i < 9; i++) { const h = hash(i, x + z); b.box(0.2 + 0.16 * h, 0.16 + 0.3 * h, 0.2, { c: [0.1 + 0.3 * h, 0.12, 0.06 + 0.1 * hash(i, 3)], rough: 0.6, metal: 0 }, at(-1.7 + i * 0.42, 1.2 + 0.1 * h, 0.85), [0, a, 0]); }
  glow(at(0, 2.45, -0.4), [2.6, 0.05, 0.12], ry, lit ? [8, 5, 2.4] : [2, 1.2, 0.6]);
  sign(name, at(0, 2.42, 1.55), ry, 2, 0.4, '#ffd9a0', 1.3);
  if (lit) lamp(at(0, 2.1, 1.2), [9, 5.6, 2.8], 0.8);
}
/** Big wheel, seen from the front, drawn with bulbs. */
export function wheel({ b, line }: Decor, x: number, z: number, r: number, turn: number) {
  const a = (turn * Math.PI) / 180, c = r + 2.4, at = (t: number, q: number, o = 0): Vec3 => [x + Math.cos(a) * Math.cos(t) * q + Math.sin(a) * o, c + Math.sin(t) * q, z - Math.sin(a) * Math.cos(t) * q + Math.cos(a) * o], N = 32;
  for (let i = 0; i < N; i++) {
    const t = (i / N) * 2 * Math.PI, u = ((i + 1) / N) * 2 * Math.PI;
    for (const o of [-0.8, 0.8]) b.tube(at(t, r, o), at(u, r, o), 0.07, FINISH.alu, 5);
    line(at(t, r, 0.9), at(u, r, 0.9), 0.1, i % 2 ? [3.6, 1.2, 0.5] : [3.2, 2.4, 1.3]);
    if (i % 2 === 0) { b.tube([x, c, z], at(t, r), 0.035, FINISH.alu, 4); line(at(t, r * 0.25, 0.5), at(t, r * 0.94, 0.85), 0.05, [0.5, 1.3, 2.4]); const p = at(t, r); b.box(1.5, 1.2, 1.5, { c: hash(i, 2) > 0.5 ? [0.3, 0.05, 0.05] : [0.06, 0.14, 0.24], rough: 0.5, metal: 0 }, [p[0], p[1] - 1, p[2]], [0, a, 0]); }
  }
  for (const o of [-1.6, 1.6]) for (const s of [-1, 1]) b.tube([x + Math.sin(a) * o * 0.5, c, z + Math.cos(a) * o * 0.5], [x + Math.cos(a) * s * r * 0.55 + Math.sin(a) * o, 0, z - Math.sin(a) * s * r * 0.55 + Math.cos(a) * o], 0.2, FINISH.darkAlu, 7);
}
/** String of bulbs between two points, sagging in the middle. */
export function bulbs({ b, line }: Decor, p: Vec3, q: Vec3, n: number, sag = 1) {
  const at = (t: number): Vec3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - sag * Math.sin(Math.PI * t), p[2] + (q[2] - p[2]) * t];
  for (let i = 0; i < 12; i++) b.tube(at(i / 12), at((i + 1) / 12), 0.012, FINISH.rubber, 4);
  for (let i = 0; i < n; i++) { const c = at((i + 0.5) / n); line([c[0], c[1] - 0.14, c[2]], [c[0], c[1] - 0.03, c[2]], 0.085, [5, 3, 1.3]); }
}
