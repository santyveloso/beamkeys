/** "8 Ball": an open-air stage at sunset. Ribbons of cloth fan out from behind the desk over the crowd, hung from winches on the truss grid, and the keys drive the swell. Built after reference photos supplied by the project owner. */
import * as THREE from 'three';
import type { V3 } from '../core/cloth';
import { hash } from '../core/math';
import type { Vec3 } from '../core/types';
import { FINISH } from '../render/builder';
import type { Drape, FabricPlan } from '../render/fabric';
import { DOORS } from './doors';
import { bulbs, fence, stall } from './grounds';
import type { Decor, Venue } from './index';
import { FLOOR, StageKit } from './kit';

const DECK = 2, TOP = 17.2, OUT = 23, NEAR = 3, FAR = 47, COUNT = 20, COLS = 66, ROWS = 7, DROP = 2.7;
/** Cross wires between the long trusses; every cable ends on one. */
const WIRES = 11, wireZ = (i: number) => NEAR + 1.4 + (i * (FAR - NEAR - 2.8)) / (WIRES - 1);
/** Ambience colours, in the order of the photo: warm at the sides, cold in the middle. */
const TINTS = [1, 1, 0, 0, 5, 5, 3, 3, 6, 6];

const drapes: Drape[] = Array.from({ length: COUNT }, (_, i) => {
  const s = (i + 0.5) / COUNT * 2 - 1, side = Math.min(i, COUNT - 1 - i), low = i % 2;
  const path = (u: number): V3 => [s * (13.5 + 9 * u + 1.2 * u * u) + Math.sin(u * 5 + i * 2.1) * 0.5, 13 + low * 1.1 - 0.5 * u, NEAR + u * (FAR - NEAR)];
  return {
    cols: COLS, rows: ROWS, slack: 1.05, weight: 1.15, tint: (TINTS[side] + 0.5) / 7, led: 1, row: side * (i < COUNT / 2 ? 1 : 1) + low * 0.9, fine: [5, 3], gather: [0.032, 0.27], opacity: 0.8,
    at: (c, r) => { const p = path(c / (COLS - 1)); return [p[0], p[1] - (r / (ROWS - 1)) * DROP, p[2]]; }, pinned: (_c, r) => r === 0,
    cables: Array.from({ length: WIRES }, (_, k) => { const u = (wireZ(k) - NEAR) / (FAR - NEAR), p = path(u); return { col: Math.round(u * (COLS - 1)), to: [p[0], TOP - 0.25, p[2]] as V3 }; }),
  };
});
const fabric: FabricPlan = { drapes, centre: [0, -2], wind: 1 };

const DARK = { c: 0.012, rough: 0.95, metal: 0 }, CANVAS = { c: [0.2, 0.17, 0.13] as Vec3, rough: 6.88, metal: 0 };
const BALLS: [number, number, string, string][] = [[-12.4, 8.6, '#a06be8', '8'], [-7.7, 10.2, '#4fb4f5', '✦'], [-2.9, 10.7, '#5fd23f', '3'], [2.9, 10.7, '#d3142c', '1'], [7.7, 10.2, '#ef1f2d', '7'], [12.4, 8.6, '#ff9a5e', '5']];

