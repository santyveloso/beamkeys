/** "Shards": behind the freezer door of the warehouse there is no room at all. An explosion of black glass, stopped halfway, around a slab of ice. Concept by Gemini 4 Neon. */
import * as THREE from 'three';
import { hash } from '../core/math';
import type { Vec3 } from '../core/types';
import type { Decor, Venue } from './index';
import { FLOOR, StageKit } from './kit';

export const CORE = new THREE.Vector3(0, 11.5, -3), COUNT = 44;
export interface Shard { tip: THREE.Vector3; dir: THREE.Vector3; long: number; wide: number }
export const SHARDS: Shard[] = [];
for (let i = 0; SHARDS.length < COUNT && i < 400; i++) {
  // Even spread over a sphere, thinned where the audience stands.
  const y = 1 - (2 * (i % 97 + 0.5)) / 97, a = i * 2.39996 + 0.4, q = Math.sqrt(1 - y * y), dir = new THREE.Vector3(Math.sin(a) * q, y, Math.cos(a) * q);
  const h = hash(i, 11), long = 2.6 + 16 * h ** 2.6, tip = CORE.clone().addScaledVector(dir, 5.4 + 9 * hash(i, 12));
  const end = tip.clone().addScaledVector(dir, long);
  if (Math.min(tip.y, end.y) < 3.4 && Math.abs(end.x) < 17 && end.z > -16 && end.z < 19) continue;
  if (SHARDS.some((s) => s.dir.angleTo(dir) < 0.24)) continue;
  SHARDS.push({ tip, dir, long, wide: 0.32 + long * 0.075 });
}
export const GLASS = { c: [0.09, 0.11, 0.15] as Vec3, rough: 0.24, metal: 0.45 };
const v = (p: THREE.Vector3): Vec3 => [p.x, p.y, p.z];

