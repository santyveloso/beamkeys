/** One line. The block hangs level, one row of lamps is lit, and the lens slides backwards inside that row, dead straight. It starts on the farthest lamp; the others were on all along and come into view as it passes, twice as fast every seven beats. */
import lens from './lens.mjs';
const smooth = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); }, TAU = Math.PI * 2, RED = [1, 0.02, 0.03];
const GAP = 24 * 0.97 / 22, FIRST = 10.5 * GAP, HOLD = 3.05, DOUBLE = 7, Y = -3.47, Z = 2.214 + 0.4, END = -16.4;
/** Where the slider stands: a lamp every two beats at first, then faster and faster; past the last lamp it glides to a stop. */
const passed = (b) => (0.5 * DOUBLE / Math.LN2) * (2 ** (Math.max(0, b - HOLD) / DOUBLE) - 1), START = FIRST - 0.78, OUT = HOLD + DOUBLE * Math.log2(1 + (22 * Math.LN2) / (0.5 * DOUBLE)), xOut = START - passed(OUT) * GAP, vOut = 0.5 * 2 ** ((OUT - HOLD) / DOUBLE) * GAP;
const at = (b) => { if (b <= OUT) return START - passed(b) * GAP; const far = xOut - END, k = vOut / far; return END + far * Math.exp(-k * (b - OUT)); };
const BEATS = 36, rail = Array.from({ length: BEATS * 4 + 1 }, (_, i) => i / 4);
export default {
  ...lens, beats: BEATS, open: 2, glass: { streak: 0.35, barrel: 0, fall: 0.4, tint: [1, 0.08, 0.06] }, palette: [[0, 7]], hang: [[0, 0, 0, 0, 0.8]],
  faders: { lines: [[0, 0], [OUT - 3, 0.05], [OUT + 5, 0.7]], screen: [[0, 0]], washes: [[0, 0]], side: [[0, 0]] },
  lamps(row, u, b) {
    if (row === 'front') { const w = Math.sin(TAU * (b / 4 - u * 1.5)); const past = (u - 0.5) * 24 - at(b), kick = b > OUT ? 0.72 + 0.28 * Math.exp(-3 * (b % 1)) : 0.85; return { arc: 1.2 * w, level: 0.66 * kick * (0.35 + 0.65 * smooth(0.1, 0.9, Math.abs(past))), color: RED }; }
    // The top of the block stays dark, and only starts to breathe when the whole line has been seen.
    if (row === 'topFront') return { arc: 1.0 * Math.sin(TAU * (b / 4 - u * 1.5)), level: 0.4 * smooth(OUT + 2, OUT + 8, b), color: RED };
    return { arc: 0, level: 0 };
  },
  shots: [{
    from: 0, ride: true, hand: [[0, 0]], roll: [[0, 0]], mm: [[0, 18]], stop: [[0, 16], [1.8, 2], [BEATS - 3, 2], [BEATS, 22]],
    pos: rail.map((b) => [b, at(b), Y, Z]), look: rail.map((b) => [b, at(b) + 10, Y, Z]), pull: rail.map((b) => [b, at(b) + 0.95 + 5 * smooth(6, OUT + 3, b), Y, Z]),
  }],
};
