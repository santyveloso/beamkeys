/** Stage 3, "Undercroft": a low concrete room, wet floor, lasers a metre above your head. */
import type { Venue } from './index';
import { FLOOR, StageKit } from './kit';

export const club: Venue = {
  id: 'club', en: 'Club', pt: 'Clube',
  rig: { cx: 0, cy: 2.6, cz: 2, floor: 0, halfWidth: 8 },
  crowd: [{ x0: -7.6, x1: 7.6, z0: 1.6, z1: 17, gap: 0.82, y: 0 }],
  cameras: {
    crowd: { pos: [1.2, 1.95, 13.6], look: [0, 2.15, -3], fov: 62 },
    wide: { pos: [-5.6, 3.3, 16.4], look: [0.8, 1.9, -2], fov: 64 },
    drone: { pos: [0, 3.4, 13], look: [0, 1.9, -2], fov: 66 },
    stage: { pos: [1.7, 2.7, -5.2], look: [-0.8, 1.7, 9], fov: 74 },
  },
  mirror: { y: 0, rect: [-9.5, -7, 9.5, 21], wet: 1.25 },
  ground: 'floor', room: { half: 9.5, height: 4.6, back: -7, front: 21, style: 'club' }, bounce: 1.65, aged: true, haze: 0.062, fog: 0.007, bounds: [-12, -9, 12, 23],
  build() {
    const k = new StageKit();
    k.add('deck', 'deck', [0, 0.25, -4], { s: [9, 0.5, 4] });
    k.add('booth', 'booth', [0, 0.5, -3.4], { s: [0.8, 1, 1] });
    for (let i = 0; i < 4; i++) {
      const t = k.truss('ceiling-truss', [-7.6, 4.15, -2 + i * 4.2], [7.6, 4.15, -2 + i * 4.2], { width: 0.28, led: true });
      k.hang('beam', 'ceiling', t, 6, (p) => [p.x * -4, -34], { from: 0.08, to: 0.92 });
      k.hang('wash', 'washes', t, 2, (p) => [p.x * 6, -52], { from: 0.28, to: 0.72 });
      if (i < 3) k.mirror((s) => k.add('strobe', 'strobes', [s * 1.4, 4.02, 0.2 + i * 4.2], { r: [58, 0, 0] }));
    }
    k.mirror((s) => {
      for (let i = 0; i < 3; i++) k.add('beam', 'floor', [s * (2.7 + i * 0.75), 0.5, -5.3], { r: FLOOR, aim: [s * (6 + i * 10), 24] });
      const t = k.truss('towers', [s * 5.2, 0, -5], [s * 5.2, 4.2, -5], { width: 0.28, bulge: [0, 0, -1] });
      k.hang('spot', 'side', t, 3, () => [s * -24, 0], { from: 0.35, to: 0.9 });
      k.add('laser', 'lasers', [s * 1.9, 2.62, -5.8], { aim: [0, 1] });
      k.add('laser', 'lasers', [s * 4.3, 2.62, -5.8], { aim: [s * -10, 2] });
      k.add('blinder', 'blinders', [s * 3.4, 2.1, -6.2]);
      for (const y of [0, 1]) k.add('speaker', 'pa', [s * 7.2, y * 1.26, -4.1], { r: [0, s * -20, 0], s: [1, 2, 1], content: 'sub' });
      k.add('co2', 'co2', [s * 3.9, 0.5, -2.3], { r: [30, 0, s * 12] });
      k.add('spark', 'sparks', [s * 3.1, 0.5, -2.4], { s: [0.4, 1, 1] });
      k.add('flame', 'flames', [s * 4.2, 0.5, -5.4], { s: [0.35, 1, 1] });
      k.add('confetti', 'confetti', [s * 6.3, 0.5, -3.4], { r: [30, 0, s * 14], s: [0.6, 1, 1] });
      k.add('screen', 'screens', [s * 2.95, 2.45, -6.6], { s: [2.4, 2.7, 0.1], content: 'show' });
    });
    k.add('screen', 'screens', [0, 2.45, -6.6], { s: [2.8, 2.7, 0.1], content: 'show' });
    k.add('firework', 'fireworks', [0, 0.5, -6], { s: [0.25, 1, 1] });
    return { id: 'club', items: k.items };
  },
};