/** One blade: its triangles and the bright lines along its edges. */
export function blade(n: number): { solid: number[]; edges: { a: THREE.Vector3; b: THREE.Vector3; wide: number; tint: Vec3 }[] } {
    const X = new THREE.Vector3(), Y = new THREE.Vector3(), up = new THREE.Vector3(0.13, 0.97, 0.2), s = SHARDS[n], edges: ReturnType<typeof blade>['edges'] = [];
    X.crossVectors(up, s.dir).normalize(); Y.crossVectors(s.dir, X);
    const sides = 5 + (n % 2), ring = (t: number, r: number, j: number) => { const a = (j / sides) * Math.PI * 2 + n, k = r * (0.72 + 0.5 * hash(n * 9 + (j % sides), 4)); return s.tip.clone().addScaledVector(s.dir, t * s.long).addScaledVector(X, Math.cos(a) * k * s.wide).addScaledVector(Y, Math.sin(a) * k * s.wide); };
    // A blade: needle tip, widest past the middle, broken off at a slant.
    const pos: number[] = [], tri = (...p: THREE.Vector3[]) => p.forEach((q) => pos.push(q.x, q.y, q.z)), end = s.tip.clone().addScaledVector(s.dir, s.long);
    for (let j = 0; j < sides; j++) {
      const a = ring(0.62, 1, j), c = ring(0.62, 1, j + 1), d = ring(0.9, 0.62, j), e = ring(0.9, 0.62, j + 1);
      tri(s.tip, c, a); tri(a, c, e); tri(a, e, d); tri(d, e, end);
      const bright = hash(n, 20 + j), g = bright > 0.66 ? 2.6 : bright > 0.4 ? 0.5 : 0.07, tint: Vec3 = n % 7 === 0 ? [g * 0.85, g * 0.42, g * 1.05] : [g * 0.72, g * 0.86, g];
      const wide = 0.028 + s.long * 0.0016; edges.push({ a: s.tip.clone(), b: a, wide, tint }, { a, b: d, wide, tint });
    }
    return { solid: pos, edges };
}
function decor({ b, line, lamp, part }: Decor) {
  const loose = part('shards'), dust = part('dust'), heart = part('heart');
  SHARDS.forEach((_, n) => {
    const { solid, edges } = blade(n);
    for (const q of edges) loose.line(v(q.a), v(q.b), q.wide, q.tint);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(solid, 3)); g.computeVertexNormals();
    loose.b.add(g, GLASS);
  });
  // Dust and tiny splinters, in every direction, below you too.
  for (let i = 0; i < 520; i++) { const y = 1 - (2 * (i + 0.5)) / 520, a = i * 2.39996, q = Math.sqrt(1 - y * y), r = 26 + 130 * hash(i, 31), g = 0.25 + 1.8 * hash(i, 32) ** 6, w = 0.05 + r * 0.0011; dust.glow([Math.sin(a) * q * r, y * r + 6, Math.cos(a) * q * r], [w, w, w], a * 57, [g * 0.8, g * 0.9, g]); }
  // Slab of ice: broken rim and a root of rock underneath.
  for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2, e = 1 / Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a))), r = 13.2 * e, h = 1 + 4.5 * hash(i, 41); b.add(new THREE.ConeGeometry(1.5 + hash(i, 42), h, 5), { c: [0.05, 0.062, 0.078], rough: 9.4, metal: 0.1 }, [Math.sin(a) * r * 0.97, -h / 2 - 0.02, Math.cos(a) * r * 0.97], [Math.PI, a, 0]); }
  b.add(new THREE.ConeGeometry(16, 15, 9), { c: [0.035, 0.042, 0.055], rough: 9.6, metal: 0.1 }, [0, -7.6, 0], [Math.PI, 0.3, 0]);
  for (const [a, c] of [[[-13, -13], [13, -13]], [[13, -13], [13, 13]], [[13, 13], [-13, 13]], [[-13, 13], [-13, -13]]]) line([a[0], 0.03, a[1]], [c[0], 0.03, c[1]], 0.05, [0.9, 1.15, 1.4]);
  // What everything flew away from.
  for (let i = 0; i < 26; i++) { const y = 1 - (2 * (i + 0.5)) / 26, a = i * 2.39996, q = Math.sqrt(1 - y * y), r = 0.35 + 0.75 * hash(i, 51); heart.glow([CORE.x + Math.sin(a) * q * r, CORE.y + y * r, CORE.z + Math.cos(a) * q * r], [0.12, 0.5 * hash(i, 52) + 0.1, 0.12], a * 57, [5, 6, 7.5], y * 2); }
  lamp(v(CORE), [150, 180, 230], 1.6);
  for (const s of [-1, 1]) { lamp([s * 13, -3, 4], [26, 30, 52], 2); lamp([s * 19, 20, 12], [80, 48, 110], 2); }
}
export const shards: Venue = {
  id: 'shards', en: 'Shards', pt: 'Estilhaços',
  rig: { cx: 0, cy: 12.5, cz: -15, floor: 0.4, halfWidth: 14, rest: 0.4, top: 22 },
  crowd: [{ x0: -11, x1: 11, z0: -4.6, z1: 11, gap: 0.9, y: 0 }],
  cameras: { crowd: { pos: [2.6, 1.95, 11.4], look: [-0.4, 8.6, -5], fov: 74 }, wide: { pos: [-21, 9, 25], look: [2.5, 8.6, -4], fov: 66 }, drone: { pos: [6, 26, 27], look: [0, 6, -4], fov: 58 }, stage: { pos: [2.2, 3, -11.4], look: [-1, 7, 3], fov: 84 } },
  mirror: { y: 0, rect: [-13, -13, 13, 13], wet: 1.3 },
  ground: 'void', room: null, bounce: 0.8, floorRough: 11.24, haze: 0.04, fog: 0.002, bounds: [-40, -44, 40, 40], walk: [-12.4, -12.4, 12.4, 12.4],
  decor,
  build() {
    const k = new StageKit();
    k.add('deck', 'deck', [0, 0.2, -9], { s: [6, 0.4, 3.6] });
    k.add('booth', 'booth', [0, 0.4, -8.2], { s: [0.6, 1, 1] });
    // One or two lamps on every tip, all looking at the core.
    for (const [i, s] of SHARDS.entries()) for (let j = 0; j < (i % 2 ? 2 : 1); j++) {
      const p = s.tip.clone().addScaledVector(s.dir, 0.3 + j * 1.1).add(new THREE.Vector3(0, j ? 0.5 : 0, 0)), d = CORE.clone().sub(p).normalize();
      k.add('beam', 'tips', v(p), { aim: [(Math.atan2(d.x, d.z) * 180) / Math.PI, (Math.asin(d.y) * 180) / Math.PI] }).content = 'mirror';
    }
    for (let i = 0; i < 10; i++) { const a = ((i + 0.5) / 10) * Math.PI * 2, e = 1 / Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a))); k.add('wash', 'rim', [Math.sin(a) * 13.6 * e, -0.3, Math.cos(a) * 13.6 * e], { r: FLOOR, aim: [((a * 180) / Math.PI + 540) % 360 - 180, 58] }); }
    k.mirror((s) => {
      for (let i = 0; i < 3; i++) k.add('spot', 'side', [s * 12.6, 0.1, -10 + i * 7], { r: FLOOR, aim: [s * 26, 46] });
      k.add('strobe', 'strobes', [s * 8, 0.5, -12.4], { r: [-30, 0, 0] });
      k.add('strobe', 'strobes', [s * 12.6, 0.6, -4], { r: [-20, s * -70, 0] });
      k.add('laser', 'lasers', [s * 6.4, 0.6, -12.4], { aim: [0, 14] });
      k.add('laser', 'lasers', [s * 12.4, 0.6, -12.4], { aim: [s * -30, 22] });
      k.add('blinder', 'blinders', [s * 4.6, 1, -10.4]);
      k.add('co2', 'co2', [s * 4, 0, -6.2], { r: [18, 0, s * 12] });
      for (let i = 0; i < 3; i++) k.add('spark', 'sparks', [s * 12.7, 0, -11 + i * 8], { s: [0.9, 1, 1] });
      k.add('flame', 'flames', [s * 10.6, 0, -11.6], { s: [0.9, 1, 1] });
      k.add('confetti', 'confetti', [s * 11.8, 0, -7], { r: [24, 0, s * 18] });
      k.add('speaker', 'pa', [s * 5, 0, -8.6], { s: [1, 4, 1], content: 'sub', r: [0, s * -14, 0] });
    });
    k.add('firework', 'fireworks', [0, 0, -12.4], { s: [0.9, 1, 1] });
    return { id: 'shards', items: k.items };
  },
};
