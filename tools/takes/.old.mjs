/** The teaser: a machine that bends the room around one person who never moves. Every lean is answered by the opposite lean; the picture folds in half where the song turns. Cuts fall only where the song turns: every eight beats, and once at the lean and its answer. Times are beats, 130 a minute. */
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
const RIFF = [1, 0, 0, 0.5, 1, 0, 0.5, 0, 0.8, 0.4, 0.3, 0, 1, 0.4, 0.4, 0, 1, 0, 0, 0.9, 1, 0, 0.9, 0, 0.6, 0.9, 0, 0, 1, 0, 0.9, 0];
const HITS = RIFF.flatMap((v, i) => (v ? [[i / 4, v]] : []));
/** For one bar the drums stop; only the chords are left. */
const BREAK = [60, 64], CHORDS = [[1.5, 0.6], [2, 0.7], [2.5, 0.5], [3, 0.5]];
const riff = (u, b, from = 32) => { const t = (((b - from) % 8) + 8) % 8, third = Math.floor(u * 21.99) % 3; let e = 0; const still = b >= BREAK[0] && b < BREAK[1]; (still ? CHORDS : HITS).forEach(([at, v], i) => { if (i % 3 !== third) return; let d = still ? b - BREAK[0] - at : t - at; if (d < 0) { if (still) return; d += 8; } e = Math.max(e, v * Math.exp(-6 * d)); }); return 0.05 + 1.35 * e; };

/** Close work, on long glass wide open and bolted to the block. `iris` is how many beats the diaphragm takes to open. */
const close = (from, pos, look, mm, pull, o = {}) => still(from, { ride: true, pos, look, mm, pull, hand: [[0, 0.002]], hang: one(0, [0.05, 0, 0.06, 0]), stop: o.iris ? [[from, 18], [from + o.iris, 1.2]] : [[0, 1.2]], ...o });
const glow = (c, floor = 0.28) => (r, u, b) => { const w = sin(TAU * (b / 6 - u * 1.3)); return r === 'front' || (o2(r) && !top(r)) ? { arc: out(r) * (0.45 + 0.4 * w), lean: -0.95 + 0.2 * w, level: floor + 0.55 * riff(u, b), color: typeof c === 'function' ? c(u) : c } : OFF; }, o2 = (r) => r === 'rear';
/** Circles of light, and the hand finds a lamp in them. */
const bokeh = (from, len, c, o = {}) => close(from, [[from, -15.6, -4.4, 3.9], [from + len, -14.9, -4.2, 3.6]], [[from, -9.8, -3.75, 2.1], [from + len, -9.4, -3.7, 2.1]], [[from, 62], [from + len, 72]], [[from, -14, -4.1, 3], [from + len * 0.45, -14, -4.1, 3], [from + len * 0.85, ...lamp(1)]], { iris: 1, lamps: glow(c), roll: [[from, -4], [from + len, 2]], ...o });
/** Straight down the row: everything stacks, and focus runs from one end to the other. */
const rack = (from, len, c, o = {}) => close(from, [[from, -17.3, -4.7, 4.1], [from + len, -16.6, -4.5, 3.7]], one(0, [-4, -3.95, 2.1]), [[0, 85]], [[from, ...lamp(o.back ? 21 : 0)], [from + len * 0.25, ...lamp(o.back ? 21 : 0)], [from + len * 0.8, ...lamp(o.back ? 1 : 18)]], { lamps: glow(c), ...o });
/** One lamp, very close. It turns its eye to the lens while somebody finds the focus. */
const eye = (from, len, c, o = {}) => close(from, [[from, 0.95, -4.05, 5.6], [from + len, 0.35, -3.95, 4.9]], [[from, 0.8, -3.6, 2.2], [from + len, 0.5, -3.47, 2.2]], [[from, 46], [from + len, 54]], [[from, 0.9, -4, 4.4], [from + len * 0.15, 0.9, -4, 4.4], [from + len * 0.6, ...lamp(11)]], { iris: o.stop ? 0 : 0.5, lamps: (r, u, b) => { const n = Math.round(u * 22 - 0.5), w = smooth(from, from + len * 0.6, b - Math.abs(n - 11) * 0.15); return r === 'front' ? { arc: 0.25 + 0.72 * w, lean: (u - 0.52) * 1.2, level: 0.14 + 0.22 * riff(u, b), color: c } : OFF; }, roll: [[from, 3], [from + len, -2]], ...o });
/** Hands against the lamps: the person sharp, then the light behind. */
const hands = (from, len, c, o = {}) => still(from, { mm: [[from, 48], [from + len, 54]], stop: [[0, 1.2]], hand: [[0, 0.004]], pos: [[from, 0.5, 1.75, 3.9], [from + len, 0.1, 1.75, 3.6]], look: one(0, [0, 2.02, -1.6]), pull: [[from, 0, 1.9, 1.4], [from + len * 0.15, 0, 1.9, 1.4], [from + len * 0.7, 0, 2.2, -4.2]], hang: one(0, [0, 0, 0, -9.3]), lamps: (r, u, b) => (r === 'rear' ? { arc: 1.05, lean: (u - 0.5) * 1.6, level: 0.12 + 0.3 * riff(u, b), color: c } : OFF), ...o });

