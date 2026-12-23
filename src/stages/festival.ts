/** Stage 1, "Cathedral of Ribs": seven curved trusses lean over the crowd like a ribcage of light. */
import type { Venue } from './index';
import { FLOOR, StageKit } from './kit';

const DECK = 2.2;

export const festival: Venue = {
  id: 'festival', en: 'Festival', pt: 'Festival',
  rig: { cx: 0, cy: 11, cz: -3, floor: DECK, halfWidth: 25 },
  crowd: [{ x0: -44, x1: 44, z0: 5.2, z1: 62, gap: 0.68, y: 0 }],
  cameras: {
    crowd: { pos: [3.5, 2.6, 31], look: [0, 9.4, -4], fov: 52 },
    wide: { pos: [-15, 13, 66], look: [0, 9.5, -2], fov: 42 },
    drone: { pos: [0, 19, 46], look: [0, 9, -4], fov: 46 },
    stage: { pos: [4.6, DECK + 3.1, -9.2], look: [-3.4, 5.4, 14], fov: 68 },
  },
  mirror: { y: DECK, rect: [-16, -12, 16, 0], wet: 1 },
  ground: 'field', room: null, haze: 0.05, fog: 0.0035, bounds: [-62, -34, 62, 66],
  build() {
    const k = new StageKit();
    k.add('deck', 'deck', [0, DECK / 2, -6], { s: [32, DECK, 12] });
    k.add('deck', 'riser', [0, DECK + 0.6, -7.6], { s: [7, 1.2, 3.4] });
    k.add('booth', 'booth', [0, DECK + 1.2, -6.9]);
    // Seven ribs: tall in the middle, lower and wider towards the sides, all leaning over the crowd.
    const ribs = [[0, 0, 26, 12.5, 7], [6.8, 9.6, 23.5, 2.4, 9], [12.6, 18.2, 19.6, 2, 8], [18, 25.6, 14.6, 1, 7]];
    ribs.forEach(([xb, xt, top, foot, n], i) => {
      const make = (s: 1 | -1) => {
        const t = k.truss('rib-truss', [s * xb, foot, -11.5], [s * xt, top, 1.8 - i * 0.7], { bend: i === 0 ? 34 : 52, width: 0.85, bulge: [s * 0.35, 0.4, -1], led: true });
        k.hang('beam', 'ribs', t, n, (p) => [p.x * -0.35, -4 + p.y * 0.4], { from: i === 0 ? 0.12 : 0.24, to: 0.97 });
        k.hang('strobe', 'strobes', t, 2, () => [0, -8], { from: 0.42, to: 0.8 });
      };
      if (i === 0) make(1); else k.mirror(make);
    });
    k.mirror((s) => {
      const hi = k.truss('wing-truss', [s * 19.5, 8.4, -3.5], [s * 33, 5, -1.5], { bend: 40, width: 0.65, led: true });
      k.hang('beam', 'wings', hi, 7, (p) => [p.x * -0.5, 16]);
      const lo = k.truss('wing-truss', [s * 18.5, 4.4, -1.8], [s * 32, 1, 0.4], { bend: 46, width: 0.6 });
      k.hang('wash', 'washes', lo, 5, (p) => [p.x * -1.2, 34]);
      for (const x of [19.8, 26.2, 32.6]) k.truss('towers', [s * x, 0, -3.4], [s * x, x < 20 ? 12 : x < 27 ? 9.8 : 5.4, -3.4], { width: 0.4 });
      k.add('speaker', 'pa', [s * 16.6, 13.2, 1.1], { r: [0, s * -6, 0], s: [14, 1, 1], content: 'array' });
      for (let i = 0; i < 6; i++) k.add('speaker', 'subs', [s * (5 + i * 2.1), 0, 2.4], { s: [1, 2, 1], content: 'sub' });
      for (const [x, y, z] of [[8.9, 10.95, -9.2], [10.9, 10.95, -9.2], [13.6, 8.75, -7.9], [15.2, 8.75, -7.6], [20, 8.6, -3.1], [26.2, 8.4, -3.1]]) k.add('blinder', 'blinders', [s * x, y, z]);
      k.add('laser', 'lasers', [s * 3.6, DECK + 0.3, -9.4], { aim: [0, 24] });
      k.add('laser', 'lasers', [s * 14.8, DECK + 0.3, -3], { aim: [s * -14, 26] });
      for (const [x, z] of [[4.6, -0.8], [7.8, -0.8], [11, -0.8], [14.2, -0.8]]) k.add('flame', 'flames', [s * x, DECK, z], { r: [0, 0, s * -4] });
      k.add('flame', 'flames', [s * 26, 5.6, -2.6]);
      for (const x of [3, 9.4, 15.2]) k.add('co2', 'co2', [s * x, DECK, -0.5], { r: [14, 0, s * -10] });
      for (const x of [6.2, 12.6]) k.add('spark', 'sparks', [s * x, DECK, -0.6]);
      k.add('spark', 'sparks', [s * 2.6, DECK + 1.2, -6.2]);
      k.add('confetti', 'confetti', [s * 12, 0, 3.7], { r: [28, 0, s * 8] });
      k.add('confetti', 'confetti', [s * 21, 0, 3.7], { r: [28, 0, s * 12] });
      for (const x of [10, 24]) k.add('firework', 'fireworks', [s * x, 0, -26]);
    });
    // The front header closes the ribcage and carries spots that light the deck from the crowd side.
    const header = k.truss('header', [-9.5, 14.2, 0.6], [9.5, 14.2, 0.6], { bend: 24, width: 0.7, led: true });
    k.hang('spot', 'spots', header, 8, (p) => [180 - p.x * 1.5, -62]);
    k.hang('wash', 'washes', header, 4, (p) => [p.x * 2, -38], { from: 0.14, to: 0.86 });
    // Two rings on the deck: these draw the funnel of the tornado from below.
    for (let i = 0; i < 12; i++) { const a = Math.PI * (0.02 + (0.96 * i) / 11); k.add('beam', 'floor', [-Math.cos(a) * 13.2, DECK, -8.6 + Math.sin(a) * 6.6], { r: FLOOR, aim: [Math.cos(a) * -26, 52] }); }
    for (let i = 0; i < 6; i++) k.add('beam', 'riser', [-3 + i * 1.2, DECK + 1.2, -9.05], { r: FLOOR, aim: [-30 + i * 12, 58] });
    // Three tall slabs with gaps that let the beams behind them through, plus angled side panels.
    for (const x of [-4.7, 0, 4.7]) k.add('screen', 'screens', [x, DECK + 6.4, -9.9], { s: [4.2, 9.6, 0.2], content: 'show' });
    k.mirror((s) => {
      k.add('screen', 'screens', [s * 9.9, DECK + 4.8, -9.2], { r: [0, s * -14, 0], s: [3.6, 6.8, 0.2], content: 'show' });
      k.add('screen', 'screens', [s * 14.4, DECK + 3.6, -7.9], { r: [0, s * -22, 0], s: [3.4, 4.8, 0.2], content: 'show' });
    });
    k.add('screen', 'fascia', [0, DECK + 1.72, -6.4], { s: [4.5, 0.92, 0.06], content: 'show' });
    k.add('barrier', 'barrier', [0, 0, 4.4], { s: [64, 1, 1] });
    return { id: 'festival', items: k.items };
  },
};
