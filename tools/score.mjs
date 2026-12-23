// Writes the music of the demo film as a WAV, from the same shot list as the picture. Every sound is synthesised here; nothing is played aloud.
// Usage: node tools/score.mjs out.wav
import { writeFileSync } from 'node:fs';
import { BPM, SHOTS } from './film-shots.mjs';
const SR = 48000, B = 60 / BPM, TAU = Math.PI * 2, cuts = []; let total = 0; for (const s of SHOTS) { cuts.push(total); total += s.beats; }
const N = Math.ceil((total * B + 0.05) * SR), bus = () => [new Float32Array(N), new Float32Array(N)];
const drums = bus(), music = bus(), send = bus(), top = bus(), at = (stage, k = 0) => cuts[SHOTS.map((s, i) => (s.stage === stage ? i : -1)).filter((i) => i >= 0)[k]];
const T = { wicker: at('wicker'), balls: at('eightball'), disco: at('warehouse'), tent: at('paperbark'), street: at('street'), cellar: at('cellar'), club: at('club'), helix: at('helix'), loops: at('loops'), well: at('well'), fast: at('lattice'), dark: at('festival'), drop: at('festival', 1), last: at('festival', 2), end: at('festival', 3) };
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; }, hz = (m) => 440 * 2 ** ((m - 69) / 12);
/** Adds a voice: f(t, i) gives a sample, `beat` and `len` are in beats. */
function voice(out, beat, len, gain, pan, f, wet = 0) {
  const a = Math.round(beat * B * SR), n = Math.min(N - a, Math.round(len * B * SR)), l = gain * Math.cos(((pan + 1) * Math.PI) / 4), r = gain * Math.sin(((pan + 1) * Math.PI) / 4);
  for (let i = 0; i < n; i++) { const v = f(i / SR, i) * Math.min(1, (n - i) / 200); if (a + i < 0) continue; out[0][a + i] += v * l; out[1][a + i] += v * r; if (wet) { send[0][a + i] += v * l * wet; send[1][a + i] += v * r * wet; } }
}
/** Saw without aliasing (PolyBLEP): p is the phase in turns, w the pitch in hertz. */
const saw = (p, w) => { const u = p + 0.5 - Math.floor(p + 0.5), d = w / SR; let v = 2 * u - 1; if (u < d) { const x = u / d; v -= x + x - x * x - 1; } else if (u > 1 - d) { const x = (u - 1) / d; v -= x * x + x + x + 1; } return v; };
/** Two-pole filter with resonance. */
const filter = () => { let lo = 0, bd = 0; return (x, fc, q, mode = 0) => { const f = 2 * Math.sin((Math.PI * Math.min(fc, 11000)) / SR / 2), d = 1 / q; let hi = 0; for (let k = 0; k < 2; k++) { hi = x - lo - d * bd; bd += f * hi; lo += f * bd; } return mode === 0 ? lo : mode === 1 ? bd : hi; }; };
const kicks = [];
const kick = (b, g = 1) => { kicks.push([b, g]); let p = 0; voice(drums, b, 0.9, 0.95 * g, 0, (t) => { p += (47 + 150 * Math.exp(-t * 42) + 900 * Math.exp(-t * 420)) / SR; return Math.tanh(1.8 * Math.sin(TAU * p) * Math.exp(-t * 10)); }); };
const clap = (b, g = 1) => { for (const side of [-1, 1]) { const f = filter(); let p = 0; voice(drums, b + (side > 0 ? 0.003 : 0), 0.8, 0.4 * g, side * 0.8, (t) => { p += 210 / SR; return f(rnd(), 1500, 1.4, 1) * (t < 0.03 ? Math.exp(-((t % 0.01) * 260)) : Math.exp(-(t - 0.03) * 17)) + 0.3 * Math.sin(TAU * p) * Math.exp(-t * 28); }, 0.3); } };
const hat = (b, g = 1, open = false, pan = 0.35) => { const f = filter(), l = filter(), d = open ? 13 : 58 + 16 * rnd(); voice(top, b, open ? 0.5 : 0.2, (open ? 0.17 : 0.13) * g * (1 + 0.15 * rnd()), pan, (t) => l(f(rnd(), 8200, 0.9, 2), 10800, 0.7) * Math.exp(-t * d)); };
const pad = (b, len, notes, g, c0, c1, wet = 0.5) => { for (const [k, m] of notes.entries()) for (const [d, pan] of [[-0.09, -0.8], [0, 0], [0.08, 0.8]]) { const f = filter(), h = filter(), w = hz(m + d), ph = Math.abs(rnd()); voice(music, b, len, g * 0.052, pan * (k % 2 ? -1 : 1), (t) => { const u = t / (len * B); return h(f(saw(ph + w * t, w), c0 + (c1 - c0) * u * u, 0.9), 140, 0.7, 2) * Math.min(1, t * 5) * Math.min(1, (len * B - t) * 6); }, wet); } };
const bass = (b, len, m, g = 1, cut = 420) => { const w = hz(m), f = filter(); voice(music, b, len, 0.42 * g, 0, (t) => (Math.sin(TAU * w * t) + 0.32 * f(saw(w * t, w), cut * (0.4 + Math.exp(-t * 9)), 1.6)) * Math.min(1, t * 300) * Math.min(1, (len * B - t) * 60)); };
const pluck = (b, m, g = 1, pan = 0, bright = 3200) => { for (let e = 0; e < 2; e++) { const f = filter(), w = hz(m), q = pan + (e % 2 ? 0.6 : -0.6) * (e ? 1 : 0); voice(music, b + e * 0.75, 1, 0.27 * g * 0.35 ** e, Math.max(-1, Math.min(1, q)), (t) => f(saw(w * t, w) + 0.6 * saw(w * 1.004 * t + 0.3, w), 260 + bright * Math.exp(-t * 14), 1.8) * Math.exp(-t * 7) * Math.min(1, t * 700), 0.4); } };
const acid = (b, m, g, open, from = m) => { const f = filter(); let p = 0; voice(music, b, 0.25, 0.24 * g, 0, (t) => { const w = hz(from + (m - from) * Math.min(1, t * 22)); p += w / SR; return Math.tanh(1.6 * f(saw(p, w), 180 + open * Math.exp(-t * 16), 4.5)) * Math.min(1, t * 500) * Math.exp(-t * 6); }, 0.14); };
/** A sung-like chop: a saw through three vowel resonances. */
let vowel = 0;
const chop = (b, len, m, g = 1, pan = 0, soft = 0) => { const f = [filter(), filter(), filter()], air = filter(), lid = filter(), w = hz(m), [a, c] = vowel++ % 2 ? [700, 1150] : [360, 820]; let p = 0; voice(music, b, len, 0.3 * g, pan, (t) => { const u = Math.min(1, t * 7); p += (w * (1 + 0.0025 * Math.sin(t * 24) * u)) / SR; const x = saw(p, w) + 0.2 * air(rnd(), 2200, 1, 1); return lid(f[0](x, a, 3.5, 1) + 0.6 * f[1](x, c, 4.5, 1) + 0.25 * f[2](x, 2600, 5, 1), soft || 5200, 0.7) * Math.min(1, t * (soft ? 28 : 90)) * Math.min(1, (len * B - t) * 22); }, soft ? 0.75 : 0.55); };
const crash = (b, g) => { for (const side of [-1, 1]) { const f = filter(), l = filter(); voice(music, b, 5, g * 0.8, side, (t) => l(f(rnd(), 4500, 0.7, 2), 10900, 0.7) * Math.exp(-t * 1.7) * Math.min(1, t * 400), 0.7); } };
const bell = (b, m, g = 1, pan = 0) => { const w = hz(m); voice(music, b, 5, 0.12 * g, pan, (t) => (Math.sin(TAU * w * t + 0.7 * Math.exp(-t * 5) * Math.sin(TAU * w * 2 * t)) + 0.3 * Math.sin(TAU * w * 2 * t)) * Math.exp(-t * 2.2) * Math.min(1, t * 400), 0.8); };
const boom = (b, g = 1) => { const f = filter(); let p = 0; voice(drums, b, 6, 0.75 * g, 0, (t) => { p += (32 + 50 * Math.exp(-t * 9)) / SR; return Math.sin(TAU * p) * Math.exp(-t * 1.5) + 0.45 * f(rnd(), 300 + 5000 * Math.exp(-t * 5), 0.8) * Math.exp(-t * 3); }, 0.4); };
const rise = (b, len, g = 1, tone = true) => { const f = filter(); let p = 0; voice(music, b, len, 0.3 * g, 0, (t) => { const u = t / (len * B); p += (110 * 2 ** (u * 3)) / SR; return (f(rnd(), 300 + 7500 * u * u, 1.6, 1) + (tone ? 0.2 * Math.sin(TAU * p) : 0)) * u * u; }, 0.35); };
/** Swells into a cut and stops dead on it. */
const suck = (b, len, g = 1) => rise(b - len, len, g, false);
/** Swing: every second sixteenth comes a little late. */
const sixteenths = (a, z, f) => { for (let k = 0; k < (z - a) * 4 - 1e-6; k++) f(a + k / 4 + (k % 2 ? 0.04 : 0), k); };
/** Repeats a list of [chord, beats] over a stretch. */
const along = (a, z, list, f) => { for (let b = a, i = 0; b < z - 1e-6; i++) { const [c, len] = list[i % list.length]; f(b, Math.min(len, z - b), c, i); b += len; } };
/** The hook: two bars, [sixteenth, note]. */
const HOOK = [[0, 76], [3, 79], [6, 76], [10, 74], [13, 72], [16, 71], [19, 72], [22, 76], [26, 83], [28, 79]], hook = (a, z, f) => { for (let b = a; b < z; b += 8) for (const [k, m] of HOOK) if (b + k / 4 < z - 0.01) f(b + k / 4 + (k % 2 ? 0.04 : 0), m, k); };

