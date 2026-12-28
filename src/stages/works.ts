/** "The Works": an old railway workshop with one bar of lamps over the crowd. The whole show is that bar changing its mind. Built after reference frames supplied by the project owner. */
import * as THREE from 'three';
import type { Bar } from '../core/bar';
import { FINISH } from '../render/builder';
import type { Vec3 } from '../core/types';
import type { Decor, Venue } from './index';
import { FLOOR, StageKit } from './kit';

/** The room: width, height, and depth from the front of the stage (z = 0) to the back wall. */
const W = 36, H = 16, D = 64, HALF = W / 2, BACK = -10;
export const LAMPS = 24;
export const BAR: Bar & { y: number; z: number } = {
  group: 'bar', half: 0.225 * W, y: 0.6 * H, z: 0.45 * D,
  line: { half: 0.05 * W, y: 0.35 * H, z: 0 },
  fan: { spread: 70, radius: 10, ahead: 24 }, hold: 0.8, away: 26,
};
/** Iron columns down both sides, the way they stood between the tracks. */
const COLUMN = 13.2, COLUMNS = [2, 13, 24, 35, 46, 57];
const AMBER = '#ff8a1e', RED = '#ff1408', WHITE = '#ffffff';

function decor({ b, lamp }: Decor) {
  const iron = { c: 0.05, rough: 0.55, metal: 0.5 }, sheet = { c: 0.16, rough: 0.5, metal: 0.55 }, brick = { c: [0.12, 0.062, 0.046] as Vec3, rough: 2.84, metal: 0, course: (_: number, y: number) => y };
  for (const s of [-1, 1]) {
    for (const z of COLUMNS) {
      // Two rolled beams back to back, laced together, on a concrete foot; the crane rail lies on top.
      for (const d of [-0.34, 0.34]) { b.box(0.62, H - 2.4, 0.07, iron, [s * COLUMN, (H - 2.4) / 2, z + d]); for (const e of [-0.28, 0.28]) b.box(0.07, H - 2.4, 0.2, iron, [s * COLUMN + e, (H - 2.4) / 2, z + d]); }
      for (let y = 1; y < H - 3; y += 1.15) for (const e of [-0.3, 0.3]) b.tube([s * COLUMN + e, y, z - 0.34], [s * COLUMN + e, y + 1.1, z + 0.34], 0.03, iron, 5);
      b.box(1.3, 0.7, 1.3, { c: 0.11, rough: 6.72, metal: 0 }, [s * COLUMN, 0.35, z], undefined, 0.04);
      b.box(0.5, 0.5, 0.9, iron, [s * COLUMN, H - 2.2, z]);
      b.box(HALF - COLUMN, 0.3, 0.3, iron, [s * (HALF + COLUMN) / 2, H - 2.6, z]);
      b.box(0.5, H, 0.9, brick, [s * (HALF - 0.2), H / 2, z]);
    }
    for (const y of [H - 2.45, H - 1.75]) b.box(0.55, 0.08, D - BACK - 0.4, iron, [s * COLUMN, y, (D + BACK) / 2]);
    b.box(0.07, 0.7, D - BACK - 0.4, iron, [s * COLUMN, H - 2.1, (D + BACK) / 2]);
  }
  // Roof trusses.
  for (const z of COLUMNS) {
    b.box(W, 0.22, 0.26, iron, [0, H - 0.15, z]).box(W, 0.18, 0.24, iron, [0, H - 1.6, z]);
    for (let x = -HALF; x < HALF - 1; x += 3) b.tube([x, H - 1.6, z], [x + 1.5, H - 0.2, z], 0.05, iron).tube([x + 1.5, H - 0.2, z], [x + 3, H - 1.6, z], 0.05, iron);
  }
  // Roller door behind the desk: slats, rails and the drum it winds on.
  for (let y = 0.1; y < 9; y += 0.2) b.add(new THREE.CylinderGeometry(0.1, 0.1, 15, 6, 1, true).rotateZ(Math.PI / 2), sheet, [0, y, BACK + 0.26], [0, 0, 0], [1, 1, 0.8]);
  for (const s of [-1, 1]) b.box(0.4, 9.4, 0.5, iron, [s * 7.7, 4.7, BACK + 0.3]);
  b.tube([-7.9, 9.5, BACK + 0.6], [7.9, 9.5, BACK + 0.6], 0.5, iron, 18);
  // What carries the bar: a slim box on four wires. The lamps are holes in its underside.
  b.box(BAR.half * 2 + 0.9, 0.16, 0.2, FINISH.black, [0, BAR.y + 0.17, BAR.z]);
  for (const x of [-1, -0.36, 0.36, 1]) b.tube([x * BAR.half, BAR.y + 0.2, BAR.z], [x * BAR.half, H, BAR.z], 0.012, FINISH.steel, 5);
  // Pipes for the two lamps of the X, from the crane rail inwards.
  for (const s of [-1, 1]) b.tube([s * COLUMN, H - 2.45, X.z], [s * (X.x - 0.4), H - 2.45, X.z], 0.06, FINISH.darkAlu, 10);
  lamp([0, 2.4, D - 1.4], [1.1, 0.42, 0.12], 0.6);
}
/** Where the two white beams leave from; they meet on the middle line at half the height of the room, just in front of the bar. */
const X = { x: 11.6, y: H - 2.5, z: BAR.z + 4 };
const DEGREES = 180 / Math.PI;
/** The V on the stage: three pairs of tubes, and one upright on each side of the desk. */
const V: [number, number, number, number, number][] = [[2.6, 3, 5.4, 7.6, -7.4], [3.9, 2.8, 6.7, 7.2, -6.6], [5.2, 2.6, 8, 6.8, -5.8]];
const tubes: Venue['tubes'] = [-1, 1].flatMap((s) => [...V.map(([x0, y0, x1, y1, z], i) => ({ a: [s * x0, y0, z] as Vec3, b: [s * x1, y1, z] as Vec3, t: i * 0.06, gain: 9 })), { a: [s * 1.9, 1.5, -5.2] as Vec3, b: [s * 1.9, 4.9, -5.2] as Vec3, t: 0.2, gain: 9 }]);

