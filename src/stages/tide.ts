/** "Tide": a wave the size of a building, made of lit cloth, about to break over the crowd at dusk. Winches keep it moving, and the keys decide how. */
import * as THREE from 'three';
import { smooth } from '../core/math';
import type { Vec3 } from '../core/types';
import type { FabricPlan, Ribbon } from '../render/fabric';
import type { Decor, Venue } from './index';
import { FLOOR, StageKit } from './kit';

const ROWS = 38, SPAN = 46;
/** Section of the breaking wave, from the water behind the desk, up the wall, over the crest and out above the audience: z, y. */
const CURL = new THREE.CatmullRomCurve3([[-12, 2.6], [-19, 5.5], [-23.5, 11], [-23, 18], [-17, 24.5], [-7, 28], [5, 27.2], [16, 23], [25, 17.6], [31, 13.4]].map(([z, y]) => new THREE.Vector3(0, y, z)), false, 'centripetal');
const CREST = CURL.getSpacedPoints(400);
const curl = (t: number) => CREST[Math.round(Math.min(1, Math.max(0, t)) * 400)];
/** The wave is highest in the middle and runs out into the water at both sides. */
const lower = (x: number) => 1 - 0.5 * smooth(0.25, 1, Math.abs(x) / SPAN);
const at = (t: number, x: number): Vec3 => { const p = curl(t), k = lower(x); return [x, 1.8 + (p.y - 1.8) * k, p.z * (0.55 + 0.45 * k) - 5 * (1 - k) + x * 0.09]; };

const ribbons: Ribbon[] = Array.from({ length: ROWS }, (_, i) => {
  const t = i / (ROWS - 1);
  return {
    row: i, drop: 2.1 + 1.1 * Math.sin(i * 2.4) ** 2, tint: ((i * 3) % 8) / 8 + 0.01,
    // Every ribbon drifts between its neighbours, so the layers cross instead of lying in stripes.
    path: (u) => { const x = (u * 2 - 1) * (SPAN - 7 * (0.5 + 0.5 * Math.sin(i * 1.7))) + Math.sin(i * 2.9) * 5; return at(t + 0.028 * Math.sin(x * 0.085 + i * 1.3), x); },
  };
});
const RIBS = 9, ribX = (i: number) => ((i / (RIBS - 1)) * 2 - 1) * (SPAN - 6);
/** Ribs of steel run just outside the wave. */
const outside = (t: number, x: number): Vec3 => { const a = at(Math.max(0, t - 0.01), x), b = at(Math.min(1, t + 0.01), x), d = new THREE.Vector2(b[2] - a[2], b[1] - a[1]).normalize(), p = at(t, x); return [x, p[1] + Math.abs(d.x) * 3.6 + 1.2, p[2] - d.y * 3.4]; };

const fabric: FabricPlan = { ribbons, centre: [0, -4], cables: RIBS, anchor: (r, _u, p) => outside(r.row / (ROWS - 1), p[0]) };

