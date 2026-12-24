/** "Pendulum": a black monolith leans over the crowd above a floor of dark water. Nothing else in the room, and hardly any colour. Concept by Gemini 4 Neon. */
import * as THREE from 'three';
import { HANGS } from '../core/flown';
import type { Vec3 } from '../core/types';
import type { Decor, Venue } from './index';
import { FLOOR, StageKit, eulerOf } from './kit';

const HALF = 20, HEIGHT = 28, SIZE = new THREE.Vector3(24, 5.4, 5.4), AT = new THREE.Vector3(0, 15.2, -2);
const TURN = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(HANGS.left.slice(0, 3) as Vec3)));
/** A point on the block; each coordinate runs from -1 to 1 between opposite faces. */
const on = (x: number, y: number, z: number, out = 1): THREE.Vector3 => new THREE.Vector3((x * SIZE.x) / 2, (y * SIZE.y * out) / 2, (z * SIZE.z * out) / 2).applyQuaternion(TURN).add(AT);
const v = (p: THREE.Vector3): Vec3 => [p.x, p.y, p.z];

/** The lamps are clamped to pipes that stand on short feet, a hand away from the face. */
const PIPE = 1 + 0.12 / (SIZE.y / 2);
/** Shallow grooves across the faces catch the light and give the block its size; the pipes carry the lamps. */
const lines = (): [Vec3, Vec3, number?][] => { const out: [Vec3, Vec3, number?][] = []; for (const y of [-1, 1]) for (const z of [-0.82, 0.82]) { out.push([v(on(-0.99, y * PIPE, z)), v(on(0.99, y * PIPE, z)), 0.028]); for (let i = 0; i <= 12; i++) { const x = (i / 12) * 1.96 - 0.98; out.push([v(on(x, y * 0.995, z)), v(on(x, y * PIPE, z)), 0.04]); } } for (let i = -5; i <= 5; i++) for (const [y, z] of [[1, 0], [-1, 0], [0, -1]]) { const x = i / 5.6; out.push(y ? [v(on(x, y, -0.93, 1.004)), v(on(x, y, 0.93, 1.004))] : [v(on(x, -0.93, z, 1.004)), v(on(x, 0.93, z, 1.004))]); } return out; };