const Am9 = [57, 60, 64, 67, 71], F = [53, 57, 60, 64, 67], C = [48, 55, 60, 64, 71], G = [55, 59, 62, 64, 67], Dm = [50, 57, 60, 65, 69];
const LOOP = [[F, 2], [G, 2], [Am9, 3], [C, 1]];
// One light, one note.
voice(music, 0, T.wicker, 0.1, 0, (t) => (Math.sin(TAU * 55 * t) + 0.5 * Math.sin(TAU * 82.4 * t + Math.sin(t))) * Math.min(1, t * 0.8), 0.3);
boom(1, 0.9); bell(1, 76, 1.2, -0.2); bell(3, 71, 0.9, 0.3); bell(5, 72, 0.8, -0.4); bell(6.5, 67, 0.7, 0.4); boom(8, 0.5); bell(8, 76, 0.9, 0.2); bell(9.5, 79, 0.8, -0.3);
for (let b = 3; b < T.wicker; b++) { let p = 0; voice(drums, b, 0.9, 0.3, 0, (t) => { p += (46 + 40 * Math.exp(-t * 26)) / SR; return Math.sin(TAU * p) * Math.exp(-t * 9) * Math.min(1, t * 160); }, 0.3); } pad(4, T.wicker - 4, [45, 57, 64], 0.8, 200, 1500); suck(T.wicker, 2, 0.8);
// Dusk: warm, open, rolling.
const groove = (a, z, chords, o = {}) => {
  along(a, z, chords, (b0, len, c, i) => { pad(b0, len, c, o.pad ?? 1, o.c0 ?? 900, o.c1 ?? 2200); sixteenths(b0, b0 + len, (b, k) => { if (k % 4 !== 0) bass(b, 0.22, c[0] - 24 + (c[0] > 52 ? 0 : 12) + (o.disco && k % 4 === 2 ? 12 : 0), 0.9); if (o.disco && (k % 8 === 2 || k % 8 === 6)) c.slice(1).forEach((m, q) => pluck(b, m + 12, 0.28, q / 3 - 0.5, 2200));
    if (!o.hook && !o.disco && [0, 6, 10].includes(k % 16)) pluck(b, c[(k * 2 + i) % c.length] + 12, o.pluck ?? 0.8, k % 2 ? 0.5 : -0.5); }); });
  if (o.hook) hook(a, z, (b, m, k) => pluck(b, m, 1.1, k % 2 ? 0.2 : -0.2, 1800));
  for (let b = a; b < z; b++) { kick(b, o.kick ?? 0.9); hat(b + 0.5, 1, true, -0.2); if ((b - a) % 2 === 1) clap(b, o.clap ?? 0.8); }
  sixteenths(a, z, (b, k) => hat(b, k % 2 ? 0.35 : 0.55, false, 0.3));
};
boom(T.wicker, 0.7); groove(T.wicker, T.balls, [[Am9, 4], [F, 4]], { clap: 0, kick: 0.7, pluck: 0.6 });
suck(T.balls, 1); boom(T.balls, 0.7); groove(T.balls, T.disco, LOOP, { hook: true, c1: 3000 });
suck(T.disco, 1); boom(T.disco, 0.6); groove(T.disco, T.tent, [[Dm, 2], [Am9, 2], [F, 2], [G, 1]], { disco: true, c0: 1400, c1: 3000 });
// The tent breathes: no drums.
suck(T.tent, 1, 0.7); pad(T.tent, T.street - T.tent, F, 1.5, 500, 4200, 0.9); [76, 72, 79, 77, 72, 84].forEach((m, i) => bell(T.tent + [0, 0.75, 2, 2.5, 4, 4.75][i], m, 1, i % 2 ? 0.5 : -0.5));
// Street: the techno is behind a door.
const techno = (a, z, g = 1, open = 1800) => { const riff = [33, 0, 45, 33, 0, 33, 45, 40, 0, 33, 48, 0, 36, 43, 0, 31]; for (let b = a; b < z; b++) { const f = filter(), f2 = filter(); let p = 0; voice(music, b, 1, 0.32, 0, (t) => { p += 55 / SR; return f2(f(Math.tanh(2.5 * Math.sin(TAU * p)) + 0.5 * rnd(), 110, 0.8), 130, 0.7) * Math.min(1, t * 9) * Math.exp(-t * 2.2); }, 0.5); kick(b, 1.05 * g); hat(b + 0.5, 1.2, true); if ((b - a) % 2 === 1) clap(b, 0.7); } sixteenths(a, z, (b, k) => { if (k % 4) bass(b, 0.2, 33, 0.55, 200); const n = riff[k % 16]; if (n) acid(b, n + 12, k % 16 === 0 || k % 16 === 10 ? 1 : 0.7, open * (0.6 + 0.4 * Math.sin(k * 0.4)), (k % 16 === 7 || k % 16 === 13 ? riff[(k % 16) - 1] : n) + 12); hat(b, k % 4 === 2 ? 0.2 : 0.5, false, 0.35); }); };
techno(T.street, T.cellar, 1); boom(T.cellar, 0.8); techno(T.cellar, T.club, 1, 2400); techno(T.club, T.helix, 1, 4600);
// Curves in the dark: weightless.
suck(T.helix, 1); boom(T.helix, 0.9); pad(T.helix, 4, Am9, 1.1, 700, 2600, 0.8); pad(T.helix + 4, 4, F, 1.1, 900, 3200, 0.8);
sixteenths(T.helix, T.loops, (b, k) => pluck(b, (k < 16 ? [69, 72, 76, 79, 83, 79, 76, 72] : [65, 69, 72, 76, 79, 76, 72, 69])[k % 8], 0.55, Math.sin(k * 0.4), 2200 + k * 60)); for (let b = T.helix; b < T.loops; b += 2) kick(b, 0.55);
pad(T.loops, T.well - T.loops, G, 1.1, 900, 3600, 0.7); sixteenths(T.loops, T.well, (b, k) => pluck(b, [67, 71, 74, 76][k % 4] + 12, 0.5, Math.sin(k), 3600)); for (let b = T.loops; b < T.well; b++) { kick(b, 0.8); hat(b + 0.5, 0.9, true); }
// Up the well: everything rises.
along(T.well, T.dark, LOOP, (b, len, c) => pad(b, len, c, 1.1, 300 + (4200 * (b - T.well)) / (T.dark - T.well), 700 + (4800 * (b - T.well)) / (T.dark - T.well), 0.6)); rise(T.well, T.dark - T.well, 1.2, false); hook(T.well, T.dark, (b, m) => chop(b, 0.45, m - 12, 0.25 + 0.5 * ((b - T.well) / (T.dark - T.well)), m % 2 ? 0.3 : -0.3, 900 + (2100 * (b - T.well)) / (T.dark - T.well))); for (let b = T.well; b < T.fast; b++) kick(b, 0.85);
for (let b = T.well + 4; b < T.dark; b += b < T.fast ? 1 : 0.5) clap(b, 0.18 + 0.4 * ((b - T.well) / (T.dark - T.well)));
for (const [i, c] of cuts.entries()) if (c >= T.fast && c < T.dark) { boom(c, 0.35); for (let b = c; b < c + SHOTS[i].beats; b++) kick(b, 0.9); }
// Nothing but a room, and one key.
const click = filter(); voice(top, T.dark + 4, 0.2, 0.55, 0, (t) => 1.6 * click(rnd(), 3200, 2.5, 1) * Math.exp(-t * 600) + 0.8 * rnd() * Math.exp(-t * 450) + Math.sin(TAU * 320 * t) * Math.exp(-t * 180), 0.5);
// Everything.
boom(T.drop, 1.2); const z = T.end;
along(T.drop, z, LOOP, (b, len, c) => { pad(b, len, c, 1.5, 2200, 4400, 0.4); pad(b, len, c.map((m) => m + 12), 0.7, 2600, 4400, 0.45); sixteenths(b, b + len, (x, k) => { if (k % 4) bass(x, 0.23, c[0] - 24 + (c[0] > 52 ? 0 : 12), 1.05, 700); }); });
hook(T.drop, z - 4, (b, m, k) => { pluck(b, m, 1.2, k % 2 ? 0.2 : -0.2, 4200); chop(b, k === 26 || k === 28 ? 0.9 : 0.5, m - 12, 0.6, k % 2 ? 0.25 : -0.25); if (k > 25) bell(b, m, 1, 0); });
for (const [b, m, len] of [[z - 4, 76, 1.9], [z - 2, 79, 2]]) { chop(b, len * 0.55, m - 12, 0.45); pluck(b, m, 1.2); pluck(b + 0.75, m, 0.8, 0.3); bell(b, m, 1.2); pad(b, len, [m - 12, m], 0.9, 2000, 5000); }
crash(T.drop, 0.22); crash(T.last, 0.16);
for (let b = T.drop; b < z; b++) { kick(b, 1.05); hat(b + 0.5, 1.3, true); if ((b - T.drop) % 2 === 1) clap(b, 1.1); } sixteenths(T.drop, z, (b, k) => hat(b, k % 2 ? 0.45 : 0.7, false, 0.35)); boom(T.last, 0.7);
boom(z, 0.9); pad(z, 6, Am9, 1, 1600, 300, 0.9); bell(z + 0.5, 76, 1.2); bell(z + 2, 83, 0.9, 0.3); bell(z + 3.5, 88, 0.6, -0.3);

