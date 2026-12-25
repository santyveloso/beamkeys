/**
 * "Salt Lake": a finger of water over white salt, at the end of the day. A curved wall of mirrors stands in the middle of it
 * and doubles the people, the sky and the light. Built after a concept image supplied by the project owner.
 */
import * as THREE from 'three';
import { hash } from '../core/math';
import type { Vec3 } from '../core/types';
import { FINISH } from '../render/builder';
import type { Decor, Venue } from './index';
import { FLOOR, StageKit } from './kit';

export const HALF = 21;
const DECK = 0.8, TALL = 11.6, BACK = -13, DEEP = 6, COLS = 22;
/** Foot of the mirror: a shallow bow, open towards the audience. */
export const foot = (u: number): [number, number] => [u * HALF, BACK + DEEP * u * u];
const HULL = { c: [0.1, 0.1, 0.105] as Vec3, rough: 0.5, metal: 0.6 }, WHITE = { c: [0.46, 0.43, 0.42] as Vec3, rough: 11.55, metal: 0 };

function decor({ b, line, lamp }: Decor) {
  for (let i = 0; i < COLS; i++) {
    // Steel frame at the back, a warm line of light along the foot.
    const [x, z] = foot((i / COLS) * 2 - 1), [x2, z2] = foot(((i + 1) / COLS) * 2 - 1), a = Math.atan2(-(z2 - z), x2 - x), w = Math.hypot(x2 - x, z2 - z), mx = (x + x2) / 2, mz = (z + z2) / 2, nx = Math.sin(a), nz = Math.cos(a);
    b.add(new THREE.BoxGeometry(w * 1.01, TALL, 0.3), HULL, [mx - nx * 0.2, TALL / 2 + 0.25, mz - nz * 0.2], [0, a, 0]);
    b.box(w * 1.02, 0.34, 0.9, FINISH.black, [mx + nx * 0.1, 0.17, mz + nz * 0.1], [0, a, 0]);
    line([x + nx * 0.5, 0.4, z + nz * 0.5], [x2 + nx * 0.5, 0.4, z2 + nz * 0.5], 0.07, [7, 3.6, 1.1]);
    if (i % 4 === 2) { lamp([mx + nx * 1.1, 0.7, mz + nz * 1.1], [6, 3.2, 1.1], 0.8); b.tube([mx - nx * 0.4, TALL * 0.8, mz - nz * 0.4], [mx - nx * 5, 0, mz - nz * 5], 0.09, HULL, 6); }
  }
  for (const s of [-1, 1]) { const [x, z] = foot(s); b.box(0.35, TALL + 0.1, 0.7, { c: 0.5, rough: 0.28, metal: 1 }, [x + s * 0.12, TALL / 2 + 0.25, z], [0, -s * 0.6, 0]); }
  // Low black slabs that seem to float on the water, and a desk like a folded sheet of salt.
  b.box(16, 0.24, 3, { c: 0.03, rough: 0.35, metal: 0.2 }, [0, 0.14, -8.6]).box(24, 0.16, 2, { c: 0.03, rough: 0.35, metal: 0.2 }, [0, 0.09, -11]);
  const s = new THREE.Shape(); s.moveTo(-4.3, 1.02).lineTo(4.3, 1.02).lineTo(4.1, 0.74).quadraticCurveTo(1.7, 0.6, 1.25, 0).lineTo(-1.25, 0).quadraticCurveTo(-1.7, 0.6, -4.1, 0.74).closePath();
  b.add(new THREE.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }), WHITE, [0, DECK, -4.35]);
  lamp([0, 2.6, -3.4], [3, 2, 1.6], 1);
  // Mountains on the far shore, and the hexagons that salt draws when it dries.
  for (let i = 0; i < 90; i++) { const a = (i / 90) * Math.PI * 2, r = 400 + 30 * hash(i, 1); b.add(new THREE.ConeGeometry(34 + 30 * hash(i, 2), 7 + 11 * hash(i, 3) ** 2, 7), { c: [0.09, 0.07, 0.1], rough: 1, metal: 0 }, [Math.cos(a) * r, 2, Math.sin(a) * r], [0, i, 0]); }
  // Small lamps on stakes: the water gets deeper behind them.
  for (let i = 0; i < 9; i++) for (const q of [-1, 1]) { const z = 3 + i * 7; b.tube([q * 39, 0, z], [q * 39, 0.8, z], 0.03, FINISH.darkAlu, 6); line([q * 39, 0.7, z], [q * 39, 0.86, z], 0.1, [8, 4.4, 1.8]); }
  // A causeway of planks leads back to the shore, between two rows of small lanterns.
  for (let z = 34; z < 66; z += 0.42) b.box(2.5, 0.05, 0.36, { c: [0.24 + 0.08 * hash(z, 4), 0.19, 0.16], rough: 3.82, metal: 0 }, [0.05 * Math.sin(z * 9), 0.1, z], [0, 0.02 * Math.sin(z * 5), 0], 0);
  for (let i = 0; i < 6; i++) for (const q of [-1, 1]) { const z = 35 + i * 5; b.tube([q * 1.5, 0, z], [q * 1.5, 0.9, z], 0.03, FINISH.darkAlu, 6); line([q * 1.5, 0.72, z], [q * 1.5, 0.9, z], 0.09, [9, 5, 2]); if (i % 2 === 0 && q > 0) lamp([0, 1, z], [3.4, 1.9, 0.8], 0.6); }
}

