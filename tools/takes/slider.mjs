/** A slider under the lamps, parallel to the block and to its lean. The lens looks back along the row while it travels, so every lamp enters over its shoulder. One move. Times are beats. */
import lens from './lens.mjs';
const smooth = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); }, TAU = Math.PI * 2, COLD = [0.8, 0.91, 1];
const lamp = (i) => [((i + 0.5) / 22 * 2 - 1) * 0.97 * 12, -3.6, 2.2];
/** Where the slider is, along the block. */
const RAIL = [[0, 8.6], [2, 8], [26, -12.8], [36, -14.8]];
const rail = (b) => { let i = 0; while (i < RAIL.length - 2 && RAIL[i + 1][0] <= b) i++; const [p, q] = [RAIL[i], RAIL[i + 1]]; return p[1] + (q[1] - p[1]) * Math.min(1, (b - p[0]) / (q[0] - p[0])); };
export default {
  ...lens, beats: 36, palette: [[0, 0]],
  hang: [[0, 0.21, 0.36, 0.33, 0], [36, 0.17, 0.3, 0.27, 0]],
  faders: { lines: [[0, 0.8]], screen: [[0, 0.8]], washes: [[0, 0]], side: [[0, 0]] },
  lamps(row, u, b) {
    if (row.startsWith('top')) return { arc: 0, level: 0 };
    const out = row === 'front' ? 1 : -1, x = (u - 0.5) * 24, past = x - rail(b); // metres since the lens went by
    // It wakes as the lens passes, thrown outwards, and falls through the arc. Later the whole row rolls as one wave.
    const k = smooth(-0.6, 4.2, past), wave = Math.sin(TAU * (b / 4 - u * 1.25)), roll = smooth(2.5, 9, past) * (0.55 + 0.45 * smooth(24, 28, b));
    return { arc: out * ((1.35 * (1 - k) + 0.12) * (1 - roll) + roll * (0.5 + 0.72 * wave)), lean: -0.3 * (1 - k) - 0.22 * roll, level: smooth(-0.6, 0.3, past) * (0.34 + 0.6 * Math.exp(-Math.max(0, past) * 0.35) + 0.3 * roll * smooth(-0.2, 1, wave)) * smooth(0, 0.8, b), color: COLD };
  },
  shots: [{
    from: 0, ride: true, hand: [[0, 0.002]],
    pos: [[0, 8.6, -4.95, 3.3], [2, 8, -4.95, 3.3], [26, -12.8, -5, 3.6], [36, -14.8, -4.8, 4]],
    look: [[0, 14, -3.95, 1.9], [2, 13.4, -3.95, 1.9], [26, -6, -4.15, 1.9], [36, -5, -4.2, 1.8]],
    mm: [[0, 25], [16, 25], [36, 42]], roll: [[0, 0]], stop: [[0, 16], [1.6, 1.4], [32.5, 1.4], [36, 22]],
    pull: [[0, ...lamp(21)], [3, ...lamp(21)], [8, ...lamp(16)], [12, ...lamp(12)], [16, ...lamp(9)], [20, ...lamp(5)], [25, ...lamp(1)], [27, ...lamp(1)], [29.5, ...lamp(18)], [31, ...lamp(18)], [33, ...lamp(2)]],
  }],
};