export const works: Venue = {
  id: 'works', en: 'The Works', pt: 'The Works',
  rig: {
    cx: 0, cy: 8, cz: 2, floor: 1.4, halfWidth: 14, rest: 0.16, top: H, bar: BAR,
    hold: { x: 0.62, door: 0.8, glow: 0.24, columns: 0.42, aisles: 1 }, still: ['x', 'door', 'glow', 'columns', 'aisles', 'sides'], solo: { breathe: ['bar'], cross: ['x'] },
    fans: { low: { beams: 7, spread: 9, lean: 14 }, mid: { beams: 7, spread: 15, lean: -38 } },
  },
  layers: [
    { id: 'x', en: 'White X', pt: 'X branco', groups: ['x'] },
    { id: 'lasers', en: 'Side lasers', pt: 'Lasers laterais', groups: ['low', 'mid'] },
    { id: 'stage', en: 'Stage', pt: 'Palco', groups: ['door', 'glow', 'strips'] },
    { id: 'room', en: 'Room', pt: 'Sala', groups: ['columns', 'aisles'] },
  ],
  tubes,
  crowd: [{ x0: -11.8, x1: 11.8, z0: 4.4, z1: 56, gap: 0.86, y: 0 }],
  cameras: {
    crowd: { pos: [0, 4.1, 55], look: [0, 8.6, 0], fov: 58, dolly: 9 },
    wide: { pos: [-11, 9.5, 58], look: [1.5, 5.6, 8], fov: 64 },
    drone: { pos: [0, 10, 52], look: [0, 6, 4], fov: 66 },
    stage: { pos: [0, 3.4, -8.6], look: [0, 6.4, 20], fov: 80 },
  },
  mirror: { y: 0, rect: [-HALF, BACK, HALF, D], wet: 0.5 },
  ground: 'floor', room: { half: HALF, height: H, back: BACK, front: D, style: 'plain', wall: [0.1, 0.05, 0.038], brick: true }, bounce: 1.2, aged: true,
  haze: 0.05, fog: 0.007, bounds: [-22, -14, 22, 68], walk: [-HALF + 0.6, BACK + 0.6, HALF - 0.6, D - 0.3],
  solid: [...[-1, 1].flatMap((s) => COLUMNS.map((z) => ({ x: s * COLUMN, z, hx: 0.65, hz: 0.65, sin: 0, cos: 1, bottom: 0, top: H })))],
  decor,
  build() {
    const k = new StageKit();
    k.add('deck', 'deck', [0, 0.7, -5], { s: [17, 1.4, 7] });
    k.add('booth', 'booth', [0, 1.4, -4], { s: [0.9, 1, 1] });
    for (let i = 0; i < LAMPS; i++) k.add('beam', 'bar', [((i + 0.5) / LAMPS * 2 - 1) * BAR.half * (LAMPS / (LAMPS - 1)), BAR.y, BAR.z], { content: 'mirror', aim: [180, -8], s: [0.27, 1, 1] });
    // A row of washes over the stage paints the roller door, red and amber in turn.
    k.truss('truss', [-8, 9.2, -5], [8, 9.2, -5], { width: 0.34 });
    for (const s of [-1, 1]) for (const z of [-5]) k.truss('truss', [s * 8, 9.2, z], [s * 8, H, z], { width: 0.12 });
    k.mirror((s) => {
      for (let i = 0; i < 4; i++) k.add('wash', 'door', [s * (1 + i * 2), 8.95, -5], { aim: [180, -38], color: i % 2 ? AMBER : RED });
      k.add('wash', 'glow', [s * 6.9, 8.95, -5], { aim: [s * -16, -9], color: RED });
      k.add('beam', 'x', [s * X.x, X.y, X.z], { aim: [s * -90, -Math.atan2(X.y - H / 2, X.x) * DEGREES], color: WHITE, s: [2.6, 1, 1] });
      // The far ones cross low over the stage to the other side; the near ones climb away from it.
      k.add('laser', 'low', [s * 0.44 * W, 2, 3], { aim: [s * -44, 11], color: WHITE });
      k.add('laser', 'mid', [s * 0.17 * W, 3, 0.4], { aim: [s * 30, 27], color: WHITE });
      for (const z of COLUMNS) k.add('wash', 'columns', [s * (COLUMN - 1), 0.05, z + 0.9], { r: FLOOR, aim: [s * 128, 66], color: AMBER });
      for (const z of [7.5, 18.5, 29.5, 40.5]) k.add('wash', 'aisles', [s * 14.4, 0.05, z], { r: FLOOR, aim: [s * 90, 50], color: RED });
      for (let i = 0; i < 4; i++) k.add('beam', 'heads', [s * (3 + i * 1.6), 8.95, -4.7], { aim: [s * (8 + i * 9), -14] , color: WHITE });
      for (let i = 0; i < 3; i++) k.add('beam', 'floor', [s * (3.6 + i * 1.9), 1.4, -7.8], { r: FLOOR, aim: [s * (10 + i * 14), 34] });
      for (const z of [13, 35]) k.add('beam', 'sides', [s * (COLUMN - 0.55), 6.4, z], { aim: [s * -128, -26], color: WHITE });
      k.add('strobe', 'strobes', [s * 6.6, 8.6, -4.6], { r: [12, 0, 0] });
      k.add('strobe', 'strobes', [s * COLUMN, 9.4, 23.4], { r: [0, s * -90, 0] });
      k.add('blinder', 'blinders', [s * 4.6, 8.4, -4.6]);
      k.add('flame', 'flames', [s * 7.4, 1.4, -2.2], { s: [0.6, 1, 1] });
      k.add('co2', 'co2', [s * 5, 1.4, -1.9], { r: [18, 0, s * 8] });
      k.add('spark', 'sparks', [s * 3.4, 1.4, -1.9], { s: [0.6, 1, 1] });
      k.add('confetti', 'confetti', [s * 9.6, 0, 1.4], { r: [26, 0, s * 14] });
      k.add('speaker', 'pa', [s * 10.2, 0, -2.4], { s: [1, 5, 1], content: 'sub', r: [0, s * -8, 0] });
    });
    k.add('firework', 'fireworks', [0, 1.4, -8], { s: [0.3, 1, 1] });
    return { id: 'works', items: k.items };
  },
};