function decor(d: Decor) {
  const { b, glow, ball, lamp } = d;
  fence(d, [[-42, 6], [-42, 62.4], [42, 62.4], [42, 6]], DOORS.eightball);
  stall(d, -31, 59.5, 180, [0.4, 0.07, 0.05], 'BAR', false); stall(d, 31, 59.5, 180, [0.05, 0.14, 0.24], 'ICE CREAM', false);
  for (const s of [-1, 1]) bulbs(d, [s * 3.1, 3.9, 60], [s * 3.1, 3.6, 55], 7, 0.4);
  lamp([0, DECK + 3.4, 0.4], [16, 11, 8], 2.5);
  // Stage house: black drapes, pitched roof.
  b.add(new THREE.BoxGeometry(38, 17, 0.3), DARK, [0, 8.5, -13]);
  for (const s of [-1, 1]) {
    b.add(new THREE.BoxGeometry(0.3, 16, 14), DARK, [s * 18.8, 8, -6]);
    const w = Math.hypot(19.4, 4.4), a = Math.atan2(4.4, 19.4);
    b.add(new THREE.BoxGeometry(w, 0.25, 15.5), DARK, [s * 9.6, 18.6, -5.8], [0, 0, -s * a]);
    // Pleats in the drape, and the canvas wings beside it.
    for (let z = -12; z < 1; z += 0.7) b.add(new THREE.CylinderGeometry(0.16, 0.16, 16, 7, 1, true), DARK, [s * 18.55, 8, z]);
    b.add(new THREE.BoxGeometry(11, 0.2, 13), CANVAS, [s * 24.4, 5.3, -6.4], [0, 0, -s * 0.24]).add(new THREE.BoxGeometry(10.4, 4.2, 0.2), DARK, [s * 24.2, 2.1, 0]);
  }
  for (let x = -18; x < 18; x += 0.75) b.add(new THREE.CylinderGeometry(0.17, 0.17, 17, 7, 1, true), DARK, [x, 8.5, -12.75]);
  const gable = new THREE.Shape(); gable.moveTo(-19.2, 0).lineTo(19.2, 0).lineTo(0, 4.4).closePath();
  b.add(new THREE.ExtrudeGeometry(gable, { depth: 0.2, bevelEnabled: false }), DARK, [0, 16.5, 1.4]);
  // Wires, and a motor where each cable lands.
  for (let i = 0; i < WIRES; i++) b.tube([-OUT, TOP - 0.2, wireZ(i)], [OUT, TOP - 0.2, wireZ(i)], 0.018, FINISH.darkAlu, 5);
  for (const d of drapes) for (const c of d.cables ?? []) b.box(0.2, 0.3, 0.2, FINISH.black, [c.to[0], c.to[1] - 0.02, c.to[2]]).add(new THREE.CylinderGeometry(0.07, 0.07, 0.24, 9).rotateZ(Math.PI / 2), FINISH.steel, [c.to[0], c.to[1] - 0.2, c.to[2]]);
  for (const [x, y, c, t] of BALLS) { ball([x, y, -1.8], 2.05, c, t, 1); b.tube([x, y + 2, -1.8], [x, 17.4, -1.8], 0.025, FINISH.darkAlu); const k = new THREE.Color(c); lamp([x, y - 0.6, 0.6], [k.r * 9, k.g * 9, k.b * 9], 2); }
  for (const [x, z] of FLAGS) b.tube([x, 0, z], [x, 8.8, z], 0.05, FINISH.alu, 7);
  // Wooded hills on the horizon.
  for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2, r = 330 + 40 * hash(i, 21); b.add(new THREE.IcosahedronGeometry(1, 2), { c: [0.05, 0.055, 0.04], rough: 1, metal: 0 }, [Math.cos(a) * r, -6, Math.sin(a) * r], [0, i, 0], [44, 14 + 16 * hash(i, 22), 40]); }
  // Trees, tents, flags and lights of the rest of the festival.
  for (let i = 0; i < 210; i++) {
    const a = -0.5 + (i / 210) * 4.14, r = 74 + 46 * hash(i, 2), x = Math.cos(a) * r, z = 14 - Math.sin(a) * r, h = 6 + 6 * hash(i, 3), k = 0.6 + 0.7 * hash(i, 4);
    b.tube([x, 0, z], [x, h * 0.6, z], 0.35, { c: [0.035, 0.024, 0.016], rough: 1, metal: 0 }, 5);
    for (let j = 0; j < 4; j++) b.add(new THREE.IcosahedronGeometry(h * (0.24 + 0.12 * hash(i * 5 + j, 5)), 1), { c: [0.07 * k, 0.085 * k, 0.035 * k], rough: 1, metal: 0 }, [x + (hash(i * 5 + j, 6) - 0.5) * h * 0.55, h * (0.55 + 0.32 * hash(i * 5 + j, 7)), z + (hash(i * 5 + j, 8) - 0.5) * h * 0.55], [i, j, 0]);
  }
  for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1, x = s * (47 + 15 * hash(i, 11)), z = -14 + i * 5.2, w = 3 + 3 * hash(i, 12); b.add(new THREE.ConeGeometry(w, 2.4, 4), { c: i % 5 === 1 ? [0.35, 0.05, 0.05] : [0.5, 0.47, 0.42], rough: 0.8, metal: 0 }, [x, 3.7, z], [0, Math.PI / 4, 0]).add(new THREE.BoxGeometry(w * 1.3, 2.5, w * 1.3), { c: [0.42, 0.39, 0.35], rough: 0.85, metal: 0 }, [x, 1.25, z]); for (let j = 0; j < 5; j++) glow([x - s * w * 0.68, 2.3, z - w * 0.55 + j * w * 0.28], [0.1, 0.1, 0.1], 0, [5, 3, 1.2]); }
}
/** Flags beside the field: cloth too, so they show which way the wind blows. */
const FLAGS: [number, number, V3][] = [[-37, 9, [0.75, 0.2, 0.08]], [-38, 24, [0.85, 0.55, 0.05]], [-37, 39, [0.35, 0.08, 0.5]], [37, 9, [0.3, 0.08, 0.5]], [38, 24, [0.85, 0.5, 0.05]], [37, 39, [0.7, 0.1, 0.12]]];
for (const [x, z, dye] of FLAGS) drapes.push({ cols: 7, rows: 9, slack: 1.02, weight: 0.8, dye, opacity: 0.95, fine: [2, 2], gather: [0.02, 0.6], at: (c, r) => [x + c * 0.27, 8.6 - r * 0.5, z], pinned: (c) => c === 0 });

