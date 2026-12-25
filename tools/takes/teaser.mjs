/** The teaser: a machine that bends the room around one person who never moves. Every lean is answered by the opposite lean; the picture folds in half where the song turns. Times are beats, 128 a minute. */
import pendulum from './pendulum.mjs';
const clamp = (x) => Math.min(1, Math.max(0, x)), smooth = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); }, TAU = Math.PI * 2, sin = Math.sin, kick = (b, k = 3) => Math.exp(-k * (((b % 1) + 1) % 1));
const ICE = [0.55, 0.8, 1], BONE = [1, 0.93, 0.84], RED = [1, 0.015, 0.03], OFF = { arc: 0, level: 0 };
const top = (r) => r.startsWith('top'), out = (r) => (/front/i.test(r) ? 1 : -1), dark = () => OFF, one = (at, v) => [[at, ...v]];
const LEFT = 0.21; // twelve degrees
/** One lamp of the front row, for the focus puller. */
const lamp = (i) => [((i + 0.5) / 22 * 2 - 1) * 0.97 * 12, -3.6, 2.2];
const still = (from, o) => ({ from, hand: [[0, 0]], roll: [[0, 0]], stop: [[0, 2]], ...o });
/** Bolted to the block, dead parallel to the row, looking back along it. */
const row = (from, to, x0, x1, o = {}) => still(from, { ride: true, mm: [[0, 20]], ...o, pos: [[from, x0, -3.47, 2.62], [to, x1, -3.47, 2.62]], look: [[from, x0 + 10 * Math.sign(o.back ?? 1), -3.47, 2.62], [to, x1 + 10 * Math.sign(o.back ?? 1), -3.47, 2.62]], pull: [[from, x0 + 2 * Math.sign(o.back ?? 1), -3.47, 2.62], [to, x1 + 6 * Math.sign(o.back ?? 1), -3.47, 2.62]] });
/** From the floor, straight on. The block leans; the lens does not. */
const front = (from, roll, o = {}) => still(from, { mm: [[0, 15]], pos: one(0, [0, 1.4, 17]), look: one(0, [0, 8.6, -2]), pull: one(0, [0, 10, 0]), hang: one(0, [0, 0, roll, -2.5]), ...o });
const fan = (u, k) => (u - 0.5) * k;