function decor({ b, glow, lamp }: Decor) {
  // Everything that is not on the block stands on something: masts for the strobes, stands on the floor, arms from the walls.
  const steel = { c: 0.06, rough: 0.5, metal: 0.6 };
  for (const s of [-1, 1]) {
    b.tube([s * 17.5, 0, -17.24], [s * 17.5, HEIGHT, -17.24], 0.07, steel, 10).box(0.9, 0.04, 0.9, steel, [s * 17.5, 0.02, -17.24]);
    for (const [x, y, z] of [[5, 1.3, -21.1], [5.4, 0.8, -16.4]]) b.tube([s * x, 0, z], [s * x, y, z], 0.035, steel, 8).box(0.6, 0.03, 0.6, steel, [s * x, 0.015, z]);
    for (const z of [6, -10]) b.tube([s * 18.3, 24, z], [s * HALF, 24, z], 0.034, steel, 8).tube([s * 18.5, 24, z], [s * HALF, 25.3, z], 0.022, steel, 6).box(0.05, 1.7, 0.3, steel, [s * (HALF - 0.03), 24.6, z]);
  }
  // Tall slit you came in through.
  glow([0, 4.5, 23.8], [1.5, 9, 0.04], 0, [0.35, 0.42, 0.5]);
  lamp([0, 4, 22.8], [2, 2.4, 3], 1);
}
export const monolith: Venue = {
  id: 'monolith', en: 'Pendulum', pt: 'Pêndulo',
  rig: { cx: 0, cy: 11, cz: -2, floor: 0.4, halfWidth: 13, rest: 0.42, top: 20 },
  hung: { at: v(AT), groups: ['monolith', 'edges', 'face', 'belly', 'back'], hooks: [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => ({ on: v(on(x * 0.777, 1, z * 0.6, 1.01)), top: [AT.x + x * 0.777 * SIZE.x / 2, HEIGHT - 0.5, AT.z + z * 0.6 * SIZE.z / 2] as Vec3 })), lines },
  // The crowd goes all the way under the block, a touch looser there so the wet floor still shows.
  crowd: [{ x0: -16.5, x1: 16.5, z0: 8.6, z1: 20, gap: 0.86, y: 0 }, { x0: -17, x1: -10.5, z0: -10, z1: 8, gap: 0.9, y: 0, face: [0, 0] }, { x0: 10.5, x1: 17, z0: -10, z1: 8, gap: 0.9, y: 0, face: [0, 0] }, { x0: -10, x1: 10, z0: -10.6, z1: 7.8, gap: 0.95, y: 0 }],
  cameras: { crowd: { pos: [-4, 3, 15.4], look: [0.6, 8.4, -4], fov: 80 }, wide: { pos: [-14, 8.2, 20.5], look: [1.5, 7.6, -5], fov: 74 }, drone: { pos: [4, 18, 22], look: [0, 9.5, -4], fov: 66 }, stage: { pos: [2.4, 2.9, -18.4], look: [-1.5, 8.6, 4], fov: 82 } },
  mirror: { y: 0, rect: [-HALF, -24, HALF, 24], wet: 1.6 },
  ground: 'floor', room: { half: HALF, height: HEIGHT, back: -24, front: 24, style: 'plain', wall: [0.06, 0.066, 0.078], wallRough: 6.74 }, bounce: 1.25, floorRough: 6.2, haze: 0.04, fog: 0.004, bounds: [-24, -28, 24, 28],
  decor,
  build() {
    const k = new StageKit(), down = (x: number, z: number, t: number): [number, number] => [x * 8 + z * 20, -66 - 12 * Math.cos(t * 6.283)];
    k.add('deck', 'monolith', v(AT), { r: eulerOf(TURN), s: [SIZE.x, SIZE.y, SIZE.z] });
    // The side that faces the crowd is one long screen, set inside the drawn edges.
    k.add('screen', 'face', v(on(0, 0, 1, 1 + 0.1 / SIZE.z)), { r: eulerOf(TURN), s: [SIZE.x - 0.7, SIZE.y - 0.7, 0.08], content: 'show' });
    k.add('deck', 'deck', [0, 0.2, -15.6], { s: [6, 0.4, 4] });
    k.add('booth', 'booth', [0, 0.4, -14.6], { s: [0.6, 1, 1] });
    // The twelve edges are the drawing.
    const edge = (a: THREE.Vector3, b: THREE.Vector3) => { k.truss('edges', v(a), v(b), { width: 0.1 }).content = 'ribbon'; };
    for (const s of [-1, 1]) for (const t of [-1, 1]) { edge(on(-1, s, t, 1.012), on(1, s, t, 1.012)); edge(on(s, -1, t, 1.012), on(s, 1, t, 1.012)); edge(on(s, t, -1, 1.012), on(s, t, 1, 1.012)); }
    for (const z of [-1, 1]) {
      for (let i = 0; i < 22; i++) { const t = (i + 0.5) / 22, x = t * 2 - 1; k.add('beam', 'belly', v(on(x * 0.97, -PIPE, z * 0.82)), { r: eulerOf(TURN), aim: down(x, z, t) }); }
      for (let i = 0; i < 11; i++) { const x = ((i + 0.5) / 11) * 2 - 1; k.add('beam', 'back', v(on(x * 0.95, PIPE, z * 0.82)), { r: eulerOf(TURN.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI))), aim: [z * 70 * -1 + 90 * (z < 0 ? 1 : 0), 58 + 10 * x] }); }
    }
    k.mirror((s) => {
      for (let i = 0; i < 3; i++) k.add('strobe', 'strobes', [s * 17.5, 5 + i * 6, -17], { r: [0, s * -24, 0] });
      k.add('laser', 'lasers', [s * 5, 1.4, -21], { aim: [0, 6] });
      k.add('laser', 'lasers', [s * 17.5, 14, -17], { aim: [s * -22, -12] });
      for (let i = 0; i < 3; i++) k.add('wash', 'washes', [s * (3 + i * 5), 0.1, -22.4], { r: FLOOR, aim: [0, 62] });
      k.add('spot', 'side', [s * 18.6, 24, 6], { aim: [s * -90, -34] });
      k.add('spot', 'side', [s * 18.6, 24, -10], { aim: [s * -80, -34] });
      k.add('blinder', 'blinders', [s * 5.4, 1.2, -16.4]);
      k.add('co2', 'co2', [s * 4, 0.1, -12.6], { r: [22, 0, s * 10] });
      k.add('co2', 'co2', [s * 15, HEIGHT, 4], { r: [180, 0, 0] });
      k.add('spark', 'sparks', [s * 2.6, 0.4, -13.5], { s: [0.7, 1, 1] });
      k.add('flame', 'flames', [s * 8.5, 0, -16.5], { s: [0.8, 1, 1] });
      k.add('confetti', 'confetti', [s * 14, 0, -12], { r: [22, 0, s * 16] });
      k.add('speaker', 'pa', [s * 5.6, 0, -13.4], { s: [1, 5, 1], content: 'sub', r: [0, s * -12, 0] });
    });
    k.add('firework', 'fireworks', [0, 0.4, -20], { s: [0.4, 1, 1] });
    return { id: 'monolith', rev: 1, items: k.items };
  },
};
