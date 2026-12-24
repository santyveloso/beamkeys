/** "Pendulum": a black monolith leans over the crowd above a floor of dark water. Nothing else in the room, and hardly any colour. Concept by Gemini 4 Neon. */
import * as THREE from 'three';
import type { Vec3 } from '../core/types';
import type { Decor, Venue } from './index';
import { FLOOR, StageKit, eulerOf } from './kit';

const HALF = 20, HEIGHT = 28, SIZE = new THREE.Vector3(24, 5.4, 5.4), AT = new THREE.Vector3(0, 11.4, -2);
const TURN = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.21, 0.36, 0.33));
/** A point on the block; each coordinate runs from -1 to 1 between opposite faces. */
const on = (x: number, y: number, z: number, out = 1): THREE.Vector3 => new THREE.Vector3((x * SIZE.x) / 2, (y * SIZE.y * out) / 2, (z * SIZE.z * out) / 2).applyQuaternion(TURN).add(AT);
const v = (p: THREE.Vector3): Vec3 => [p.x, p.y, p.z];

function decor({ line, glow, lamp }: Decor) {
  // Shallow grooves across the faces: they catch the light and give the block its size.
  for (let i = -5; i <= 5; i++) for (const [y, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i / 5.6, a = y ? on(x, y, -0.93, 1.004) : on(x, -0.93, z, 1.004), b = y ? on(x, y, 0.93, 1.004) : on(x, 0.93, z, 1.004); line(v(a), v(b), 0.035, [0.05, 0.06, 0.075]); }
  // Tall slit you came in through.
  glow([0, 4.5, 23.8], [1.5, 9, 0.04], 0, [0.35, 0.42, 0.5]);
  lamp([0, 4, 22.8], [2, 2.4, 3], 1);
}
export const monolith: Venue = {
  id: 'monolith', en: 'Pendulum', pt: 'Pêndulo',
  rig: { cx: 0, cy: 8, cz: -2, floor: 0.4, halfWidth: 13, rest: 0.42, top: 20 },
  // Nobody stands under it: the water there belongs to the reflection.
  crowd: [{ x0: -16.5, x1: 16.5, z0: 8.6, z1: 20, gap: 0.86, y: 0 }, { x0: -17, x1: -10.5, z0: -10, z1: 8, gap: 0.9, y: 0, face: [0, 0] }, { x0: 10.5, x1: 17, z0: -10, z1: 8, gap: 0.9, y: 0, face: [0, 0] }],
  cameras: { crowd: { pos: [-4, 3, 15.4], look: [0.6, 6.6, -4], fov: 76 }, wide: { pos: [-14, 8.2, 20.5], look: [1.5, 5, -5], fov: 70 }, drone: { pos: [4, 17, 21], look: [0, 7.5, -4], fov: 62 }, stage: { pos: [2.4, 2.9, -18.4], look: [-1.5, 6.8, 4], fov: 80 } },
  mirror: { y: 0, rect: [-HALF, -24, HALF, 24], wet: 1.6 },
  ground: 'floor', room: { half: HALF, height: HEIGHT, back: -24, front: 24, style: 'plain', wall: [0.03, 0.034, 0.042], wallRough: 6.74 }, bounce: 1.25, floorRough: 6.2, haze: 0.04, fog: 0.004, bounds: [-24, -28, 24, 28],
  decor,
  build() {
    const k = new StageKit(), down = (x: number, z: number, t: number): [number, number] => [x * 8 + z * 20, -66 - 12 * Math.cos(t * 6.283)];
    k.add('deck', 'monolith', v(AT), { r: eulerOf(TURN), s: [SIZE.x, SIZE.y, SIZE.z] });
    k.add('deck', 'deck', [0, 0.2, -15.6], { s: [6, 0.4, 4] });
    k.add('booth', 'booth', [0, 0.4, -14.6], { s: [0.6, 1, 1] });
    // The twelve edges are the drawing.
    const edge = (a: THREE.Vector3, b: THREE.Vector3) => { k.truss('edges', v(a), v(b), { width: 0.1 }).content = 'ribbon'; };
    for (const s of [-1, 1]) for (const t of [-1, 1]) { edge(on(-1, s, t, 1.012), on(1, s, t, 1.012)); edge(on(s, -1, t, 1.012), on(s, 1, t, 1.012)); edge(on(s, t, -1, 1.012), on(s, t, 1, 1.012)); }
    for (const z of [-1, 1]) {
      for (let i = 0; i < 22; i++) { const t = (i + 0.5) / 22, x = t * 2 - 1; k.add('beam', 'belly', v(on(x * 0.97, -1, z * 0.82, 1.09)), { aim: down(x, z, t) }); }
      for (let i = 0; i < 11; i++) { const x = ((i + 0.5) / 11) * 2 - 1; k.add('beam', 'back', v(on(x * 0.95, 1, z * 0.82, 1.08)), { r: FLOOR, aim: [z * 70 * -1 + 90 * (z < 0 ? 1 : 0), 58 + 10 * x] }); }
    }
    k.mirror((s) => {
      for (let i = 0; i < 3; i++) k.add('strobe', 'strobes', [s * 17.5, 5 + i * 6, -17], { r: [0, s * -24, 0] });
      k.add('laser', 'lasers', [s * 5, 1.4, -21], { aim: [0, 6] });
      k.add('laser', 'lasers', [s * 17, 14, -21], { aim: [s * -22, -12] });
      for (let i = 0; i < 3; i++) k.add('wash', 'washes', [s * (3 + i * 5), 0.1, -22.4], { r: FLOOR, aim: [0, 62] });
      k.add('spot', 'side', [s * 18.6, 24, 6], { aim: [s * -90, -34] });
      k.add('spot', 'side', [s * 18.6, 24, -10], { aim: [s * -80, -34] });
      k.add('blinder', 'blinders', [s * 5.4, 1.2, -16.4]);
      k.add('co2', 'co2', [s * 4, 0.1, -12.6], { r: [22, 0, s * 10] });
      k.add('co2', 'co2', v(on(s * 0.6, -1, 0, 1.06)), { r: [180, 0, 0] });
      k.add('spark', 'sparks', [s * 2.6, 0.4, -13.5], { s: [0.7, 1, 1] });
      k.add('flame', 'flames', [s * 8.5, 0, -16.5], { s: [0.8, 1, 1] });
      k.add('confetti', 'confetti', [s * 14, 0, -12], { r: [22, 0, s * 16] });
      k.add('speaker', 'pa', [s * 5.6, 0, -13.4], { s: [1, 5, 1], content: 'sub', r: [0, s * -12, 0] });
    });
    k.add('firework', 'fireworks', [0, 0.4, -20], { s: [0.4, 1, 1] });
    return { id: 'monolith', items: k.items };
  },
};