/** One flat panel per column and row, each turned towards the audience by the curve. */
function wall(): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], ROWS = 5;
  for (let i = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) {
    const [x, z] = foot((i / COLS) * 2 - 1), [x2, z2] = foot(((i + 1) / COLS) * 2 - 1), y = 0.45 + (j / ROWS) * (TALL - 0.2), y2 = 0.45 + ((j + 1) / ROWS) * (TALL - 0.2), w = Math.hypot(x2 - x, z2 - z);
    // No two panels hang perfectly straight.
    const a = Math.atan2(-(z2 - z), x2 - x) + (hash(i * 7 + j, 1) - 0.5) * 0.008, e = (hash(i * 7 + j, 2) - 0.5) * 0.006, o = pos.length / 3;
    pos.push(x, y, z, x2, y, z2, x2, y2, z2, x, y2, z); uv.push(0, 0, w, 0, w, y2 - y, 0, y2 - y);
    for (let k = 0; k < 4; k++) nor.push(Math.sin(a), e, Math.cos(a));
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

export const wallSolids = Array.from({ length: COLS }, (_, i) => { const [x, z] = foot(((i + 0.5) / COLS) * 2 - 1), u = ((i + 0.5) / COLS) * 2 - 1, a = Math.atan2(-2 * DEEP * u, HALF); return { x, z, hx: 1.1, hz: 0.6, sin: Math.sin(a), cos: Math.cos(a), bottom: 0, top: TALL }; });

export const salt: Venue = {
  id: 'salt', en: 'Salt Lake', pt: 'Lago de Sal',
  rig: { cx: 0, cy: 6, cz: -6, floor: DECK, halfWidth: 20, rest: 0.08, top: 12 },
  crowd: [{ x0: -10, x1: 10, z0: 2.4, z1: 10, gap: 1.3, y: 0, face: [0, -5] }, { x0: -21, x1: 21, z0: 1, z1: 25, gap: 3.1, y: 0, face: [0, -5] }, { x0: -34, x1: 34, z0: 0, z1: 34, gap: 7.5, y: 0, face: [0, -5] }],
  cameras: {
    crowd: { pos: [1.2, 5, 25], look: [0, 4.4, -10], fov: 60 }, wide: { pos: [-15, 4.2, 31], look: [1.5, 5.2, -10], fov: 58 },
    drone: { pos: [0, 9.5, 38], look: [0, 4, -8], fov: 52 }, stage: { pos: [1.4, 2.5, -8.4], look: [-1.5, 2.2, 14], fov: 78 },
  },
  mirror: { y: 0, rect: [-420, -420, 420, 420], wet: 1 }, lake: true, mirrorWall: { z: BACK + 1.6, build: wall },
  ground: 'void', sky: 'rose', skyLight: [0.62, 0.42, 0.52], room: null, bounce: 0.85, haze: 0.008, fog: 0.0009, bounds: [-46, -34, 46, 70], walk: [-38, -4.5, 38, 64],
  solid: wallSolids, decor,
  build() {
    const k = new StageKit();
    k.add('deck', 'deck', [0, DECK / 2 + 0.05, -5], { s: [11, DECK - 0.1, 3.8] });
    k.add('booth', 'booth', [0, DECK, -4.9], { s: [1, 1, 1] });
    // Lamps along the foot of the mirror: every beam is seen twice.
    for (let i = 0; i < 24; i++) { const u = ((i + 0.5) / 24) * 2 - 1, [x, z] = foot(u * 0.97); k.add('beam', 'foot', [x, 0.35, z + 0.9], { r: FLOOR, aim: [u * -24, 58 - 12 * Math.abs(u)] }); }
    // And on the rim, looking out over the water.
    for (let i = 0; i < 16; i++) { const u = ((i + 0.5) / 16) * 2 - 1, [x, z] = foot(u * 0.97); k.add('beam', 'rim', [x, TALL + 0.95, z - 0.1], { aim: [u * 30, -16] }); }
    for (let i = 0; i < 10; i++) { const u = ((i + 0.5) / 10) * 2 - 1, [x, z] = foot(u * 0.92); k.add('spot', 'spots', [x, TALL + 0.95, z - 0.1], { aim: [u * -34, -34] }); }
    k.mirror((s) => {
      for (let i = 0; i < 4; i++) { const u = s * (0.16 + i * 0.25), [x, z] = foot(u); k.add('wash', 'washes', [x, 0.4, z + 1.4], { r: FLOOR, aim: [180, 62] }); }
      for (let i = 0; i < 3; i++) { const u = s * (0.25 + i * 0.3), [x, z] = foot(u); k.add('strobe', 'strobes', [x, 0.7, z + 1], { r: [-20, s * -12 * i, 0] }); }
      k.add('blinder', 'blinders', [s * 6.4, 0.7, -5.2], { aim: [s * 6, 6] });
      k.add('laser', 'lasers', [s * 5, 0.75, -6.6], { aim: [s * 4, 7] }); k.add('laser', 'lasers', [s * 15, TALL + 0.8, foot(0.72)[1]], { aim: [s * -10, -4] });
      for (const x of [8, 11.5, 15]) k.add('flame', 'flames', [s * x, 0.15, -4.6 + (x - 8) * 0.3], { s: [0.9, 1, 1] });
      for (const x of [6.8, 13]) k.add('co2', 'co2', [s * x, 0.15, -4.4], { r: [16, 0, s * 8] });
      for (const x of [6.2, 9.6]) k.add('spark', 'sparks', [s * x, 0.15, -4], { s: [0.9, 1, 1] });
      k.add('confetti', 'confetti', [s * 12, 0, -2], { r: [26, 0, s * 10] });
      k.add('firework', 'fireworks', [s * 14, 0, -30]);
      k.add('speaker', 'subs', [s * 8.4, 0.1, -6.8], { s: [1, 3, 1], content: 'sub', r: [0, s * 8, 0] });
    });
    return { id: 'salt', items: k.items };
  },
};
