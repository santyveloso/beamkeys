/** Close on the lamps of the Pendulum: the lens rides on the block while the row opens in an arc, lamp after lamp. Times are beats. */
const smooth = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); }, TAU = Math.PI * 2;
const COLD = [0.8, 0.91, 1], RED = [1, 0.02, 0.03];
const still = (pos, look, more = {}) => ({ ride: true, pos, look, fov: [[0, 50]], roll: [[0, 0]], focus: [[0, 4]], aperture: [[0, 0.03]], hand: [[0, 0.004]], ...more });
export default {
  stage: 'monolith', bpm: 128, beats: 48, shutter: 0.55, people: [], hits: [], cues: [], voices: {}, wears: {},
  palette: [[0, 0], [36, 7]],
  hang: [[0, 0.1, 0.25, 0.2, 0], [12, 0.05, 0.1, 0.08, 0], [28, 0.05, -0.1, -0.1, 0], [36, 0.2, -0.2, -0.2, 0], [48, 0.21, 0.2, 0.25, 0]],
  faders: { lines: [[0, 0.5]], screen: [[0, 0.5]], washes: [[0, 0]], side: [[0, 0]] },
  lamps(row, u, b) {
    const front = row.endsWith('ront'), out = front ? 1 : -1, top = row.startsWith('top');
    // One: from the tip backwards, each lamp wakes looking outwards and swings down through the arc.
    if (b < 12) { const t = b - 0.6 - u * 9, k = smooth(0, 1.6, t); return { arc: out * (1.25 - 1.25 * k + 0.8 * Math.sin(Math.max(0, t - 1.6) * 1.25)), lean: 0.35 * (1 - k), level: top ? 0 : t < 0 ? 0 : 0.35 + 0.65 * Math.exp(-t * 0.55), color: COLD }; }
    // Two: from between the rows, ribs that open and close and travel.
    if (b < 20) { const w = Math.sin(TAU * ((b - 12) / 4 - u * 1.2)); return { arc: out * (0.55 + 0.5 * w), level: top ? 0 : 0.4 + 0.6 * smooth(-0.2, 1, w), color: COLD }; }
    // Three: one lamp looks up into the lens, and its neighbours follow.
    if (b < 28) { const w = smooth(0, 1, 0.5 + 0.5 * Math.sin(TAU * ((b - 20) / 4 - u * 2.2) - 1.2)); return { arc: out * (-0.3 + 1.7 * w), lean: -0.25 + 0.5 * w, level: top ? 0 : 0.75, color: COLD }; }
    // Four: over the top, along the cables.
    if (b < 36) { const w = Math.sin(TAU * ((b - 28) / 4 - u * 1.4)); return { arc: out * (0.15 + 0.65 * w), level: top ? 0.35 + 0.65 * smooth(-0.3, 1, w) : 0.25, color: COLD }; }
    // Five: end on, both rows, red, the whole wave.
    const w = Math.sin(TAU * ((b - 36) / 4 - u * 1)), v = Math.sin(TAU * ((b - 36) / 4 - u * 1) + (top ? Math.PI : 0)); return { arc: out * (0.7 + 0.75 * (top ? v : w)), level: 0.35 + 0.65 * smooth(-0.4, 1, top ? v : w), color: RED };
  },
  shots: [
    { from: 0, ...still([[0, -10.6, -3.5, 3.5], [1.2, -10.2, -3.6, 3.5], [11, 8.6, -3.9, 3.9], [12, 10.4, -4, 4]], [[0, -11.8, -3.05, 2.1], [1.2, -11.8, -3.05, 2.1], [5, -7.5, -3.4, 1.3], [12, 2, -4, 0.6]], { fov: [[0, 34], [4, 52], [12, 62]], focus: [[0, 1.9], [4, 3.2], [12, 7]], aperture: [[0, 0.035], [12, 0.02]], roll: [[0, -6], [12, 5]] }) },
    { from: 12, ...still([[12, -14, -4.4, 0], [20, 2, -4.9, 0]], [[12, 0, -3.6, 0], [20, 14, -4.1, 0]], { fov: [[12, 68], [20, 76]], focus: [[12, 10]], aperture: [[12, 0.008]], roll: [[12, -10], [20, 10]] }) },
    { from: 20, ...still([[20, 1.4, -3.9, 4.4], [28, -1.6, -3.7, 4.0]], [[20, 0.3, -3.55, 2.2], [28, -0.6, -3.55, 2.2]], { fov: [[20, 30], [28, 34]], focus: [[20, 2.4], [28, 2.2]], aperture: [[20, 0.045]] }) },
    { from: 28, ...still([[28, 12.6, 3.7, 4.2], [36, -4, 4.6, 4.8]], [[28, 4, 3, 1.5], [36, -13, 3.2, 1]], { fov: [[28, 54], [36, 62]], focus: [[28, 5]], aperture: [[28, 0.02]], roll: [[28, 8], [36, -6]] }) },
    { from: 36, ...still([[36, -13.6, -3.6, 3.4], [48, -21, -1.5, 7]], [[36, 0, -3, 1], [48, 0, -0.5, 0]], { fov: [[36, 58], [48, 60]], focus: [[36, 5], [48, 14]], aperture: [[36, 0.02]], roll: [[36, -8], [48, 0]] }) },
  ],
};