export default {
  ...pendulum, bpm: 130, beats: 86, open: 2, glass: { streak: 0.45, barrel: 0, fall: 0.35, tint: [0.35, 0.5, 1] }, cues: [], hits: [[32, 0.8]],
  palette: [[0, 0], [32, 7]], hang: [[0, 0, 0, 0, 0]],
  faders: {
    lines: [[0, 0], [1.4, 2.4], [3.97, 2.4], [4, 0.8], [8, 1], [16, 1.4], [23.7, 1.4], [24, 1.2], [28, 0.6], [31.9, 0.6], [32, 0.5], [39.97, 0.6], [40, 2.4], [47.9, 1.6], [48, 1.2], [64, 1.4], [71.97, 1.6], [72, 0.5], [73.97, 0.5], [74, 1.4], [78, 2.2], [79.97, 2.6], [80, 0.35], [83.9, 0.25], [84.5, 0]],
    screen: [[0, 0]], washes: [[0, 0]], side: [[0, 0]], belly: [[0, 1]], back: [[0, 1]],
    solo: [[0, 0], [27.98, 0], [28, 0.7], [31.95, 0.9], [31.97, 0], [79.98, 0], [80, 0.8], [84.47, 0.8], [84.5, 0]],
  },
  lamps: dark,
  shots: [
    // It sleeps over somebody.
    still(0, { mm: [[0, 15]], stop: [[0, 16], [1.5, 2]], pos: [[0, 0, 1.3, 21], [4, 0, 1.3, 18.5]], look: one(0, [0, 3.6, -2]), pull: one(0, [0, 1.4, -1.6]), hang: one(0, [0, 0, 0, -6]) }),
    bokeh(4, 4, ICE, { iris: 2 }),
    // It wakes: one slow lean, left and over to the right, the lamps opening from the middle.
    front(8, 0, { mm: [[8, 15], [12, 17.5]], hang: [[8, 0, 0, 0.2, -2.4], [12, 0, 0, -0.24, -2.4]], lamps: (r, u, b) => (top(r) ? OFF : { arc: 0.15 * out(r), lean: fan(u, 2.3) * smooth(8, 11, b), level: 0.5 * smooth(0, 0.12, (b - 8) / 3.4 - Math.abs(u - 0.5)), color: BONE }) }),
    rack(12, 4, BONE),
    // The same turn from above, where the cables are.
    still(16, { mm: [[16, 13], [20, 15]], pos: one(0, [0, 27, -1.99]), look: one(0, [0, 0, -2]), pull: one(0, [0, 12, -2]), roll: [[16, -8], [20, 26]], hang: [[16, 0, 0.12, 0, -3.5], [20, 0, -0.3, 0, -5]], lamps: (r, u, b) => (top(r) ? OFF : { arc: out(r) * (0.75 + 0.35 * sin(TAU * (b / 4 + u))), lean: 0, level: 0.55, color: r === 'front' ? ICE : BONE }) }),
    // The iris shuts with the song.
    eye(20, 4, BONE, { stop: [[20, 1.2], [22.6, 1.2], [24, 22]] }),
    // No music. The brake lets go and the edge of the block sinks through the picture.
    still(24, { mm: [[24, 24], [28, 22]], stop: [[0, 2.8]], pos: one(0, [-15.4, 17.6, 7.2]), look: one(0, [-8.8, 17.4, -0.4]), pull: one(0, [-9.3, 18.4, -0.4]), hang: [[24, 0, 0, 0, 0.7], [24.5, 0, 0, 0, 0.7], [28, 0, 0, 0.2, -2.6]], lamps: (r, u, b) => (top(r) && Math.abs(u - 0.115) < 0.1 ? { arc: -0.08 * out(r), lean: (0.115 - u) * 1.5, level: 0.3 * smooth(24, 24.6, b), color: ICE } : OFF) }),
    still(28, { mm: [[28, 15], [32, 19]], pos: one(0, [0, 0.35, 5.4]), look: one(0, [0, 2.6, -2]), pull: one(0, [0, 1.4, -1.6]), hang: [[28, 0, 0, 0.2, -5], [31.35, 0, 0, 0, -8.7], [32, 0, 0, 0, -8.7]] }),
    // The drop goes straight in among the lamps: two go by on every beat.
    still(32, { ride: true, fold: [-1, 0], mm: [[0, 14]], stop: [[0, 4]], pos: [[32, 10.5 * GAP - 2.4, -4.02, 1.25], [40, 10.5 * GAP - 2.4 - 16 * GAP, -4.02, 1.25]], look: [[32, 10.5 * GAP + 7.6, -4.02, 1.25], [40, 10.5 * GAP + 7.6 - 16 * GAP, -4.02, 1.25]], pull: [[32, 10.5 * GAP, -4.02, 1.25], [40, 10.5 * GAP + 2.5 - 16 * GAP, -4.02, 1.25]], hang: one(0, [0, 0, 0, 0.8]), lamps: (r, u, b) => (top(r) ? OFF : { lean: -0.45, arc: out(r) * (0.45 + 0.75 * sin(TAU * (b / 4 - u * 1.5))), level: 0.22 + 0.62 * riff(u, b), color: RED }) }),
    // And out of it: the lean, folded both ways, is an eye, and it opens.
    still(40, { fold: [1, 1], mm: [[40, 14], [44, 18]], pos: one(0, [0, 5.6, 20]), look: one(0, [0, 5.6, -2]), pull: one(0, [0, 8, 0]), hang: [[40, 0, 0, 0.38, -3.4], [40.6, 0, 0, 0.36, -3.2], [42.4, 0, 0, 0.1, -2.4], [44, 0, 0, -0.12, -2.4]], lamps: (r, u, b) => ({ arc: (top(r) ? 0.3 : 0.12) * out(r), lean: fan(u, top(r) ? 2.2 : 2.9) * (0.1 + 0.9 * smooth(40, 41, b)), level: top(r) ? 0.4 : 1.8 * riff(Math.abs(u - 0.5) * 2, b), color: RED }) }),
    bokeh(44, 2, RED, { iris: 0.6 }),
    rack(46, 2, RED, { back: true }),
    // Whoever stands there.
    hands(48, 2, RED),
    eye(50, 2, RED),
    still(52, { mm: [[52, 18], [54, 20]], pos: [[52, 0.4, 1.75, 5.2], [54, -0.2, 1.75, 4.8]], look: one(0, [0, 3, -4]), pull: one(0, [0, 1.6, -1.6]), hang: [[52, 0, 0, 0.2, -7], [54, 0, 0, -0.2, -7]], lamps: (r, u, b) => (r === 'rear' ? { arc: -0.3, lean: 0.9 * Math.cos((TAU * (b - 52)) / 4), level: 1.5 * riff(u, b), color: RED } : OFF) }),
    bokeh(54, 2, (u) => (Math.floor(u * 22) % 2 ? ICE : RED), { fold: [1, 1], iris: 0.5 }),
    // It leans at us, and answers itself: one move from side to side, and the colour runs down the row on the bar.
    front(56, 0, { pos: [[56, -9, 1.1, 13], [60, 9, 1.1, 13]], look: [[56, 1, 10.5, -2], [60, -1, 10.5, -2]], mm: [[56, 15], [58, 14], [60, 16]], roll: [[56, 7], [60, -7]], hang: [[56, 0, 0, 0.42, -2.5], [56.4, 0, 0, 0.42, -2.5], [59.6, 0, 0, -0.44, -2.5], [60, 0, 0, -0.46, -2.5]], lamps: (r, u, b) => ({ arc: out(r) * (0.35 + 0.35 * sin((TAU * b) / 4)), lean: -0.35 * Math.cos((TAU * (b - 56)) / 8) + fan(u, 0.9), level: (top(r) ? 0.3 : 0.95) * riff(u, b), color: u < (b - 58) / 0.75 ? ICE : RED }) }),
    bokeh(60, 2, ICE, { iris: 0.6 }),
    rack(62, 2, ICE, { fold: [1, 1], stop: [[62, 1.2], [63, 1.2], [63.9, 22]], lamps: (r, u, b) => { const o = glow(ICE)(r, u, b); return { ...o, level: o.level * (1 - smooth(63, 63.8, b)) }; } }),
    // Now it hurries: four beats, four, two, two, one, one. Every cut sits on a stab of the riff and shows something already met.
    still(64, { fold: [1, 1], mm: [[64, 13], [68, 18]], pos: one(0, [0, 0.4, -1.99]), look: one(0, [0, 20, -2]), pull: one(0, [0, 9, -2]), roll: [[64, 24], [68, 66]], hang: [[64, 0, 0, 0, -1], [68, 0, 0, 0, -4]], lamps: (r, u, b) => (top(r) ? OFF : { arc: out(r) * (0.24 * sin(TAU * (b / 8 + Math.abs(u - 0.5) * 1.5)) - 0.42), lean: -fan(u, 1.5), level: 0.2 + 0.42 * riff(u, b), color: r === 'front' ? RED : ICE }) }),
    still(68, { mm: [[68, 13], [70, 14.5]], pos: [[68, 0, 0.9, 13], [70, 0, 0.9, 11.5]], look: one(0, [0, 6.4, -2]), pull: one(0, [0, 3, -1.6]), hang: [[68, 0, 0, -0.42, -4.4], [70, 0, 0, 0.42, -4.4]], lamps: (r, u, b) => ({ arc: out(r) * (top(r) ? 0.3 : 0.2), lean: fan(u, 2.4), level: (top(r) ? 0.5 : 1.3) * riff(top(r) ? 1 - u : u, b), color: r === 'rear' ? ICE : RED }) }),
    eye(70, 2, RED, { fold: [1, 0] }),
    // Back among the lamps, twice as fast.
    still(72, { ride: true, fold: [-1, 0], mm: [[0, 14]], stop: [[0, 4]], pos: [[72, 10.5 * GAP - 4.5 * GAP, -4.02, 1.25], [74, 10.5 * GAP - 12.5 * GAP, -4.02, 1.25]], look: [[72, 16 * GAP, -4.02, 1.25], [74, 8 * GAP, -4.02, 1.25]], pull: [[72, 8.5 * GAP, -4.02, 1.25], [74, 0.5 * GAP, -4.02, 1.25]], hang: one(0, [0, 0, 0, 0.8]), lamps: (r, u, b) => (top(r) ? OFF : { lean: -0.45, arc: out(r) * (0.45 + 0.75 * sin(TAU * (b / 4 - u * 1.5))), level: 0.3 + 0.62 * riff(u, b), color: RED }) }),
    hands(74, 2, RED),
    ...[0, 1].map((k) => front(76 + k, 0, { pos: one(0, [k ? 9 : -9, 1.1, 13]), look: one(0, [k ? -1 : 1, 10.5, -2]), mm: [[76 + k, 14.5], [77 + k, 16.5]], roll: one(0, [k ? -7 : 7]), hang: [[76 + k, 0, 0, k ? -0.36 : 0.36, -2.5], [77 + k, 0, 0, k ? -0.46 : 0.46, -2.5]], lamps: (r, u, b) => ({ arc: out(r) * 0.4, lean: (k ? 1 : -1) * 0.35 + fan(u, 0.9), level: top(r) ? 0.3 : 0.55 + 0.4 * riff(u, b), color: k ? ICE : RED }) })),
    // The eye, and it shuts on the last beat.
    still(78, { fold: [1, 1], mm: [[78, 15], [80, 13]], pos: one(0, [0, 5.6, 20]), look: one(0, [0, 5.6, -2]), pull: one(0, [0, 8, 0]), hang: [[78, 0, 0, 0.16, -2.3], [79.7, 0, 0, 0.42, -4], [80, 0, 0, 0.43, -4.1]], lamps: (r, u, b) => (top(r) ? { arc: 0.3 * out(r), lean: -fan(u, 2.2), level: 0.3, color: BONE } : { arc: 0.15 * out(r), lean: fan(u, 2.8) * Math.cos((TAU * (b - 78)) / 5), level: 1.5 * riff(Math.abs(u - 0.5) * 2, b), color: r === 'front' ? RED : BONE }) }),
    // The song is over. The first picture, burnt red.
    still(80, { mm: [[0, 15]], stop: [[0, 2]], pos: one(0, [0, 1.3, 18]), look: one(0, [0, 3.6, -2]), pull: one(0, [0, 1.4, -1.6]), hang: one(0, [0, 0, 0, -6]) }),
  ],
};
