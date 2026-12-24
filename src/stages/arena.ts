/** Stage 2, "The Reactor": three concentric rings of light float above a runway inside a full arena. */
import type { Vec3 } from '../core/types';
import type { Venue } from './index';
import { FLOOR, StageKit } from './kit';

const DECK = 1.8;
export const RINGS = [{ group: 'ring-outer', y: 14.6, z: 0.5, r: 12.5, tilt: -0.2, per: 3, kind: 'beam' }, { group: 'ring-middle', y: 13, z: -0.5, r: 8.2, tilt: -0.34, per: 2, kind: 'spot' }, { group: 'ring-inner', y: 11.6, z: -1.5, r: 4.4, tilt: -0.5, per: 1, kind: 'wash' }] as const;

export const arena: Venue = {
  id: 'arena', en: 'Arena', pt: 'Arena',
  rig: { cx: 0, cy: 9.5, cz: 0, floor: DECK, halfWidth: 18 },
  crowd: [
    { x0: -17, x1: 17, z0: 4.4, z1: 45, gap: 0.7, y: 0 },
    { x0: -36, x1: -20, z0: -4, z1: 45, gap: 0.82, y: 2.2, face: [0, -2] },
    { x0: 20, x1: 36, z0: -4, z1: 45, gap: 0.82, y: 2.2, face: [0, -2] },
    { x0: -34, x1: 34, z0: 49, z1: 64, gap: 0.82, y: 2.2, rake: 0.5 },
  ],
  cameras: {
    crowd: { pos: [-4, 3.2, 34], look: [0, 7.6, -3], fov: 47 },
    wide: { pos: [9, 10.5, 47], look: [-0.5, 7.6, 0], fov: 46 },
    drone: { pos: [0, 13, 40], look: [0, 7.5, 0], fov: 50 },
    stage: { pos: [-3.6, DECK + 3, -10.4], look: [2, 5, 14], fov: 68 },
  },
  loose: ['ring-outer', 'ring-middle', 'ring-inner', 'ring-outer-truss', 'ring-middle-truss', 'ring-inner-truss', 'motors'],
  mirror: { y: DECK, rect: [-13, -12, 13, 0], wet: 0.55 },
  ground: 'floor', room: { half: 42, height: 24, back: -20, front: 68, style: 'arena' }, bounce: 1.4, floorRough: 6.34, haze: 0.056, fog: 0.004, bounds: [-46, -24, 46, 70],
  build() {
    const k = new StageKit();
    k.add('deck', 'deck', [0, DECK / 2, -6], { s: [26, DECK, 12] });
    k.add('deck', 'runway', [0, DECK / 2, 6.5], { s: [3.2, DECK, 13] });
    k.add('deck', 'bstage', [0, DECK / 2, 15], { s: [7, DECK, 5] });
    k.add('deck', 'riser', [0, DECK + 0.5, -8], { s: [6.4, 1, 3] });
    k.add('booth', 'booth', [0, DECK + 1, -7.3]);
    // Tilted rings, each made of twelve bent truss pieces.
    const ring = (group: string, cy: number, cz: number, r: number, tilt: number, per: number, kind: 'beam' | 'wash' | 'spot') => {
      const at = (a: number): Vec3 => [Math.cos(a) * r, cy + Math.sin(a) * r * Math.sin(tilt), cz + Math.sin(a) * r * Math.cos(tilt)];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2, b = ((i + 1) / 12) * Math.PI * 2, c = at((a + b) / 2);
        const t = k.truss(`${group}-truss`, at(a), at(b), { width: 0.42, bend: 30, bulge: [c[0], c[1] - cy, c[2] - cz], led: true });
        const pos = at((a + b) / 2);
        void t;
        for (let j = 0; j < per; j++) {
          const p = per === 1 ? pos : at(a + ((b - a) * (j + 0.5)) / per);
          k.add(kind, group, [p[0], p[1] - 0.3, p[2]], { aim: [p[0] * 2.4 + (p[2] < cz ? 0 : 8), -28] });
        }
      }
      for (let i = 0; i < 4; i++) { const p = at((i / 4) * Math.PI * 2 + 0.4); k.truss('motors', [p[0], p[1], p[2]], [p[0], 23.6, p[2]], { width: 0.12 }); }
    };
    for (const r of RINGS) ring(r.group, r.y, r.z, r.r, r.tilt, r.per, r.kind);
    k.mirror((s) => {
      for (let i = 0; i < 3; i++) {
        const x = s * (11.4 + i * 2.7), z = -9 + i * 2.4, t = k.truss('towers', [x, 0, z], [x, 11 - i * 1.5, z], { width: 0.42, bulge: [0, 0, -1] });
        k.hang('beam', 'towers-light', t, 5, () => [s * -14, 4], { from: 0.32, to: 0.95 });
        k.add('strobe', 'strobes', [x - s * 0.3, 5.2 - i * 0.4, z + 0.45]);
        k.add('strobe', 'strobes', [x - s * 0.3, 8.6 - i, z + 0.45]);
      }
      k.add('speaker', 'pa', [s * 14.6, 14.5, 2], { r: [0, s * -10, 0], s: [12, 1, 1], content: 'array' });
      for (let i = 0; i < 4; i++) k.add('speaker', 'subs', [s * (4.4 + i * 2), 0, 1.9], { s: [1, 2, 1], content: 'sub' });
      k.add('blinder', 'blinders', [s * 8.9, DECK + 7.2, -9.4]);
      k.add('blinder', 'blinders', [s * 8.9, DECK + 4.2, -9.4]);
      k.add('laser', 'lasers', [s * 5.4, DECK + 0.3, -9.6], { aim: [0, 20] });
      k.add('laser', 'lasers', [s * 11.4, DECK + 0.3, -1.4], { aim: [s * -16, 26] });
      for (const x of [3.4, 6.6, 9.8]) k.add('flame', 'flames', [s * x, DECK, -0.7]);
      for (const z of [3, 8]) k.add('co2', 'co2', [s * 1.4, DECK, z], { r: [0, 0, s * -24] });
      k.add('co2', 'co2', [s * 11.8, DECK, -0.6], { r: [12, 0, s * 8] });
      k.add('spark', 'sparks', [s * 5, DECK, -0.6]);
      k.add('spark', 'sparks', [s * 3.1, DECK, 17]);
      k.add('confetti', 'confetti', [s * 12.4, 0, 3], { r: [22, 0, s * 14] });
      k.add('firework', 'fireworks', [s * 7, DECK, -10.9], { s: [0.58, 1, 1] });
    });
    for (let i = 0; i < 10; i++) k.add('beam', 'floor', [-10.8 + i * 2.4, DECK, -10.6], { r: FLOOR, aim: [(i - 4.5) * -4, 50] });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.add('beam', 'bstage-light', [Math.cos(a) * 3.1, DECK, 15 + Math.sin(a) * 2.1], { r: FLOOR, aim: [Math.cos(a) * 24, 66] }); }
    // One wide curved wall in five panels.
    for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.2; k.add('screen', 'screens', [Math.sin(a) * 19, DECK + 5, -29.4 + Math.cos(a) * 19], { r: [0, (a * -180) / Math.PI, 0], s: [3.72, 7.6, 0.2], content: 'show' }); }
    k.add('screen', 'fascia', [0, DECK + 1.52, -6.8], { s: [4.5, 0.92, 0.06], content: 'show' });
    k.mirror((s) => k.add('screen', 'runway-screens', [s * 1.62, DECK / 2 + 0.1, 6.5], { r: [0, s * 90, 0], s: [12.6, 1.1, 0.05], content: 'show' }));
    k.mirror((s) => k.add('barrier', 'barrier', [s * 11.3, 0, 3.8], { s: [15, 1, 1] }));
    return { id: 'arena', items: k.items };
  },
};
