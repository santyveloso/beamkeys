/** "The Works": an old railway workshop. A row of 24 lamps over the desk, two trusses of white heads, columns, smoke. Built after reference frames supplied by the project owner. */
import { FINISH } from '../render/builder';
import type { Vec3 } from '../core/types';
import type { Decor, Venue } from './index';
import { StageKit } from './kit';
import { BACK, D, H, HALF, HEADS, LAND, LASERS, LOOKS, ROW, WASHES, WHITE, lampX } from './works.looks';

export { LOOKS, ROW };
/** Brick piers down both sides; beyond them are the side rooms. */
const PIER = 17, TOP = H, PIERS: [number, number, number][] = [[-6, 0.4, 15.95], [-6, 0.4, 17.65], [7, 0.42, 15.9], [7, 0.46, 17.8], [33, 1.05, PIER], [46, 1.05, PIER], [58, 1.05, PIER]];

function decor({ b }: Decor) {
  const iron = { c: 0.008, rough: 0.6, metal: 0.4 }, stone = { rough: 0.9, metal: 0 }, brick = { c: [0.014, 0.008, 0.006] as Vec3, rough: 2.84, metal: 0, course: (_: number, y: number) => y };
  for (const s of [-1, 1]) {
    for (const [z, r, x] of PIERS) {
      b.box(r * 2, TOP, r * 2, brick, [s * x, TOP / 2, z]);
    }
    // The two trusses that run front to back, and what they hang from.
    for (const z of [0, 9]) b.tube([s * 3.2, 8.75 + z * 0.038, z], [s * 3.2, H, z], 0.01, FINISH.steel, 5);
  }
  // Old brick wall behind the desk: courses that stand out by different amounts, so light from above draws them.
  for (let i = 0; i < 36; i++) for (let j = 0; j < 7; j++) {
    const q = Math.abs(Math.sin(i * 12.99 + j * 78.23) * 43758.5) % 1, w = 12.4 / 7;
    b.box(w - 0.03, 0.2, 0.12 + q * 0.14, { ...stone, c: [0.04 + q * 0.12, 0.03 + q * 0.08, 0.02 + q * 0.05] }, [(j - 3 + (i % 2 ? 0.25 : -0.25)) * w, 0.12 + i * 0.228, BACK + 0.2]);
  }
  for (const s of [-1, 1]) b.box(0.35, 8.4, 0.5, iron, [s * 6.3, 4.2, BACK + 0.3]);
  // The row, and the other one over the crowd.
  for (const [half, y, z] of [[ROW.half, ROW.y, ROW.z], [LAND.half, LAND.y, LAND.z]]) { if (z < 1) b.box(half * 2 + 0.3, 0.1, 0.12, FINISH.black, [0, y + 0.14, z]) }
  
}
const DEG = 180 / Math.PI, aim = (d: Vec3): [number, number] => [Math.atan2(d[0], d[2]) * DEG, Math.atan2(d[1], Math.hypot(d[0], d[2])) * DEG];

export const works: Venue = {
  id: 'works', en: 'The Works', pt: 'The Works',
  rig: { cx: 0, cy: 7, cz: 2, floor: 0.5, halfWidth: 14, rest: 0.16, top: H, looks: LOOKS },
  layers: [
    { id: 'row', en: 'Row of 24', pt: 'Fila de 24', groups: ['row'] },
    { id: 'x', en: 'White beams', pt: 'Feixes brancos', groups: ['x'] },
    { id: 'lasers', en: 'Side lasers', pt: 'Lasers laterais', groups: ['mid', 'low', 'top'] },
    { id: 'stage', en: 'Smoke and stage', pt: 'Fumo e palco', groups: ['glow', 'tubes'] },
    { id: 'room', en: 'Columns', pt: 'Colunas', groups: ['columns'] },
  ],
  crowd: [{ x0: -20, x1: 20, z0: 3.4, z1: 30, gap: 0.8, y: 0 }, { x0: -20, x1: 20, z0: 30, z1: 56, gap: 0.95, y: 0 }],
  cameras: {
    crowd: { pos: [0, 3.15, 46], look: [0, 6.35, 0], fov: 42.7, dolly: 14 },
    wide: { pos: [-12, 7.5, 50], look: [1, 6, 6], fov: 50 },
    drone: { pos: [0, 9, 48], look: [0, 6, 4], fov: 56 },
    stage: { pos: [0, 3.4, -7.4], look: [0, 6.4, 20], fov: 80 },
  },
  mirror: { y: 0, rect: [-HALF, BACK, HALF, D], wet: 0.15 },
  ground: 'floor', room: { half: HALF, height: H, back: BACK, front: D, style: 'plain', wall: [0.004, 0.0025, 0.002], brick: true }, grade: [1.25, 1, 1], aged: true,
  haze: 0.085, fog: 0.004, bounds: [-HALF - 4, -14, HALF + 4, D + 4], walk: [-HALF + 0.6, BACK + 0.6, HALF - 0.6, D - 0.3],
  solid: [-1, 1].flatMap((s) => PIERS.map(([z, r, x]) => ({ x: s * x, z, hx: r, hz: r, sin: 0, cos: 1, bottom: 0, top: TOP }))),
  decor,
  build() {
    const k = new StageKit(), rest = LOOKS.set[LOOKS.rest].lamps;
    k.add('deck', 'deck', [0, 0.25, -4.6], { s: [11, 0.5, 6] });
    k.add('booth', 'booth', [0, 0.5, -3.6], { s: [0.9, 1, 1] });
    const put = (kind: 'beam' | 'wash', group: string, p: Vec3, s: number) => { const it = k.add(kind, group, [s * p[0], p[1], p[2]], { content: 'mirror' }); it.aim = aim(rest[it.id]?.dir ?? [0, -1, 0.01]); };
    for (let i = 0; i < ROW.n; i++) { const it = k.add('beam', 'row', [lampX(i), ROW.y, ROW.z], { content: 'mirror', s: [0.27, 1, 1] }); it.aim = aim(rest[it.id].dir); }
    for (const h of Object.values(HEADS)) for (const s of [-1, 1]) put('beam', h.group, h.p, s);
    for (const w of Object.values(WASHES)) for (const s of [-1, 1]) put('wash', 'glow', w.p, s);
    for (const [name, l] of Object.entries(LASERS)) for (const s of [-1, 1]) k.add('laser', name, [s * l.p[0], l.p[1], l.p[2]], { aim: [0, 20], color: WHITE, content: 'mirror' });
    k.mirror((s) => {
      k.add('strobe', 'strobes', [s * 4.4, 8.6, -3], { r: [12, 0, 0] });
      k.add('strobe', 'strobes', [s * (PIER - 1.1), 9.4, 17.5], { r: [0, s * -90, 0] });
      k.add('blinder', 'blinders', [s * 5.6, 8.4, -3]);
      k.add('flame', 'flames', [s * 5, 0.5, -2.2], { s: [0.6, 1, 1] });
      k.add('co2', 'co2', [s * 4.2, 0.5, -1.9], { r: [18, 0, s * 8] });
      k.add('spark', 'sparks', [s * 3, 0.5, -1.9], { s: [0.6, 1, 1] });
      k.add('confetti', 'confetti', [s * 7.6, 0, 1.4], { r: [26, 0, s * 14] });
    });
    k.add('firework', 'fireworks', [0, 0.5, -7], { s: [0.3, 1, 1] });
    return { id: 'works', items: k.items };
  },
};
