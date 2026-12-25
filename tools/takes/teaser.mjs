/** The teaser: a machine that bends the room around one person who never moves. Every lean is answered by the opposite lean; the picture folds in half where the song turns. Cuts sit on the song, wide against close. Times are beats, 130 a minute. */
import pendulum from './pendulum.mjs';
import { BONE, CAMERA, GAP, ICE, OFF, RED, kit, rhythm, smooth } from '../film/shots.mjs';
/** The drums as measured in the song, two bars of sixteenths. For one bar they stop and only the chords are left. */
const riff = rhythm({ from: 32, pattern: [1, 0, 0, 0.5, 1, 0, 0.5, 0, 0.8, 0.4, 0.3, 0, 1, 0.4, 0.4, 0, 1, 0, 0, 0.9, 1, 0, 0.9, 0, 0.6, 0.9, 0, 0, 1, 0, 0.9, 0], breaks: [{ from: 60, to: 64, hits: [[1.5, 0.6], [2, 0.7], [2.5, 0.5], [3, 0.5]] }] });
const s = kit(riff);

export default {
  ...pendulum, bpm: 130, beats: 86, open: 2, glass: { streak: 0.3375, barrel: 0, fall: 0.35, tint: [0.35, 0.5, 1] }, cues: [], hits: [[32, 0.8]],
  film: CAMERA,
  out: { lead: 20, sound: '.tmp/teaser/mix-f.wav', fade: [39.88, 0.25] },
  palette: [[0, 0], [32, 7]], hang: [[0, 0, 0, 0, 0]],
  faders: {
    lines: [[0, 0], [1.4, 2.4], [3.97, 2.4], [4, 0.8], [8, 1], [16, 1.4], [23.7, 1.4], [24, 1.2], [28, 0.6], [31.9, 0.6], [32, 0.5], [39.97, 0.6], [40, 2.4], [47.9, 1.6], [48, 1.2], [64, 1.4], [71.97, 1.6], [72, 0.5], [73.97, 0.5], [74, 1.4], [78, 2.2], [79.97, 2.6], [80, 0.35], [83.9, 0.25], [84.5, 0]],
    screen: [[0, 0]], washes: [[0, 0]], side: [[0, 0]], belly: [[0, 1]], back: [[0, 1]],
    solo: [[0, 0], [27.98, 0], [28, 0.7], [31.95, 0.9], [31.97, 0], [79.98, 0], [80, 0.8], [84.47, 0.8], [84.5, 0]],
  },
  lamps: () => OFF,
  shots: [
    // It sleeps over somebody, and wakes.
    s.wide(0, 4, { stop: [[0, 16], [1.5, 2]], pos: [[0, 0, 1.3, 21], [4, 0, 1.3, 18.5]] }),
    s.bokeh(4, 4, ICE, { iris: 2 }),
    s.wakes(8, 4),
    s.rack(12, 4),
    s.above(16, 4),
    // The iris shuts with the song.
    s.eye(20, 4, BONE, { stop: [[20, 1.2], [22.6, 1.2], [24, 22]] }),
    // No music, only the machine.
    s.sinks(24, 4),
    s.descends(28, 4),
    // The drop goes straight in among the lamps.
    s.slider(32, 8),
    s.opens(40, 4),
    s.bokeh(44, 2, RED, { iris: 0.6 }),
    s.rack(46, 2, RED, { back: true }),
    s.hands(48, 2),
    s.eye(50, 2, RED),
    s.under(52, 2),
    s.bokeh(54, 2, (u) => (Math.floor(u * 22) % 2 ? ICE : RED), { fold: [1, 1], iris: 0.5 }),
    s.crosses(56, 4),
    // The drums stop, and the iris shuts on them.
    s.bokeh(60, 2, ICE, { iris: 0.6 }),
    s.rack(62, 2, ICE, { fold: [1, 1], stop: [[62, 1.2], [63, 1.2], [63.9, 22]], lamps: (r, u, b) => { const o = s.glow(ICE)(r, u, b); return { ...o, level: o.level * (1 - smooth(63, 63.8, b)) }; } }),
    // Now it hurries: four beats, two, two, two, two, one, one.
    s.kaleido(64, 4),
    s.swings(68, 2),
    s.eye(70, 2, RED, { fold: [1, 0] }),
    s.slider(72, 2, RED, { at: 6 * GAP, rate: 4, ahead: 10 * GAP, focus: [2.5 * GAP, 2.5 * GAP], floor: 0.3 }),
    s.hands(74, 2),
    s.slams(76, 1, RED, { side: -1 }),
    s.slams(77, 1, ICE, { side: 1 }),
    s.shuts(78, 2),
    // The first picture, burnt red.
    s.wide(80, 4),
  ],
};
