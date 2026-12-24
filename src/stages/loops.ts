/** Stage 4, "Slipknot": one ribbon of light ties three loops through a dark hall. Every lamp on a loop aims at the same point, so the beams pinch into hourglasses. */
import * as THREE from 'three';
import type { Vec3 } from '../core/types';
import type { Venue } from './index';
import { StageKit, eulerOf } from './kit';

export const HEIGHT = 26, R = 6.2, STEP = 13.5, LOOPS = 3;
/** The ribbon is a trochoid: a circle that keeps rolling forward faster than it moves, which is what ties the loops. */
export const path = (t: number): THREE.Vector3 => {
  const a = t * Math.PI * 2;
  return new THREE.Vector3((t - LOOPS / 2) * STEP - Math.sin(a) * R, 11 + Math.cos(a) * 1.6 + Math.sin(t * 2.1) * 0.8, -1 - Math.cos(a) * R * 0.82);
};
/** Middle of loop `i`: where its beams meet, above and below. */
const heart = (i: number) => { const c = new THREE.Vector3(); for (let k = 0; k < 24; k++) c.add(path(i + 0.5 + (k / 24 - 0.5) * 0.8)); return c.divideScalar(24); };

export const loops: Venue = {
  id: 'loops', en: 'Slipknot', pt: 'Laço',
  rig: { cx: 0, cy: 9, cz: 0, floor: 1, halfWidth: 20, rest: 0.55 },
  crowd: [{ x0: -31, x1: 31, z0: -24, z1: 30, gap: 0.78, y: 0, face: [0, 0] }],
  cameras: {
    crowd: { pos: [-5, 2.6, 25], look: [0.5, 9.6, -1], fov: 62 },
    wide: { pos: [-15, 17.5, 30], look: [1, 9, -2], fov: 58 },
    drone: { pos: [0, 15, 33], look: [0, 9.5, 0], fov: 58 },
    stage: { pos: [2.6, 3.4, -6.5], look: [-3, 8.5, 6], fov: 80 },
  },
  loose: ['ribbon', 'hourglass-up', 'hourglass-down', 'motors'],
  mirror: { y: 1, rect: [-5, -5, 5, 5], wet: 0.7 },
  ground: 'floor', room: { half: 34, height: HEIGHT, back: -28, front: 38, style: 'hall' }, bounce: 1.4, floorRough: 6.3, haze: 0.05, fog: 0.005, bounds: [-38, -32, 38, 42],
  build() {
    const k = new StageKit(), N = 14, up = new THREE.Vector3(0, 1, 0);
    k.add('deck', 'deck', [0, 0.5, 0], { s: [10, 1, 10] });
    k.add('booth', 'booth', [0, 1, 0.6], { s: [0.8, 1, 1] });
    const aimAt = (p: THREE.Vector3, to: THREE.Vector3): [number, number] => { const d = to.clone().sub(p).normalize(); return [(Math.atan2(d.x, d.z) * 180) / Math.PI, (Math.asin(d.y) * 180) / Math.PI]; };
    // The ribbon, in short bent pieces that meet end to end.
    for (let i = -3; i < LOOPS * N + 3; i++) {
      const a = path(i / N), b = path((i + 1) / N), m = path((i + 0.5) / N), chord = a.clone().add(b).multiplyScalar(0.5), out = m.clone().sub(chord), len = a.distanceTo(b);
      const bend = (4 * Math.atan2(2 * out.length(), len) * 180) / Math.PI;
      k.truss('ribbon', a.toArray() as Vec3, b.toArray() as Vec3, { width: 0.72, bend, bulge: out.toArray() as Vec3 }).content = 'ribbon';
    }
    for (let i = 0; i < LOOPS; i++) {
      const c = heart(i), top = c.clone().setY(c.y + 6.6), low = c.clone().setY(1.5).add(new THREE.Vector3(i - 1, 0, 1.5));
      for (let j = 0; j < 32; j++) {
        const t = i + 0.5 + ((j + 0.5) / 32 - 0.5) * 0.86, p = path(t), skyward = j % 2 === 0, side = c.clone().sub(p).setY(0).normalize().multiplyScalar(0.2);
        p.add(side).addScaledVector(up, skyward ? 0.42 : -0.42);
        k.add('beam', skyward ? 'hourglass-up' : 'hourglass-down', p.toArray() as Vec3, { r: skyward ? [180, 0, 0] : [0, 0, 0], aim: aimAt(p, skyward ? top : low) });
      }
      for (let j = 0; j < 4; j++) { const p = path(i + 0.5 + (j / 4 - 0.375) * 0.8); k.truss('motors', [p.x, p.y + 0.3, p.z], [p.x, HEIGHT - 0.6, p.z], { width: 0.05 }); }
      k.add('wash', 'washes', [c.x, HEIGHT - 3, c.z - 1], { aim: [0, -85] });
      k.add('strobe', 'strobes', [c.x - 3, HEIGHT - 4, c.z], { r: [70, 0, 0] });
      k.add('strobe', 'strobes', [c.x + 3, HEIGHT - 4, c.z], { r: [70, 0, 0] });
    }
    // Four corners of the island. Lasers, blinders and effects face outwards, because the audience is all around.
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2, x = Math.sin(a), z = Math.cos(a), yaw = (a * 180) / Math.PI, r: Vec3 = eulerOf(new THREE.Quaternion().setFromAxisAngle(up, a));
      k.add('laser', 'lasers', [x * 5.4, 1.1, z * 5.4], { aim: [yaw, 16] });
      k.add('blinder', 'blinders', [x * 6.1, 1.9, z * 6.1], { aim: [yaw, 6] });
      k.add('flame', 'flames', [x * 6.3, 1, z * 4.4]);
      k.add('co2', 'co2', [x * 4.6, 1, z * 6.4], { r: [26, yaw, 0] });
      k.add('spark', 'sparks', [x * 3.2, 1, z * 6.4]);
      k.add('confetti', 'confetti', [x * 24, 0, z * 20], { r: [18, yaw + 180, 0] });
      k.add('speaker', 'pa', [x * 13.5, 15.5, z * 9.5], { r, s: [9, 1, 1], content: 'array' });
      k.add('speaker', 'subs', [x * 7.3, 0, z * 7.3], { r, s: [1, 2, 1], content: 'sub' });
      k.add('spot', 'corners', [x * 17, HEIGHT - 2.4, z * 14], { aim: [yaw + 180, -52] });
    }
    k.mirror((s) => k.add('firework', 'fireworks', [s * 8.5, 0, -8.5], { s: [0.5, 1, 1] }));
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; k.add('screen', 'screens', [Math.sin(a) * 5.02, 0.5, Math.cos(a) * 5.02], { r: [0, i * 90, 0], s: [9.6, 0.86, 0.05], content: 'show' }); }
    return { id: 'loops', items: k.items };
  },
};