export const eightball: Venue = {
  id: 'eightball', en: '8 Ball', pt: '8 Ball',
  rig: { cx: 0, cy: 11, cz: 2, floor: DECK, halfWidth: 22, rest: 0.22, top: 17 },
  crowd: [{ x0: -33, x1: 33, z0: 6.4, z1: 60, gap: 0.82, y: 0 }, { x0: -13.5, x1: 13.5, z0: -9, z1: -6, gap: 0.72, y: DECK }],
  cameras: {
    crowd: { pos: [-1.5, 3.1, 33], look: [0.4, 9.4, -4], fov: 72 }, wide: { pos: [-25, 7.6, 40], look: [1, 9, -1], fov: 66 },
    drone: { pos: [-19, 31, 67], look: [2, 7.5, 6], fov: 46 }, stage: { pos: [0.5, DECK + 2.7, -5.9], look: [0, 6.4, 12], fov: 88 },
  },
  mirror: { y: DECK, rect: [-18, -12.8, 18, 3], wet: 0.1 },
  ground: 'field', soil: [0.11, 0.09, 0.05], room: null, sky: 'dusk', bounce: 1.15, floorRough: 5.4, haze: 0.012, fog: 0.0016, bounds: [-62, -34, 62, 68], walk: [-40, 5.6, 40, 62],
  outside: (x, z) => (Math.abs(x) < 1.6 && z > 55) || (Math.abs(Math.abs(x) - 31) < 3 && z > 56.5),
  solid: [-31, 31].map((x) => ({ x, z: 59.5, hx: 2.2, hz: 1.3, sin: 0, cos: 1, bottom: 0, top: 3 })),
  fabric, decor,
  build() {
    const k = new StageKit();
    k.add('deck', 'deck', [0, DECK / 2, -4.9], { s: [36.6, DECK, 15.8] });
    k.add('booth', 'booth', [0, DECK, -1.6], { s: [1.2, 1, 1] });
    k.add('screen', 'screens', [0, DECK + 0.62, -0.9], { s: [9, 1.24, 0.08], content: 'show' });
    k.add('screen', 'screens', [0, 6.1, -11.6], { s: [23, 6, 0.12], content: 'show' });
    k.add('barrier', 'barrier', [0, DECK, -4.9], { s: [27, 1, 1] });
    k.add('barrier', 'barrier', [0, 0, 5.2], { s: [58, 1, 1] });
    k.truss('roof', [-18, 16.4, 0.9], [18, 16.4, 0.9], { width: 0.7 });
    k.truss('roof', [-18, 15.4, -7], [18, 15.4, -7], { width: 0.6 });
    const cross = k.truss('grid', [-OUT - 1, TOP, FAR], [OUT + 1, TOP, FAR], { width: 0.75 });
    k.hang('beam', 'front', cross, 12, (p) => [p.x * -1.4 + 180, -32], { from: 0.05, to: 0.95 });
    k.truss('grid', [-OUT - 1, TOP, 1.8], [OUT + 1, TOP, 1.8], { width: 0.75 });
    const mid = k.truss('grid', [0, TOP + 0.1, 1.8], [0, TOP + 0.1, FAR], { width: 0.75 });
    k.hang('beam', 'middle', mid, 8, (_p, t) => [t > 0.5 ? 180 : 0, -58], { from: 0.1, to: 0.94 });
    k.mirror((s) => {
      const long = k.truss('grid', [s * OUT, TOP, 1.8], [s * OUT, TOP, FAR], { width: 0.75 });
      k.hang('beam', 'sides', long, 10, (p) => [s * -90 + (p.z - 24) * s * -1.2, -26], { from: 0.05, to: 0.95 });
      for (const [x, z, h] of [[OUT, 1.8, 19], [OUT, FAR, 19], [OUT, 24.5, 19], [29.5, 1.8, 17.5], [17.6, 1.8, 17]]) k.truss('towers', [s * x, 0, z], [s * x, h, z], { width: 0.9 });
      k.truss('grid', [s * OUT, 15.6, 1.8], [s * 30.4, 15.6, 1.8], { width: 0.6 });
      k.add('speaker', 'pa', [s * 20.4, 15, 3.2], { s: [16, 1, 1], content: 'array', r: [0, s * 6, 0] });
      k.add('speaker', 'pa', [s * 27, 14.2, 3], { s: [13, 1, 1], content: 'array', r: [0, s * 26, 0] });
      for (let i = 0; i < 3; i++) k.add('speaker', 'pa', [s * (11 + i * 2.6), 0, 4], { s: [1, 2, 1], content: 'sub' });
      for (let i = 0; i < 4; i++) k.add('wash', 'washes', [s * (2 + i * 4.4), 15.9, 0.9], { aim: [s * 10, -52] }).color = '#ffb070';
      for (let i = 0; i < 4; i++) k.add('spot', 'back', [s * (2.4 + i * 4.2), 15, -7], { aim: [s * (4 + i * 5), -18] });
      for (let i = 0; i < 5; i++) k.add('beam', 'floor', [s * (6.4 + i * 2.5), DECK, 2], { r: FLOOR, aim: [s * (6 + i * 9), 38] });
      for (let i = 0; i < 3; i++) k.add('strobe', 'strobes', [s * (13.2 + (i % 2) * 2), 5 + i * 2.6, -11.8]);
      k.add('blinder', 'blinders', [s * 4, 15.7, 1.4], { aim: [0, -20] }); k.add('blinder', 'blinders', [s * 13, 15.7, 1.4], { aim: [0, -20] });
      k.add('laser', 'lasers', [s * 7.5, DECK + 0.4, -4.4], { aim: [0, 9] }); k.add('laser', 'lasers', [s * 16, 13.6, -3], { aim: [s * -8, -5] });
      for (let i = 0; i < 3; i++) k.add('flame', 'flames', [s * (7.5 + i * 4), DECK, 1.6], { s: [0.8, 1, 1] });
      for (let i = 0; i < 2; i++) k.add('co2', 'co2', [s * (6 + i * 6), DECK, 2.4], { r: [24, 0, s * 10] });
      for (let i = 0; i < 3; i++) k.add('spark', 'sparks', [s * (6.8 + i * 4.4), DECK, 2.2], { s: [0.8, 1, 1] });
      k.add('confetti', 'confetti', [s * 17.4, DECK, 2], { r: [30, 0, s * -10] });
      k.add('firework', 'fireworks', [s * 16, 0, -28]);
    });
    k.add('deck', 'foh', [0, 0.2, 52], { s: [7, 0.4, 4.6] });
    k.add('barrier', 'foh', [0, 0, 48.6], { s: [9, 1, 1] });
    return { id: 'eightball', items: k.items };
  },
};
