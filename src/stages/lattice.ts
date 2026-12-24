/** Stage 5, "Hive": a low ceiling of hanging blocks drawn in lines of light, with thin beams falling into the crowd like rain. */
import type { Venue } from './index';
import { FLOOR, StageKit } from './kit';

const HEIGHT = 9.5;
/** Hanging blocks: middle x, middle z, width, depth, height of the underside, thickness. */
const BLOCKS: [number, number, number, number, number, number][] = [
  [-6.6, -2.4, 7.2, 7.2, 6.1, 1.8], [1.8, -3.6, 9.6, 4.8, 5.1, 2.4], [8.4, 1.2, 3.6, 9.6, 6.3, 1.2],
  [-1.2, 3, 7.2, 4.8, 6.7, 1.2], [-8.4, 7.2, 4.8, 9.6, 5.3, 1.8], [2.4, 10.2, 9.6, 7.2, 5.9, 2.4], [-3.6, 17.4, 8.4, 4.8, 6.5, 1.2], [8.4, 18, 4.8, 8.4, 5.5, 1.8],
];

export const lattice: Venue = {
  id: 'lattice', en: 'Hive', pt: 'Colmeia',
  rig: { cx: 0, cy: 4.6, cz: 4, floor: 0.6, halfWidth: 11, rest: 0.42 },
  crowd: [{ x0: -11.6, x1: 11.6, z0: -4.4, z1: 25, gap: 0.76, y: 0 }],
  cameras: {
    crowd: { pos: [-2.6, 2.15, 19.5], look: [1.2, 4.1, 0], fov: 68 },
    wide: { pos: [-11.2, 4.3, 24], look: [2.4, 3.7, 3], fov: 70 },
    drone: { pos: [0, 4.4, 21], look: [0, 3.7, 0], fov: 68 },
    stage: { pos: [2.4, 2.9, -8.6], look: [-1.8, 3.4, 8], fov: 78 },
  },
  mirror: { y: 0, rect: [-13, -10, 13, 28], wet: 0.8 },
  ground: 'floor', room: { half: 13, height: HEIGHT, back: -10, front: 28, style: 'hall' }, bounce: 1.45, floorRough: 6.3, haze: 0.05, fog: 0.006, bounds: [-16, -13, 16, 31],
  build() {
    const k = new StageKit();
    k.add('deck', 'deck', [0, 0.3, -7.4], { s: [11, 0.6, 4.2] });
    k.add('booth', 'booth', [0, 0.6, -6.6], { s: [0.8, 1, 1] });
    for (const [x, z, w, d, y, h] of BLOCKS) {
      k.add('wall', 'blocks', [x, y + h / 2, z], { s: [w, h, d], content: 'grid' });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.truss('motors', [x + sx * (w / 2 - 0.4), y + h, z + sz * (d / 2 - 0.4)], [x + sx * (w / 2 - 0.4), HEIGHT, z + sz * (d / 2 - 0.4)], { width: 0.05 });
      // Lamps sit on the lattice, along the long edges, and all lean the same way inside one block.
      const long = Math.max(w, d), n = Math.round(long / 1.2), lean = x < 0 ? 1 : -1;
      for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n - 0.5, p: [number, number] = w >= d ? [x + t * w, z + s * (d / 2 - 0.35)] : [x + s * (w / 2 - 0.35), z + t * d];
        k.add('beam', s < 0 ? 'rain' : 'rain-cross', [p[0], y - 0.05, p[1]], { aim: s < 0 ? [lean * 90, -68] : [lean * -40, -80] });
      }
      k.add('wash', 'washes', [x, y - 0.05, z], { aim: [0, -88] });
    }
    k.mirror((s) => {
      for (let i = 0; i < 7; i++) k.add('beam', 'walls', [s * 12.3, 0.1, -3 + i * 4.2], { r: FLOOR, aim: [s * -90, 58 - (i % 2) * 14] });
      for (let i = 0; i < 3; i++) k.add('strobe', 'strobes', [s * 12.6, 3.4, 1 + i * 8], { r: [0, s * -90, 0] });
      k.add('laser', 'lasers', [s * 3.6, 2.5, -9.4], { aim: [0, 2] });
      k.add('laser', 'lasers', [s * 9.4, 3, -9.4], { aim: [s * -14, 3] });
      k.add('spot', 'side', [s * 11.6, 5, -8.4], { aim: [s * -30, -12] });
      k.add('blinder', 'blinders', [s * 6.6, 2.6, -9.2]);
      k.add('flame', 'flames', [s * 5, 0.6, -8.6], { s: [0.4, 1, 1] });
      k.add('co2', 'co2', [s * 5.2, 0.6, -5.6], { r: [32, 0, s * 14] });
      k.add('spark', 'sparks', [s * 3.4, 0.6, -5.5], { s: [0.5, 1, 1] });
      k.add('confetti', 'confetti', [s * 11.6, 0, -5.4], { r: [28, 0, s * 20], s: [0.6, 1, 1] });
      k.add('speaker', 'pa', [s * 8, 0, -7.4], { r: [0, s * -16, 0], s: [1, 4, 1], content: 'sub' });
    });
    k.add('firework', 'fireworks', [0, 0.6, -9], { s: [0.3, 1, 1] });
    k.add('screen', 'screens', [0, 1.15, -6.05], { s: [3.4, 0.9, 0.05], content: 'show' });
    return { id: 'lattice', items: k.items };
  },
};
