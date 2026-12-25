/** The teaser: a machine that bends the room around one person who never moves. Every lean is answered by the opposite lean; the picture folds in half where the song turns. Cuts fall only where the song turns: every eight beats, and once at the lean and its answer. Times are beats, 128 a minute. */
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

const GAP = 24 * 0.97 / 22;
/** The riff of the drop in sixteenths, two bars, as measured in the song. Each stab lights another third of the lamps, so the rhythm travels and the room does not flash. */
const RIFF = [0.5, 0, 0, 0.6, 0.5, 0, 0.9, 0, 0.9, 0.9, 0, 0, 1, 0, 0, 0.9, 0.6, 0, 1, 0, 0.9, 0.7, 0, 0, 1, 0, 0, 0.7, 0.6, 0, 0.7, 0];
const HITS = RIFF.flatMap((v, i) => (v ? [[i / 4, v]] : []));
const riff = (u, b, from = 32) => { const t = (((b - from) % 8) + 8) % 8, third = Math.floor(u * 21.99) % 3; let e = 0; HITS.forEach(([at, v], i) => { if (i % 3 !== third) return; let d = t - at; if (d < 0) d += 8; e = Math.max(e, v * Math.exp(-4.5 * d)); }); return 0.1 + 1.15 * e; };

export default {
  ...pendulum, beats: 86, open: 2, glass: { streak: 0.45, barrel: 0, fall: 0.35, tint: [0.35, 0.5, 1] }, cues: [], hits: [[32, 0.8]],
  palette: [[0, 0], [32, 7]], hang: [[0, 0, 0, 0, 0]],
  faders: {
    lines: [[0, 0], [0.5, 0], [4, 2.4], [8, 2.4], [8.01, 1], [16, 1.4], [23.7, 1.4], [24, 1.2], [28, 0.6], [31.9, 0.6], [32, 0.5], [39.97, 0.6], [40, 2.4], [47.9, 1.6], [48, 1.2], [64, 1.4], [71.97, 1.6], [72, 0.5], [73.97, 0.5], [74, 1.4], [78, 2.2], [79.97, 2.6], [80, 0.35], [83.9, 0.25], [84, 0]],
    screen: [[0, 0]], washes: [[0, 0]], side: [[0, 0]], belly: [[0, 1]], back: [[0, 1]],
    solo: [[0, 0], [27.98, 0], [28, 0.7], [31.95, 0.9], [31.97, 0], [79.98, 0], [80, 0.8], [83.97, 0.8], [84, 0]],
  },
  lamps: dark,
  shots: [
    // It sleeps over somebody.
    still(0, { mm: [[0, 15]], stop: [[0, 16], [1.5, 2]], pos: [[0, 0, 1.3, 21], [8, 0, 1.3, 18]], look: one(0, [0, 3.6, -2]), pull: one(0, [0, 1.4, -1.6]), hang: [[0, 0, 0, 0, -6], [6.5, 0, 0, 0, -6], [8, 0, 0, 0.05, -5.8]] }),
    // It wakes: one slow lean, left and over to the right, the lamps opening from the middle.
    front(8, 0, { mm: [[8, 15], [16, 17.5]], hang: [[8, 0, 0, 0.05, -2.4], [11, 0, 0, 0.24, -2.4], [16, 0, 0, -0.24, -2.4]], lamps: (r, u, b) => (top(r) ? OFF : { arc: 0.15 * out(r), lean: fan(u, 2.3) * smooth(9, 14, b), level: 0.5 * smooth(0, 0.12, (b - 8) / 6 - Math.abs(u - 0.5)), color: BONE }) }),
    // The same turn from above, where the cables are.
    still(16, { mm: [[16, 13], [24, 15]], pos: one(0, [0, 27, -1.99]), look: one(0, [0, 0, -2]), pull: one(0, [0, 12, -2]), roll: [[16, -8], [24, 26]], hang: [[16, 0, 0.12, 0, -3.5], [24, 0, -0.3, 0, -5]], lamps: (r, u, b) => (top(r) ? OFF : { arc: out(r) * (0.75 + 0.35 * sin(TAU * (b / 4 + u))), lean: 0, level: 0.55, color: r === 'front' ? ICE : BONE }) }),
    // No music. The brake lets go and the edge of the block sinks through the picture.
    still(24, { mm: [[24, 24], [28, 22]], stop: [[0, 2.8]], pos: one(0, [-15.4, 17.6, 7.2]), look: one(0, [-8.8, 17.4, -0.4]), pull: one(0, [-9.3, 18.4, -0.4]), hang: [[24, 0, 0, 0, 0.7], [24.5, 0, 0, 0, 0.7], [28, 0, 0, 0.2, -2.6]], lamps: (r, u, b) => (top(r) && Math.abs(u - 0.115) < 0.1 ? { arc: -0.08 * out(r), lean: (0.115 - u) * 1.5, level: 0.3 * smooth(24, 24.6, b), color: ICE } : OFF) }),
    still(28, { mm: [[28, 15], [32, 19]], pos: one(0, [0, 0.35, 5.4]), look: one(0, [0, 2.6, -2]), pull: one(0, [0, 1.4, -1.6]), hang: [[28, 0, 0, 0.2, -5], [31.35, 0, 0, 0, -8.7], [32, 0, 0, 0, -8.7]] }),
    // The drop goes straight in among the lamps: two go by on every beat.
    still(32, { ride: true, fold: [-1, 0], mm: [[0, 14]], stop: [[0, 4]], pos: [[32, 10.5 * GAP - 2.4, -4.02, 1.25], [40, 10.5 * GAP - 2.4 - 16 * GAP, -4.02, 1.25]], look: [[32, 10.5 * GAP + 7.6, -4.02, 1.25], [40, 10.5 * GAP + 7.6 - 16 * GAP, -4.02, 1.25]], pull: [[32, 10.5 * GAP, -4.02, 1.25], [40, 10.5 * GAP + 2.5 - 16 * GAP, -4.02, 1.25]], hang: one(0, [0, 0, 0, 0.8]), lamps: (r, u, b) => (top(r) ? OFF : { lean: -0.45, arc: out(r) * (0.45 + 0.75 * sin(TAU * (b / 4 - u * 1.5))), level: 0.22 + 0.62 * riff(u, b), color: RED }) }),
    // And out of it: the lean, folded both ways, is an eye, and it opens.
    still(40, { fold: [1, 1], mm: [[40, 14], [48, 18]], pos: one(0, [0, 5.6, 20]), look: one(0, [0, 5.6, -2]), pull: one(0, [0, 8, 0]), hang: [[40, 0, 0, 0.38, -3.4], [40.6, 0, 0, 0.36, -3.2], [44, 0, 0, 0.1, -2.4], [48, 0, 0, -0.16, -2.4]], lamps: (r, u, b) => ({ arc: (top(r) ? 0.3 : 0.12) * out(r), lean: fan(u, top(r) ? 2.2 : 2.9) * (0.1 + 0.9 * smooth(40, 41, b)), level: top(r) ? 0.4 : 1.8 * riff(Math.abs(u - 0.5) * 2, b), color: RED }) }),
    // Whoever stands there.
    still(48, { mm: [[48, 18], [56, 21]], hand: [[0, 0.004]], pos: [[48, 0.6, 1.75, 5.2], [56, -0.4, 1.75, 4.6]], look: one(0, [0, 3, -4]), pull: [[48, 0, 1.6, -1.6], [51, 0, 1.6, -1.6], [53, 0, 6, -4]], hang: [[48, 0, 0, 0.22, -6.8], [52, 0, 0, 0, -8.2], [56, 0, 0, -0.2, -6.8]], lamps: (r, u, b) => (r === 'rear' ? { arc: -0.45 + 0.3 * sin((TAU * b) / 8), lean: 0.95 * Math.cos((TAU * (b - 48)) / 16) + 0.25 * sin(TAU * (b / 4 - u)), level: 1.5 * riff(u, b), color: RED } : OFF) }),
    // It leans at us, and answers itself: one move from side to side, and the colour runs down the row on the bar.
    front(56, 0, { pos: [[56, -9, 1.1, 13], [64, 9, 1.1, 13]], look: [[56, 1, 10.5, -2], [64, -1, 10.5, -2]], mm: [[56, 15], [60, 14], [64, 16]], roll: [[56, 7], [64, -7]], hang: [[56, 0, 0, 0.42, -2.5], [57, 0, 0, 0.44, -2.5], [63, 0, 0, -0.44, -2.5], [64, 0, 0, -0.46, -2.5]], lamps: (r, u, b) => ({ arc: out(r) * (0.35 + 0.35 * sin((TAU * b) / 4)), lean: -0.35 * Math.cos((TAU * (b - 56)) / 16) + fan(u, 0.9), level: (top(r) ? 0.3 : 0.95) * riff(u, b), color: u < (b - 60) / 0.75 ? ICE : RED }) }),
    // Now it hurries: four beats, four, two, two, one, one. Every cut sits on a stab of the riff and shows something already met.
    still(64, { fold: [1, 1], mm: [[64, 13], [68, 18]], pos: one(0, [0, 0.4, -1.99]), look: one(0, [0, 20, -2]), pull: one(0, [0, 9, -2]), roll: [[64, 24], [68, 66]], hang: [[64, 0, 0, 0, -1], [68, 0, 0, 0, -4]], lamps: (r, u, b) => (top(r) ? OFF : { arc: out(r) * (0.24 * sin(TAU * (b / 8 + Math.abs(u - 0.5) * 1.5)) - 0.42), lean: -fan(u, 1.5), level: 0.2 + 0.42 * riff(u, b), color: r === 'front' ? RED : ICE }) }),
    still(68, { mm: [[68, 13], [72, 14.5]], pos: [[68, 0, 0.9, 13], [72, 0, 0.9, 11.2]], look: one(0, [0, 6.4, -2]), pull: one(0, [0, 3, -1.6]), hang: [[68, 0, 0, -0.42, -4.4], [72, 0, 0, 0.42, -4.4]], lamps: (r, u, b) => ({ arc: out(r) * (top(r) ? 0.3 : 0.2), lean: fan(u, 2.4), level: (top(r) ? 0.5 : 1.3) * riff(top(r) ? 1 - u : u, b), color: r === 'rear' ? ICE : RED }) }),
    // Back among the lamps, twice as fast.
    still(72, { ride: true, fold: [-1, 0], mm: [[0, 14]], stop: [[0, 4]], pos: [[72, 10.5 * GAP - 4.5 * GAP, -4.02, 1.25], [74, 10.5 * GAP - 12.5 * GAP, -4.02, 1.25]], look: [[72, 16 * GAP, -4.02, 1.25], [74, 8 * GAP, -4.02, 1.25]], pull: [[72, 8.5 * GAP, -4.02, 1.25], [74, 0.5 * GAP, -4.02, 1.25]], hang: one(0, [0, 0, 0, 0.8]), lamps: (r, u, b) => (top(r) ? OFF : { lean: -0.45, arc: out(r) * (0.45 + 0.75 * sin(TAU * (b / 4 - u * 1.5))), level: 0.3 + 0.62 * riff(u, b), color: RED }) }),
    still(74, { mm: [[74, 21], [76, 24]], pos: [[74, 0.3, 1.75, 4.8], [76, 0, 1.75, 4.2]], look: one(0, [0, 3, -4]), pull: one(0, [0, 1.6, -1.6]), hang: [[74, 0, 0, 0.16, -7.4], [76, 0, 0, 0, -8.4]], lamps: (r, u, b) => (r === 'rear' ? { arc: -0.4, lean: fan(u, -1.4), level: 1.5 * riff(u, b), color: RED } : OFF) }),
    ...[0, 1].map((k) => front(76 + k, 0, { pos: one(0, [k ? 9 : -9, 1.1, 13]), look: one(0, [k ? -1 : 1, 10.5, -2]), mm: [[76 + k, 14.5], [77 + k, 16.5]], roll: one(0, [k ? -7 : 7]), hang: [[76 + k, 0, 0, k ? -0.36 : 0.36, -2.5], [77 + k, 0, 0, k ? -0.46 : 0.46, -2.5]], lamps: (r, u, b) => ({ arc: out(r) * 0.4, lean: (k ? 1 : -1) * 0.35 + fan(u, 0.9), level: top(r) ? 0.3 : 0.55 + 0.4 * riff(u, b), color: k ? ICE : RED }) })),
    // The eye, and it shuts on the last beat.
    still(78, { fold: [1, 1], mm: [[78, 15], [80, 13]], pos: one(0, [0, 5.6, 20]), look: one(0, [0, 5.6, -2]), pull: one(0, [0, 8, 0]), hang: [[78, 0, 0, 0.16, -2.3], [79.7, 0, 0, 0.42, -4], [80, 0, 0, 0.43, -4.1]], lamps: (r, u, b) => (top(r) ? { arc: 0.3 * out(r), lean: -fan(u, 2.2), level: 0.3, color: BONE } : { arc: 0.15 * out(r), lean: fan(u, 2.8) * Math.cos((TAU * (b - 78)) / 5), level: 1.5 * riff(Math.abs(u - 0.5) * 2, b), color: r === 'front' ? RED : BONE }) }),
    // The song is over. The first picture, burnt red.
    still(80, { mm: [[0, 15]], stop: [[0, 2]], pos: one(0, [0, 1.3, 18]), look: one(0, [0, 3.6, -2]), pull: one(0, [0, 1.4, -1.6]), hang: one(0, [0, 0, 0, -6]) }),
  ],
};
