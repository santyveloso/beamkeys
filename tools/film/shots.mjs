/**
 * Shots that worked, ready to be cut together. `kit(riff)` gives them all; each one is `name(from, beats, colour, options)`.
 * Any key of a shot can be replaced in the options: `fold: [1, 1]` mirrors it, `lamps` relights it, `hang` poses the block again.
 * Written for the Pendulum: a block of 24 by 5.4 by 5.4 m centred at (0, 15.2 + height, -2), four rows of 22 lamps, one person at (0, -1.6).
 */
const clamp = (x) => Math.min(1, Math.max(0, x)), TAU = Math.PI * 2, sin = Math.sin;
export const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
export const ICE = [0.55, 0.8, 1], BONE = [1, 0.93, 0.84], RED = [1, 0.015, 0.03], OFF = { arc: 0, level: 0 };
/** The camera every film starts from. barrel: how much the corners cut the circles of light; rim: their bright edge; burn: strong light going to white; veil: light lying over the dark; grain; flow: how much of its speed a shot has at its cuts, 0 is standing still. */
export const CAMERA = { barrel: 0.5, rim: 0.45, burn: 0.75, veil: 0.036, grain: 0.012, flow: 0.6 };
export const GAP = (24 * 0.97) / 22;
/** Lamp i of the front row, in the block's own frame, for the focus puller. */
export const lamp = (i) => [((i + 0.5) / 22 * 2 - 1) * 0.97 * 12, -3.6, 2.2];
const top = (r) => r.startsWith('top'), out = (r) => (/front/i.test(r) ? 1 : -1), one = (...v) => [[0, ...v]], fan = (u, k) => (u - 0.5) * k;
export const still = (from, o) => ({ from, hand: [[0, 0]], roll: [[0, 0]], stop: [[0, 2]], ...o });

/**
 * The rhythm of a song as light. `pattern` is a loop of sixteenths (0 to 1), `from` the beat it starts on. Each hit lights another third of the lamps, so the rhythm travels and the room does not flash.
 * `breaks` are stretches with hits of their own: { from, to, hits: [[beat, strength]] }.
 */
export const rhythm = ({ pattern, from = 0, breaks = [], decay = 6, floor = 0.05, gain = 1.35 }) => {
  const loop = pattern.length / 4, hits = pattern.flatMap((v, i) => (v ? [[i / 4, v]] : []));
  return (u, b) => {
    const third = Math.floor(u * 21.99) % 3, rest = breaks.find((x) => b >= x.from && b < x.to), t = (((b - from) % loop) + loop) % loop; let e = 0;
    (rest?.hits ?? hits).forEach(([at, v], i) => { if (i % 3 !== third) return; let d = rest ? b - rest.from - at : t - at; if (d < 0) { if (rest) return; d += loop; } e = Math.max(e, v * Math.exp(-decay * d)); });
    return floor + gain * e;
  };
};

