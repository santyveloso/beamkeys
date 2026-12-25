/** The Pendulum through real glass: long anamorphic lenses, wide open, and somebody pulling focus from lamp to lamp. Times are beats. */
import arc from './arc.mjs';
const smooth = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); }, TAU = Math.PI * 2, COLD = [0.8, 0.91, 1], RED = [1, 0.02, 0.03], WARM = [1, 0.62, 0.3];
/** Where lamp i of a row hangs, in the block's own frame. */
const lamp = (i, front = true) => [((i + 0.5) / 22 * 2 - 1) * 0.97 * 12, -3.6, front ? 2.2 : -2.2];
const shot = (from, pos, look, mm, pull, more = {}) => ({ from, ride: true, pos, look, mm, pull, stop: [[from, 1.4]], roll: [[from, 0]], hand: [[from, 0.003]], ...more });
export default {
  ...arc, beats: 56, open: 1.4, shutter: 0.5, glass: { streak: 0.5, barrel: 0.07, fall: 0.45 },
  palette: [[0, 0], [44, 7]],
  hang: [[0, 0.1, 0.25, 0.2, 0], [20, 0.05, 0.1, 0.08, 0], [36, 0.05, -0.1, -0.1, 0], [44, 0.2, -0.2, -0.2, 0], [56, 0.21, 0.2, 0.25, 0]],
  faders: { lines: [[0, 0.8]], screen: [[0, 0.7]], washes: [[0, 0]], side: [[0, 0]] },
  lamps(row, u, b) {
    const front = row.endsWith('ront'), out = front ? 1 : -1, top = row.startsWith('top'), n = Math.round(u * 22 - 0.5);
    if (b < 12) { const w = Math.sin(TAU * (b / 6 - u * 1.3)); return { arc: out * (0.3 + 0.6 * w), lean: -0.95 + 0.25 * w, level: top ? 0 : (0.3 + 0.5 * smooth(-0.6, 1, w)) * smooth(0, 1, b - 0.2), color: COLD }; }
    // The lamp in focus is the one that swings.
    if (b < 22) { const t = b - 12.4 - u * 9, k = smooth(0, 1.5, t); return { arc: out * (1.3 - 1.3 * k + 0.7 * Math.sin(Math.max(0, t - 1.5) * 1.2)), lean: 0.3 * (1 - k), level: top || t < 0 ? 0 : 0.35 + 0.6 * Math.exp(-t * 0.6), color: COLD }; }
    if (b < 30) { const w = Math.sin(TAU * ((b - 22) / 4 - u * 1.5)); return { arc: out * (0.45 + 0.75 * w), lean: -0.35, level: top ? 0 : 0.3 + 0.55 * smooth(-0.2, 1, w), color: COLD }; }
    if (b < 36) { const w = Math.sin(TAU * ((b - 30) / 3 - u * 1.2)); return { arc: out * (0.6 + 0.5 * w), level: top ? 0 : 0.35 + 0.6 * smooth(-0.2, 1, w), color: COLD }; }
    if (b < 44) { const w = smooth(0, 1, 0.5 + 0.5 * Math.sin(TAU * ((b - 36) / 4 - (n - 10) * 0.14) - 1.4)); return { arc: out * (-0.2 + 1.55 * w), lean: -0.2 + 0.35 * w, level: top ? 0 : 0.5, color: WARM }; }
    const w = Math.sin(TAU * ((b - 44) / 4 - u) + (top ? Math.PI : 0)); return { arc: out * (0.7 + 0.75 * w), level: 0.35 + 0.65 * smooth(-0.4, 1, w), color: RED };
  },
  shots: [
    // The iris opens on circles of light; then the hand finds the first lamp.
    shot(0, [[0, -15.6, -4.5, 3.9], [12, -15, -4.2, 3.5]], [[0, -9.8, -3.75, 2.1], [12, -9.4, -3.7, 2.1]], [[0, 65], [12, 70]], [[0, -13.9, -4.1, 3], [4.5, -13.9, -4.1, 3], [6.6, ...lamp(0)], [8.4, ...lamp(0)], [10.6, ...lamp(12)]], { stop: [[0, 16], [2.6, 1.4], [12, 1.4]], roll: [[0, -4], [12, 1]] }),
    // Back along the row on a slider, focus handed from lamp to lamp.
    shot(12, [[12, -9.4, -4.1, 3.6], [22, 9.4, -4.3, 4]], [[12, -11.9, -3.65, 2], [22, 3.5, -4.0, 1.4]], [[12, 40], [22, 32]], [[12, ...lamp(0)], [13.4, ...lamp(1)], [14.2, ...lamp(4)], [15.4, ...lamp(4)], [16.2, ...lamp(8)], [17.4, ...lamp(8)], [18.2, ...lamp(12)], [19.4, ...lamp(12)], [20.4, ...lamp(17)]], { roll: [[12, -5], [22, 4]] }),
    // Long lens down both rows: everything stacks, and focus travels to the far end and back.
    shot(22, [[22, -17.5, -4.9, 4.3], [30, -16.6, -4.6, 3.7]], [[22, -4, -3.95, 2.1], [30, -4, -3.9, 2.1]], [[22, 85]], [[22, ...lamp(0)], [23.5, ...lamp(0)], [26, ...lamp(21)], [27.2, ...lamp(21)], [29.2, ...lamp(3)]]),
    // Dolly zoom between the ribs.
    shot(30, [[30, -18.6, -4.9, 0], [36, -9.6, -4.9, 0]], [[30, 12, -4.3, 0], [36, 12, -4.1, 0]], [[30, 36], [36, 16]], [[30, ...lamp(6)], [36, ...lamp(6)]], { roll: [[30, 0], [36, 0]] }),
    // One lamp, very close. It turns its eye to the lens.
    shot(36, [[36, 1.9, -4.1, 5.1], [44, -0.2, -3.9, 4.7]], [[36, 0.6, -3.75, 2.2], [44, -0.6, -3.5, 2.2]], [[36, 50], [44, 58]], [[36, ...lamp(13)], [37.2, ...lamp(13)], [39, ...lamp(10)], [44, ...lamp(10)]], { roll: [[36, 3], [44, -2]] }),
    // Out along the end of the block, and the iris closes.
    shot(44, [[44, -14, -4.1, 3.7], [56, -18.4, -2.6, 7.4]], [[44, -6, -3.6, 1.8], [50, 0, -3.1, 1], [56, -1, -1.6, 0]], [[44, 45], [56, 20]], [[44, ...lamp(1)], [46, ...lamp(1)], [48.5, ...lamp(14)], [52, ...lamp(6)]], { stop: [[44, 1.4], [53.5, 1.4], [56, 22]], roll: [[44, -7], [56, 0]] }),
  ],
};