export default {
  ...pendulum, beats: 84, open: 2, glass: { streak: 0.45, barrel: 0, fall: 0.35, tint: [0.35, 0.5, 1] }, cues: [], hits: [[40, 0.8], [62, 0.4]],
  palette: [[0, 0], [32, 7]], hang: [[0, 0, 0, 0, 0]],
  faders: {
    lines: [[0, 0], [0.6, 0], [4, 2.4], [6, 2.4], [6.01, 0.5], [18, 0.8], [24, 1.2], [28, 0.5], [31.9, 0.8], [32, 1.6], [38, 1.6], [38.9, 0], [39.98, 0], [40, 2.4], [46, 1], [54, 1.5], [70, 2], [80, 2.6], [82.5, 2.6], [83.2, 0]],
    screen: [[0, 0]], washes: [[0, 0]], side: [[0, 0]], belly: [[0, 1]], back: [[0, 1]],
    solo: [[0, 0], [27.98, 0], [28, 0.7], [31.95, 0.9], [31.97, 0], [79.98, 0], [80, 0.8], [82.4, 0.8], [83, 0]],
  },
  lamps: dark,
  shots: [
    // The build. Cold.
    still(0, { mm: [[0, 15]], stop: [[0, 16], [2, 2]], pos: [[0, 0, 1.3, 21], [6, 0, 1.3, 18.5]], look: one(0, [0, 3.6, -2]), pull: one(0, [0, 1.4, -1.6]), hang: one(0, [0, 0, 0, -6]), lamps: dark }),
    row(6, 12, 9.7, -2, { hang: [[6, 0, 0, 0.1, 0], [12, 0, 0, LEFT, 0]], lamps: (r, u, b) => (r === 'front' ? { arc: 1.1 * sin(TAU * (b / 4 - u * 1.4)), level: 0.55, color: BONE } : OFF) }),
    front(12, -LEFT, { mm: [[12, 16], [16, 18]], hang: [[12, 0, 0, -0.14, -2], [16, 0, 0, -0.26, -2]], lamps: (r, u, b) => (top(r) ? OFF : { arc: 0.15 * out(r), lean: fan(u, 2.3) * smooth(12, 15, b), level: 0.5 * smooth(0, 0.12, (b - 12) / 2.2 - Math.abs(u - 0.5)), color: BONE }) }),
    front(16, LEFT, { mm: [[16, 16], [20, 18]], hang: [[16, 0, 0, 0.14, -2], [20, 0, 0, 0.26, -2]], lamps: (r, u, b) => (top(r) ? OFF : { arc: 0.15 * out(r), lean: fan(u, 2.3) * (1 - 0.9 * smooth(16, 19.5, b)), level: 0.5, color: ICE }) }),
    still(20, { mm: [[0, 13]], pos: one(0, [0, 27, -1.99]), look: one(0, [0, 0, -2]), pull: one(0, [0, 12, -2]), roll: [[20, 0], [24, 24]], hang: [[20, 0, 0.1, 0, -4.5], [24, 0, -0.32, 0, -5.5]], lamps: (r, u, b) => (top(r) ? OFF : { arc: out(r) * (0.75 + 0.35 * sin(TAU * (b / 4 + u))), lean: 0, level: 0.5, color: r === 'front' ? ICE : BONE }) }),
    // No music. Steel.
    still(24, { mm: [[24, 32], [28, 28]], stop: [[0, 2.8]], pos: one(0, [-15.5, 18.4, 7.5]), look: [[24, -9, 20.4, -0.4], [28, -9, 18.6, -0.4]], pull: [[24, -9.3, 24, -0.2], [25, -9.3, 24, -0.2], [27, -9.3, 17, 0.4]], hang: [[24, 0, 0, 0, 0.6], [25, 0, 0, 0.05, 0.3], [28, 0, 0, 0.3, -3]], lamps: (r, u, b) => (top(r) && Math.abs(u - 0.115) < 0.1 ? { arc: -0.08 * out(r), lean: (0.115 - u) * 1.5, level: 0.3 * smooth(24, 24.6, b), color: ICE } : OFF) }),
    still(28, { mm: [[28, 15], [32, 19]], pos: one(0, [0, 0.35, 5.4]), look: one(0, [0, 2.6, -2]), pull: one(0, [0, 1.4, -1.6]), hang: [[28, 0, 0, 0.2, -5], [31.4, 0, 0, 0, -8.7], [32, 0, 0, 0, -8.7]], lamps: dark }),
    // The last climb. The room turns red and starts to click from side to side.
    front(32, 0.35, { fold: [1, 0], hang: [[32, 0, 0, 0.2, -2], [35, 0, 0, 0.42, -2]], lamps: (r, u, b) => (top(r) ? OFF : { arc: 0.1 * out(r), lean: fan(u, 1.9) * smooth(32, 34.5, b), level: 0.6 * smooth(31.8, 33, b), color: RED }) }),
    ...[[35, -0.38], [36, 0.38], [37, -0.38], [37.5, 0.38], [38, -0.38]].map(([at, roll]) => front(at, roll, { mm: [[at, 15], [at + 1, 19]], hang: [[at, 0, 0, roll * 0.7, -2], [at + 0.5, 0, 0, roll, -2], [at + 1, 0, 0, roll * 1.04, -2]], lamps: (r, u, b) => (top(r) ? OFF : { arc: 0.1 * out(r), lean: fan(u, 1.6) - roll * 1.5, level: 0.62, color: RED }) })),
    still(38.5, { mm: [[38.5, 24], [40, 14]], pos: one(0, [0, 0.5, -1.99]), look: one(0, [0, 20, -2]), pull: one(0, [0, 10, -2]), roll: [[38.5, 0], [40, 14]], hang: one(0, [0, 0, 0, -1]), lamps: (r, u, b) => (top(r) ? OFF : { arc: -0.19 * out(r), lean: -Math.atan((u - 0.5) * 24 / 10), level: 0.2 * (1 - smooth(39.1, 39.8, b)), color: BONE }) }),
    // The drop.
    // An eye: the lean, folded both ways, is a diamond, and it opens on the first beat.
    still(40, { fold: [1, 1], mm: [[40, 13], [44, 15.5]], pos: one(0, [0, 5.6, 20]), look: one(0, [0, 5.6, -2]), pull: one(0, [0, 8, 0]), hang: [[40, 0, 0, 0.36, -3.2], [41, 0, 0, 0.33, -2.8], [44, 0, 0, 0.12, -2.2]], lamps: (r, u, b) => ({ arc: (top(r) ? 0.3 : 0.12) * out(r), lean: fan(u, top(r) ? 2.2 : 2.9) * (0.1 + 0.9 * smooth(40, 41.6, b)), level: top(r) ? 0.3 : 0.7 + 0.25 * kick(b), color: RED }) }),
    row(44, 48, 10.2, -7, { hang: [[44, 0, 0, 0.2, 0], [48, 0, 0, 0.38, 0]], lamps: (r, u, b) => (r === 'front' ? { arc: 1.2 * sin(TAU * (b / 4 - u * 1.5)), level: 0.5, color: (Math.floor(u * 22) + Math.floor(b)) % 4 === 0 ? BONE : RED } : OFF) }),
    row(48, 52, -10.2, 7, { back: -1, hang: [[48, 0, 0, -0.2, 0], [52, 0, 0, -0.38, 0]], lamps: (r, u, b) => (r === 'front' ? { arc: -1.2 * sin(TAU * (b / 4 + u * 1.5)), level: 0.5, color: (Math.floor(u * 22) + Math.floor(b)) % 4 === 0 ? BONE : ICE } : OFF) }),
    // From the floor, straight up, folded twice: the rows of lamps turn into a flower.
    still(52, { fold: [1, 1], mm: [[52, 13], [58, 20]], pos: one(0, [0, 0.4, -1.99]), look: one(0, [0, 20, -2]), pull: one(0, [0, 9, -2]), roll: [[52, 22], [58, 68]], hang: [[52, 0, 0, 0, -1], [58, 0, 0, 0, -4]], lamps: (r, u, b) => (top(r) ? OFF : { arc: out(r) * (0.24 * sin(TAU * (b / 4 + Math.abs(u - 0.5) * 1.5)) - 0.42), lean: -fan(u, 1.5), level: 0.42, color: r === 'front' ? RED : ICE }) }),
    still(58, { mm: [[58, 18], [64, 22]], hand: [[0, 0.006]], pos: [[58, 0.7, 1.75, 5.2], [64, -0.5, 1.75, 4.6]], look: one(0, [0, 3, -4]), pull: [[58, 0, 1.6, -1.6], [60.5, 0, 1.6, -1.6], [62.5, 0, 6, -4]], hang: [[58, 0, 0, 0.3, -5], [62, 0, 0, 0, -8.4], [64, 0, 0, -0.08, -8.4]], lamps: (r, u, b) => (r === 'rear' ? { arc: -0.45 + 0.3 * sin((TAU * b) / 8), lean: fan(u, 1.2) + 0.5 * sin(TAU * (b / 8 - u * 0.5)), level: 0.85, color: RED } : OFF) }),
    ...[0, 1, 2, 3].map((k) => front(64 + k, k % 2 ? -0.42 : 0.42, { pos: one(0, [k % 2 ? 9 : -9, 1.1, 13]), look: one(0, [k % 2 ? -1 : 1, 10.5, -2]), mm: [[64 + k, 14], [65 + k, 17]], roll: one(0, [k % 2 ? -8 : 8]), lamps: (r, u, b) => ({ arc: out(r) * (0.2 + 0.7 * smooth(0, 0.7, b % 1)), lean: (k % 2 ? 1 : -1) * 0.35 + fan(u, 0.9), level: top(r) ? 0.3 : 0.6, color: k > 1 ? ICE : RED }) })),
    still(68, { fold: [1, 1], mm: [[68, 13], [80, 17]], pos: [[68, 0, 5.6, 21], [80, 0, 5.6, 12.5]], look: one(0, [0, 5.6, -2]), pull: one(0, [0, 8, 0]), hang: [[68, 0, 0, 0, -3], [72, 0, 0, 0.34, -3], [76, 0, 0, -0.34, -3], [80, 0, 0, 0, -3]], lamps: (r, u, b) => (top(r) ? { arc: 0.3 * out(r), lean: -fan(u, 2.2) * sin((TAU * (b - 68)) / 8), level: 0.35, color: BONE } : { arc: 0.2 * out(r), lean: fan(u, 2.8) * Math.cos((TAU * (b - 68)) / 8) + 0.35 * sin(TAU * (b / 4 - Math.abs(u - 0.5) * 2)), level: 0.5 + 0.25 * kick(b), color: r === 'front' ? RED : BONE }) }),
    // The first picture again, burnt red.
    still(80, { mm: [[0, 15]], stop: [[0, 2], [82, 2], [83.5, 22]], pos: one(0, [0, 1.3, 18.5]), look: one(0, [0, 3.6, -2]), pull: one(0, [0, 1.4, -1.6]), hang: one(0, [0, 0, 0, -6]), lamps: dark }),
  ],
};