export const kit = (riff = rhythm({ pattern: [1, 0, 0, 0] })) => {
  /** Long glass, wide open, bolted to the block. `iris` is how many beats the diaphragm takes to open. */
  const close = (from, pos, look, mm, pull, o = {}) => still(from, { ride: true, pos, look, mm, pull, hand: [[0, 0.002]], hang: one(0.05, 0, 0.06, 0), stop: o.iris ? [[from, 18], [from + o.iris, 1.2]] : [[0, 1.2]], ...o });
  /** Both lower rows, turning slowly and breathing with the rhythm. A colour may be a function of u, 0 to 1 along the row. */
  const glow = (c, floor = 0.28) => (r, u, b) => { const w = sin(TAU * (b / 6 - u * 1.3)); return top(r) ? OFF : { arc: out(r) * (0.45 + 0.4 * w), lean: -0.95 + 0.2 * w, level: floor + 0.55 * riff(u, b), color: typeof c === 'function' ? c(u) : c }; };
  const front = (from, o) => still(from, { look: one(0, 8.6, -2), pull: one(0, 10, 0), pos: one(0, 1.4, 17), ...o });
  return {
    glow,
    // ---- close-ups
    /** Circles of light, and the hand finds a lamp in them. */
    bokeh: (from, len, c = BONE, o = {}) => close(from, [[from, -15.6, -4.4, 3.9], [from + len, -14.9, -4.2, 3.6]], [[from, -9.8, -3.75, 2.1], [from + len, -9.4, -3.7, 2.1]], [[from, 62], [from + len, 72]], [[from, -14, -4.1, 3], [from + len * 0.45, -14, -4.1, 3], [from + len * 0.85, ...lamp(1)]], { iris: 1, lamps: glow(c), roll: [[from, -4], [from + len, 2]], ...o }),
    /** Straight down the row, everything stacked; focus runs from one end to the other. `back: true` runs it the other way. */
    rack: (from, len, c = BONE, o = {}) => close(from, [[from, -17.3, -4.7, 4.1], [from + len, -16.6, -4.5, 3.7]], one(-4, -3.95, 2.1), [[0, 85]], [[from, ...lamp(o.back ? 21 : 0)], [from + len * 0.25, ...lamp(o.back ? 21 : 0)], [from + len * 0.8, ...lamp(o.back ? 1 : 18)]], { lamps: glow(c), ...o }),
    /** One lamp, very close. It turns its eye to the lens while somebody finds the focus. */
    eye: (from, len, c = BONE, o = {}) => close(from, [[from, 0.95, -4.05, 5.6], [from + len, 0.35, -3.95, 4.9]], [[from, 0.8, -3.6, 2.2], [from + len, 0.5, -3.47, 2.2]], [[from, 46], [from + len, 54]], [[from, 0.9, -4, 4.4], [from + len * 0.15, 0.9, -4, 4.4], [from + len * 0.6, ...lamp(11)]], { iris: o.stop ? 0 : 0.5, lamps: (r, u, b) => { const n = Math.round(u * 22 - 0.5), w = smooth(from, from + len * 0.6, b - Math.abs(n - 11) * 0.15); return r === 'front' ? { arc: 0.25 + 0.72 * w, lean: (u - 0.52) * 1.2, level: 0.14 + 0.22 * riff(u, b), color: c } : OFF; }, roll: [[from, 3], [from + len, -2]], ...o }),
    /** Raised hands against the lamps: the person sharp, then the light behind. */
    hands: (from, len, c = RED, o = {}) => still(from, { mm: [[from, 48], [from + len, 54]], stop: [[0, 1.2]], hand: [[0, 0.004]], pos: [[from, 0.5, 1.75, 3.9], [from + len, 0.1, 1.75, 3.6]], look: one(0, 2.02, -1.6), pull: [[from, 0, 1.9, 1.4], [from + len * 0.15, 0, 1.9, 1.4], [from + len * 0.7, 0, 2.2, -4.2]], hang: one(0, 0, 0, -9.3), lamps: (r, u, b) => (r === 'rear' ? { arc: 1.05, lean: (u - 0.5) * 1.6, level: 0.12 + 0.3 * riff(u, b), color: c } : OFF), ...o }),
    // ---- patterns
    /** In among the lamps, mirrored down the middle. `at` is where it starts along the row, `rate` how many lamps go by on a beat. */
    slider: (from, len, c = RED, { at = 10.5 * GAP - 2.4, rate = 2, ahead = 10, focus = [2.4, 4.9], floor = 0.22, ...o } = {}) => { const end = at - rate * len * GAP, go = (a, z) => [[from, at + a, -4.02, 1.25], [from + len, end + z, -4.02, 1.25]]; return still(from, { ride: true, fold: [-1, 0], mm: [[0, 14]], stop: [[0, 4]], pos: go(0, 0), look: go(ahead, ahead), pull: go(...focus), hang: one(0, 0, 0, 0.8), lamps: (r, u, b) => (top(r) ? OFF : { lean: -0.45, arc: out(r) * (0.45 + 0.75 * sin(TAU * (b / 4 - u * 1.5))), level: floor + 0.62 * riff(u, b), color: c }), ...o }); },
    /** The leaning block folded both ways is an eye, and it opens. */
    opens: (from, len, c = RED, o = {}) => still(from, { fold: [1, 1], mm: [[from, 14], [from + len, 18]], pos: one(0, 5.6, 20), look: one(0, 5.6, -2), pull: one(0, 8, 0), hang: [[from, 0, 0, 0.38, -3.4], [from + len * 0.15, 0, 0, 0.36, -3.2], [from + len * 0.6, 0, 0, 0.1, -2.4], [from + len, 0, 0, -0.12, -2.4]], lamps: (r, u, b) => ({ arc: (top(r) ? 0.3 : 0.12) * out(r), lean: fan(u, top(r) ? 2.2 : 2.9) * (0.1 + 0.9 * smooth(from, from + 1, b)), level: top(r) ? 0.4 : 1.8 * riff(Math.abs(u - 0.5) * 2, b), color: c }), ...o }),
    /** The same eye, and it shuts. */
    shuts: (from, len, c = RED, o = {}) => still(from, { fold: [1, 1], mm: [[from, 15], [from + len, 13]], pos: one(0, 5.6, 20), look: one(0, 5.6, -2), pull: one(0, 8, 0), hang: [[from, 0, 0, 0.16, -2.3], [from + len * 0.85, 0, 0, 0.42, -4], [from + len, 0, 0, 0.43, -4.1]], lamps: (r, u, b) => (top(r) ? { arc: 0.3 * out(r), lean: -fan(u, 2.2), level: 0.3, color: BONE } : { arc: 0.15 * out(r), lean: fan(u, 2.8) * Math.cos((TAU * (b - from)) / 5), level: 1.5 * riff(Math.abs(u - 0.5) * 2, b), color: r === 'front' ? c : BONE }), ...o }),
    /** Flat on the floor looking up, folded both ways and turning. Two colours, one for each row. */
    kaleido: (from, len, [c, d] = [RED, ICE], o = {}) => still(from, { fold: [1, 1], mm: [[from, 13], [from + len, 18]], pos: one(0, 0.4, -1.99), look: one(0, 20, -2), pull: one(0, 9, -2), roll: [[from, 24], [from + len, 66]], hang: [[from, 0, 0, 0, -1], [from + len, 0, 0, 0, -4]], lamps: (r, u, b) => (top(r) ? OFF : { arc: out(r) * (0.24 * sin(TAU * (b / 8 + Math.abs(u - 0.5) * 1.5)) - 0.42), lean: -fan(u, 1.5), level: 0.2 + 0.42 * riff(u, b), color: r === 'front' ? c : d }), ...o }),
    // ---- the block
    /** Far away: the block asleep over somebody. */
    wide: (from, len, o = {}) => still(from, { mm: [[0, 15]], pos: one(0, 1.3, 18), look: one(0, 3.6, -2), pull: one(0, 1.4, -1.6), hang: one(0, 0, 0, -6), ...o }),
    /** One slow lean from side to side, the lamps opening from the middle. */
    wakes: (from, len, c = BONE, o = {}) => front(from, { mm: [[from, 15], [from + len, 17.5]], hang: [[from, 0, 0, 0.2, -2.4], [from + len, 0, 0, -0.24, -2.4]], lamps: (r, u, b) => (top(r) ? OFF : { arc: 0.15 * out(r), lean: fan(u, 2.3) * smooth(from, from + len * 0.75, b), level: 0.5 * smooth(0, 0.12, (b - from) / (len * 0.85) - Math.abs(u - 0.5)), color: c }), ...o }),
    /** From above, among the cables. */
    above: (from, len, [c, d] = [ICE, BONE], o = {}) => still(from, { mm: [[from, 13], [from + len, 15]], pos: one(0, 27, -1.99), look: one(0, 0, -2), pull: one(0, 12, -2), roll: [[from, -8], [from + len, 26]], hang: [[from, 0, 0.12, 0, -3.5], [from + len, 0, -0.3, 0, -5]], lamps: (r, u, b) => (top(r) ? OFF : { arc: out(r) * (0.75 + 0.35 * sin(TAU * (b / 4 + u))), lean: 0, level: 0.55, color: r === 'front' ? c : d }), ...o }),
    /** The brake lets go, and the edge of the block sinks through the picture beside its cables. */
    sinks: (from, len, c = ICE, o = {}) => still(from, { mm: [[from, 24], [from + len, 22]], stop: [[0, 2.8]], pos: one(-15.4, 17.6, 7.2), look: one(-8.8, 17.4, -0.4), pull: one(-9.3, 18.4, -0.4), hang: [[from, 0, 0, 0, 0.7], [from + len * 0.125, 0, 0, 0, 0.7], [from + len, 0, 0, 0.2, -2.6]], lamps: (r, u, b) => (top(r) && Math.abs(u - 0.115) < 0.1 ? { arc: -0.08 * out(r), lean: (0.115 - u) * 1.5, level: 0.3 * smooth(from, from + 0.6, b), color: c } : OFF), ...o }),
    /** From behind the person while the block comes down. The spotlight is the `solo` fader of the film. */
    descends: (from, len, o = {}) => still(from, { mm: [[from, 15], [from + len, 19]], pos: one(0, 0.35, 5.4), look: one(0, 2.6, -2), pull: one(0, 1.4, -1.6), hang: [[from, 0, 0, 0.2, -5], [from + len * 0.8375, 0, 0, 0, -8.7], [from + len, 0, 0, 0, -8.7]], ...o }),
    /** The person from behind, small under a row that leans over. */
    under: (from, len, c = RED, o = {}) => still(from, { mm: [[from, 18], [from + len, 20]], pos: [[from, 0.4, 1.75, 5.2], [from + len, -0.2, 1.75, 4.8]], look: one(0, 3, -4), pull: one(0, 1.6, -1.6), hang: [[from, 0, 0, 0.2, -7], [from + len, 0, 0, -0.2, -7]], lamps: (r, u, b) => (r === 'rear' ? { arc: -0.3, lean: 0.9 * Math.cos((TAU * (b - from)) / (len * 2)), level: 1.5 * riff(u, b), color: c } : OFF), ...o }),
    /** The camera crosses while the block leans the other way, and a second colour runs down the row from the middle of the shot. */
    crosses: (from, len, [c, d] = [RED, ICE], o = {}) => front(from, { pos: [[from, -9, 1.1, 13], [from + len, 9, 1.1, 13]], look: [[from, 1, 10.5, -2], [from + len, -1, 10.5, -2]], mm: [[from, 15], [from + len / 2, 14], [from + len, 16]], roll: [[from, 7], [from + len, -7]], hang: [[from, 0, 0, 0.42, -2.5], [from + len * 0.1, 0, 0, 0.42, -2.5], [from + len * 0.9, 0, 0, -0.44, -2.5], [from + len, 0, 0, -0.46, -2.5]], lamps: (r, u, b) => ({ arc: out(r) * (0.35 + 0.35 * sin((TAU * b) / 4)), lean: -0.35 * Math.cos((TAU * (b - from)) / (len * 2)) + fan(u, 0.9), level: (top(r) ? 0.3 : 0.95) * riff(u, b), color: u < (b - from - len / 2) / 0.75 ? d : c }), ...o }),
    /** The block swings over the person, seen from the hall. */
    swings: (from, len, [c, d] = [RED, ICE], o = {}) => still(from, { mm: [[from, 13], [from + len, 14.5]], pos: [[from, 0, 0.9, 13], [from + len, 0, 0.9, 11.5]], look: one(0, 6.4, -2), pull: one(0, 3, -1.6), hang: [[from, 0, 0, -0.42, -4.4], [from + len, 0, 0, 0.42, -4.4]], lamps: (r, u, b) => ({ arc: out(r) * (top(r) ? 0.3 : 0.2), lean: fan(u, 2.4), level: (top(r) ? 0.5 : 1.3) * riff(top(r) ? 1 - u : u, b), color: r === 'rear' ? d : c }), ...o }),
    /** One beat, leaning hard to one side: `side` is -1 for left, 1 for right. Cut two together. */
    slams: (from, len, c = RED, { side = -1, ...o } = {}) => front(from, { pos: one(9 * side, 1.1, 13), look: one(-side, 10.5, -2), mm: [[from, 14.5], [from + len, 16.5]], roll: one(-7 * side), hang: [[from, 0, 0, -0.36 * side, -2.5], [from + len, 0, 0, -0.46 * side, -2.5]], lamps: (r, u, b) => ({ arc: out(r) * 0.4, lean: side * 0.35 + fan(u, 0.9), level: top(r) ? 0.3 : 0.55 + 0.4 * riff(u, b), color: c }), ...o }),
  };
};