// Everything but the drums ducks under the kick.
const duck = new Float32Array(N).fill(1); for (const [b, g] of kicks) { const a = Math.round(b * B * SR), n = Math.round(0.24 * SR); for (let i = 0; i < n && a + i < N; i++) duck[a + i] = Math.min(duck[a + i], 1 - 0.72 * Math.min(1, g) * (1 - i / n) ** 1.6); }
// A hall: eight delay lines feeding each other.
const wet = bus(), D = [1557, 1907, 2293, 2741, 3167, 3593, 4007, 4507].map((d) => Math.round(d * 1.35)), lines = D.map((d) => new Float32Array(d)), lp = new Float32Array(8);
const sf = [filter(), filter()];
for (let i = 0; i < N; i++) { const sh = [0, 1].map((c) => sf[c](send[c][i], 240, 0.7, 2)); let sum = 0; const o = lines.map((l, k) => { lp[k] += 0.42 * (l[i % D[k]] - lp[k]); sum += lp[k]; return lp[k]; }); lines.forEach((l, k) => { l[i % D[k]] = (o[k] - sum * 0.25) * 0.8 + sh[k % 2] * 0.5; }); wet[0][i] = (o[0] - o[2] + o[4] - o[6]) * 0.42; wet[1][i] = (o[1] - o[3] + o[5] - o[7]) * 0.42; }
const door = [filter(), filter()], hp = [0, 0], px = [0, 0], out = Buffer.alloc(44 + N * 4), sa = T.street * B * SR, sb = T.cellar * B * SR, ka = T.dark * B * SR, kb = T.drop * B * SR; let peak = 0; const mix = bus();
for (let i = 0; i < N; i++) for (const c of [0, 1]) {
  let v = Math.tanh(drums[c][i] * 0.95) + Math.tanh((music[c][i] + wet[c][i]) * duck[i] * 0.85) + top[c][i];
  // Through the café door; and the tail of the build cut to silence.
  const X = 0.02 * SR; if (i >= sa - X && i < sb + X) { const u = Math.min(1, Math.max(0, (i - sa) / (sb - sa))), k = Math.min(1, (i - sa + X) / X, (sb + X - i) / X); v += (door[c](v, 130 + 420 * u ** 3, 0.8) * (0.7 + 0.5 * u) - v) * Math.max(0, k); }
  if (i >= ka && i < kb) v *= Math.max(Math.min(1, Math.max(0, (i - ka - 3.7 * B * SR) / (0.2 * B * SR))), Math.exp((-(i - ka) / SR) * 2.4));
  const y = v - px[c] + 0.9975 * hp[c]; px[c] = v; hp[c] = y; mix[c][i] = Math.tanh(y * 0.72) * Math.min(1, (N - i) / (1.4 * SR)); peak = Math.max(peak, Math.abs(mix[c][i]));
}
out.write('RIFF', 0); out.writeUInt32LE(36 + N * 4, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(2, 22); out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 4, 28); out.writeUInt16LE(4, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) for (const c of [0, 1]) out.writeInt16LE(Math.round((mix[c][i] / peak) * 0.89 * 32767), 44 + i * 4 + c * 2);
writeFileSync(process.argv[2] ?? '.tmp/score.wav', out); console.log('beats', total, 'seconds', (N / SR).toFixed(2), JSON.stringify(T));