function decor({ b, glow, lamp }: Decor) {
  // Sun, half under the horizon behind the wave.
  for (let i = 0; i < 40; i++) { const y = -4 + i * 0.62, w = Math.sqrt(Math.max(0, 1 - ((y - 2) / 21) ** 2)) * 42; if (y > 0) glow([-34, y, -172], [w, 0.64, 0.1], 0, [3.4 - y * 0.05, 1.15 + y * 0.012, 0.28 + y * 0.01]); }
  // Hills on the far shore
  for (let i = 0; i < 46; i++) { const a = -0.2 + (i / 45) * 3.54, r = 150 + (i % 5) * 7, h = 5 + 9 * Math.sin(i * 1.37) ** 2; b.add(new THREE.IcosahedronGeometry(1, 2), { c: [0.02, 0.014, 0.018], rough: 1, metal: 0 }, [Math.cos(a) * r, -1, 10 - Math.sin(a) * r], [0, i, 0], [17, h, 12]); }
  for (const s of [-1, 1]) lamp([s * 16, 9, -8], [70, 32, 14], 4);
}
export const tide: Venue = {
  id: 'tide', en: 'Tide', pt: 'Maré',
  rig: { cx: 0, cy: 14, cz: -4, floor: 1, halfWidth: 38, rest: 0.34, top: 29 },
  crowd: [{ x0: -26, x1: 26, z0: 3, z1: 40, gap: 0.8, y: 0 }],
  cameras: { crowd: { pos: [-7, 2.7, 27], look: [2, 12.4, -8], fov: 74 }, wide: { pos: [-43, 12, 53], look: [2, 12, -4], fov: 58 }, drone: { pos: [18, 34, 58], look: [-1, 11, -4], fov: 56 }, stage: { pos: [3, 3.6, -10.5], look: [-4, 13, 12], fov: 88 } },
  mirror: { y: 0, rect: [-150, -170, 150, 90], wet: 1.5 },
  ground: 'water', room: null, sky: 'dusk', haze: 0.03, fog: 0.0022, bounds: [-62, -44, 62, 62], walk: [-28, -12, 28, 45],
  fabric, decor,
  build() {
    const k = new StageKit();
    k.add('deck', 'deck', [0, 0.5, -4.6], { s: [9, 1, 5] });
    k.add('booth', 'booth', [0, 1, -3.4], { s: [0.8, 1, 1] });
    for (let i = 0; i < RIBS; i++) {
      const x = ribX(i), N = 11;
      for (let j = 0; j < N; j++) {
        const a = outside(j / N, x), c = outside((j + 1) / N, x), t = k.truss('ribs', a, c, { width: 0.42 });
        if (j % 3 === 1) k.hang('beam', 'ribs', t, 1, () => [x * -1.1, -38]);
      }
      const foot = outside(0, x); k.truss('ribs', [x, 0, foot[2] - 1], foot, { width: 0.42 });
      const tip = outside(1, x); k.truss('motors', tip, [x * 1.02, 0, tip[2] + 13], { width: 0.05 });
    }
    // Lamps in the water light the wave from below and from the back.
    for (let i = 0; i < 16; i++) { const u = (i / 15) * 2 - 1; k.add('beam', 'water', [u * 33, 0.1, -9.5 - 3 * (1 - u * u)], { r: FLOOR, aim: [u * 28, 56] }); }
    for (let i = 0; i < 12; i++) { const u = (i / 11) * 2 - 1; k.add('wash', 'water', [u * 34, 0.1, -15], { r: FLOOR, aim: [180, 62] }); }
    k.mirror((s) => {
      for (let i = 0; i < 4; i++) k.add('spot', 'side', [s * (27.5 + i), 0.2, 4 + i * 8], { r: FLOOR, aim: [s * -80, 34] });
      for (let i = 0; i < 4; i++) k.add('strobe', 'strobes', [s * (7 + i * 7), 0.6, -11], { r: [-24, 0, 0] });
      k.add('laser', 'lasers', [s * 6, 1.2, -7], { aim: [0, 12] });
      k.add('laser', 'lasers', [s * 22, 0.8, -8], { aim: [s * -20, 16] });
      k.add('blinder', 'blinders', [s * 6.4, 1.4, -5]);
      k.add('co2', 'co2', [s * 6, 0, -2.4], { r: [16, 0, s * 12] });
      k.add('co2', 'co2', [s * 13, 0, -4], { r: [16, 0, s * 12] });
      for (let i = 0; i < 3; i++) k.add('flame', 'flames', [s * (9 + i * 7), 0, -7 - i]);
      for (let i = 0; i < 3; i++) k.add('spark', 'sparks', [s * (7 + i * 6), 0, -4]);
      k.add('confetti', 'confetti', [s * 20, 0, 0], { r: [22, 0, s * 14] });
      k.add('firework', 'fireworks', [s * 24, 0, -36]);
      k.add('speaker', 'pa', [s * 8.4, 0, -2.6], { s: [1, 5, 1], content: 'sub', r: [0, s * -12, 0] });
    });
    return { id: 'tide', items: k.items };
  },
};
