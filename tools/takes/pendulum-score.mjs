// Writes the sound of the one-take film as a WAV, from the same score as light, motors and lens. Everything is synthesised here; nothing is played aloud.
// Usage: node tools/takes/pendulum-score.mjs out.wav
import { writeFileSync } from 'node:fs';
import take from './pendulum.mjs';
const SR = 48000, B = 60 / take.bpm, TAU = Math.PI * 2, N = Math.round(take.beats * B * SR), bus = () => [new Float32Array(N), new Float32Array(N)];
const dry = bus(), low = bus(), send = bus(); let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; }, hz = (m) => 440 * 2 ** ((m - 69) / 12), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
/** State-variable filter: 0 low, 1 band, 2 high. */
const filter = () => { let a = 0, b = 0; return (x, fc, q = 0.7, mode = 0) => { const g = Math.tan((Math.PI * clamp(fc, 15, 20000)) / SR), k = 1 / q, h = (x - (k + g) * a - b) / (1 + g * (g + k)), bd = g * h + a, lo = g * bd + b; a = g * h + bd; b = g * bd + lo; return mode === 0 ? lo : mode === 1 ? bd * k : h; }; };
function voice(out, beat, len, gain, pan, f, wet = 0) { const a = Math.round(beat * B * SR), n = Math.round(len * B * SR), L = gain * Math.cos(((pan + 1) * Math.PI) / 4), R = gain * Math.sin(((pan + 1) * Math.PI) / 4); for (let i = 0; i < n && a + i < N; i++) { const v = f(i / SR, i / n) * Math.min(1, (n - i) / 400); if (a + i < 0) continue; out[0][a + i] += v * L; out[1][a + i] += v * R; if (wet) { send[0][a + i] += v * L * wet; send[1][a + i] += v * R * wet; } } }
const saw = (p, w) => { const d = w / SR, u = p - Math.floor(p); let v = 2 * u - 1; if (u < d) { const x = u / d; v -= x + x - x * x - 1; } else if (u > 1 - d) { const x = (u - 1) / d; v -= x * x + x + x + 1; } return v; };
/** Speed and height of the block, read from the motors' own score. */
const hang = (b) => { const K = take.hang; let i = 0; while (i < K.length - 2 && K[i + 1][0] <= b) i++; const p = K[i], q = K[i + 1], u = clamp((b - p[0]) / (q[0] - p[0])), far = Math.hypot(...[1, 2, 3, 4].map((k) => (q[k] - p[k]) * [6, 6, 12, 1][k - 1])); return { v: (far / ((q[0] - p[0]) * B)) * 6 * u * (1 - u), y: p[4] + (q[4] - p[4]) * u * u * (3 - 2 * u) }; };

// The room: water, air, and a mains hum in A that is there whenever the edges are lit.
for (const s of [-1, 1]) { const f = filter(), g = filter(); voice(dry, 0, take.beats, 0.05, s, (t) => { const b = t / B; return (f(rnd(), 240 + 90 * Math.sin(t * 0.7 + s), 0.6) * 1.6 + g(rnd(), 5200, 0.8, 1) * 0.07) * (b > 29.6 && b < 32 ? 0.25 : 1) * ss(0, 3, b); }); }
voice(low, 0, 31.7, 0.15, 0, (t) => { const b = t / B, on = ss(0.4, 5, b) * (1 - ss(29.5, 29.7, b)); return (Math.sin(TAU * 55 * t) + 0.4 * Math.sin(TAU * 110.3 * t) + 0.12 * Math.sin(TAU * 330.7 * t) * (0.5 + 0.5 * Math.sin(t * 1.7))) * on; }, 0.3);
// Glass drops on the water while we look at the wrong side of it.
for (const [b, m, pan] of [[2, 81, -0.5], [3.5, 88, 0.4], [5, 84, 0.1], [6.5, 93, -0.3], [8, 81, 0.6], [57.5, 81, -0.5], [59, 88, 0.4], [60.5, 84, 0]]) voice(dry, b, 4, 0.13, pan, (t) => Math.sin(TAU * hz(m) * t + 1.6 * Math.exp(-t * 9) * Math.sin(TAU * hz(m) * 2.76 * t)) * Math.exp(-t * 3.4), 1.4);
// The world turns over: a tone that falls while its overtones rise.
for (const [a, len] of [[6, 7], [55.5, 6]]) for (const s of [-1, 1]) { let p = 0, q = 0; const f = filter(); voice(dry, a, len, 0.17, s * 0.8, (t, u) => { const e = Math.sin(Math.PI * u) ** 1.3; p += (110 - 55 * u + s * 0.4) / SR; q += (220 + 660 * u * u + s) / SR; return (f(saw(p, 90) + 0.4 * rnd(), 200 + 2600 * e, 1.4) * 0.8 + 0.25 * Math.sin(TAU * q)) * e; }, 0.8); }

// Motors: tonnes on four winches. Pitch and weight follow the real speed of the block.
{ let p = 0; const f = filter(), g = filter(), c = filter(); voice(low, 0, take.beats, 0.5, 0, (t) => { const { v } = hang(t / B), k = clamp(v / 3), b = t / B; p += (31 + 17 * k) / SR; const teeth = Math.sin(TAU * p * 12) * Math.sin(TAU * p) ** 2; return (f(saw(p, 40), 90 + 380 * k, 1.2) * 0.8 + 0.12 * teeth + g(rnd(), 160 + 420 * k, 3, 1) * 0.3 + c(rnd(), 900 + 500 * k, 14, 1) * 0.12 * (0.5 + 0.5 * Math.sin(TAU * p * 0.5))) * k ** 0.7 * (b < 32 ? 1 : 0.55); }, 0.25); }
// Steel complains.
const creak = (b, m, g, pan) => { let p = 0; const f = [filter(), filter(), filter()]; voice(dry, b, 2.4, g, pan, (t, u) => { const w = hz(m) * (1 + 0.12 * Math.sin(t * 5) - 0.18 * u); p += (w * (0.12 + 0.03 * Math.sin(t * 23))) / SR; const x = (p % 1 < 0.09 ? 1 : 0) * (0.6 + 0.4 * rnd()); return (f[0](x, w, 30, 1) + f[1](x, w * 2.41, 26, 1) * 0.7 + f[2](x, w * 3.87, 22, 1) * 0.4) * Math.sin(Math.PI * u) ** 0.8; }, 1.1); };
[[13, 45, 0.8, -0.5], [17.5, 41, 0.9, 0.6], [22, 47, 0.9, -0.3], [26.3, 40, 1.2, 0.3], [28.6, 38, 1.4, 0], [41.5, 43, 0.7, 0.5], [45, 40, 0.8, -0.4]].forEach((a) => creak(...a));

const kicks = []; const kick = (b, g = 1, long = 0) => { kicks.push([b, g]); let p = 0; voice(low, b, long ? 5 : 0.95, 1.0 * g, 0, (t) => { p += (46 + 170 * Math.exp(-t * 38) + 1100 * Math.exp(-t * 420)) / SR; return Math.tanh(2.2 * Math.sin(TAU * p) * Math.exp(-t * (long ? 2.2 : 8.5))); }); };
const boom = (b, g = 1) => { let p = 0; const f = filter(); voice(low, b, 8, 0.8 * g, 0, (t) => { p += (31 + 60 * Math.exp(-t * 7)) / SR; return Math.tanh(1.7 * Math.sin(TAU * p) * Math.exp(-t * 1.2)) + f(rnd(), 200 + 7000 * Math.exp(-t * 6), 0.7) * Math.exp(-t * 2.4) * 0.6; }, 0.5); };
/** A lamp of many amperes closing its contact. */
const relay = (b, g = 1, pan = 0) => { const f = filter(), h = filter(); voice(dry, b, 1, 0.5 * g, pan, (t) => f(rnd(), 2300, 3, 1) * Math.exp(-t * 260) * 2 + h(rnd(), 420, 5, 1) * Math.exp(-t * 60) * 1.4 + Math.sin(TAU * 100 * t) * Math.exp(-t * 9) * 0.16, 0.9); };
const hat = (b, g, open, pan) => { const f = filter(); voice(dry, b, open ? 0.6 : 0.22, 0.2 * g, pan, (t) => f(rnd(), 8300, 0.8, 2) * Math.exp(-t * (open ? 12 : 60))); };
const clap = (b, g) => { for (const s of [-1, 1]) { const f = filter(); voice(dry, b + (s > 0 ? 0.004 : 0), 0.9, 0.55 * g, s * 0.7, (t) => f(rnd(), 1700, 1.3, 1) * (t < 0.028 ? Math.exp(-((t % 0.0095) * 260)) : Math.exp(-(t - 0.028) * 15)), 0.35); } };
const chord = (b, len, notes, g, c0, c1, wet) => { for (const [k, m] of notes.entries()) for (const d of [-0.11, 0.03, 0.1]) { const f = filter(), w = hz(m + d), ph = Math.abs(rnd()); voice(dry, b, len, 0.055 * g, clamp(d * 8 + (k % 2 ? 0.2 : -0.2), -1, 1), (t, u) => f(saw(ph + w * t, w), c0 + (c1 - c0) * u, 1.1) * Math.min(1, t * 40) * (1 - ss(0.85, 1, u)), wet); } };
const acid = (b, m, open, g = 1) => { let p = 0; const f = filter(); voice(dry, b, 0.24, 0.32 * g, 0, (t) => { p += hz(m) / SR; return Math.tanh(2 * f(saw(p, hz(m)), 140 + open * Math.exp(-t * 14), 5)); }, 0.12); };

// It wakes: one lamp finds the person, then the row walks along the block. Each step has its contact.
relay(11, 1.2); boom(11, 0.5);
for (let b = 15; b < 24; b += 1) { relay(b, 0.55, ((b * 0.618) % 1) * 1.6 - 0.8); voice(low, b, 0.9, 0.4, 0, (t) => Math.sin(TAU * (44 * t + 1.4 * (1 - Math.exp(-t * 30)))) * Math.exp(-t * 8), 0.3); voice(low, b + 0.28, 0.7, 0.24, 0, (t) => Math.sin(TAU * (41 * t + (1 - Math.exp(-t * 30)))) * Math.exp(-t * 10), 0.3); }
// It comes down: the heart hurries and the lasers sing.
for (const b of [24, 25, 26, 27, 28, 28.5]) { relay(b, 1.1); kick(b, 0.55 + (b - 24) * 0.09); }
chord(15, 14.5, [45, 52, 59, 60], 0.9, 180, 1500, 0.6); chord(22, 7.5, [69, 72, 76, 83], 0.8, 300, 5200, 0.7);
for (let k = 0; k < 30; k++) acid(22 + k / 4, [57, 60, 57, 64, 57, 65, 60, 68][k % 8], 300 + k * 110, 0.35 + k * 0.02);
{ const f = filter(); let p = 0; voice(dry, 24, 5.55, 0.5, 0, (t, u) => { p += (110 * 2 ** (u * 2.5)) / SR; return (f(rnd(), 200 + 9000 * u ** 2.2, 1.5, 1) + 0.25 * saw(p, 200)) * u ** 2; }, 0.4); }
// Almost nothing: one lamp, one breath, one heart.
relay(30, 0.8); for (const b of [30, 30.3, 31, 31.3]) voice(low, b, 0.8, 0.5, 0, (t) => Math.sin(TAU * (43 * t + 1.2 * (1 - Math.exp(-t * 34)))) * Math.exp(-t * 11));
{ const f = filter(); voice(dry, 30.1, 1.5, 0.11, 0, (t, u) => f(rnd(), 900 + 900 * Math.sin(Math.PI * u), 1.6, 1) * Math.sin(Math.PI * u) ** 2, 0.2); }
// It lets go.
const drop = (a, z, open) => { for (let b = a; b < z; b++) { kick(b, 1); hat(b + 0.5, 1.2, true, -0.2); if ((b - a) % 2 === 1) clap(b, 0.9); } for (let k = 0; k < (z - a) * 4; k++) { const b = a + k / 4 + (k % 2 ? 0.035 : 0); hat(b, k % 2 ? 0.35 : 0.6, false, 0.35); if (k % 4) acid(b, [33, 33, 45, 33, 36, 33, 48, 40, 33, 45, 33, 52, 33, 36, 45, 31][k % 16], open + 900 * Math.sin((k / 16) * Math.PI), 1); } };
boom(32, 1.3); drop(32, 40.5, 2200); for (const [b, n] of [[32, [57, 64, 67, 72, 76]], [34.75, [57, 64, 67, 72, 79]], [36, [53, 60, 64, 69, 76]], [38.75, [55, 62, 67, 71, 74]]]) chord(b, 2, n, 1.7, 5200, 900, 0.5);
{ const f = filter(); for (const b of [32, 48]) voice(dry, b, 6, 0.3, 0, (t) => f(rnd(), 5200, 0.7, 2) * Math.exp(-t * 1.6), 0.6); }
// From above: everything goes far away, and one lamp stays.
boom(41, 0.8); chord(41, 7, [45, 57, 64, 71, 76], 1.1, 700, 1300, 1); for (const [b, m] of [[42, 88], [43.5, 83], [45, 84], [46.5, 79]]) voice(dry, b, 5, 0.16, Math.sin(b * 3), (t) => (Math.sin(TAU * hz(m) * t) + 0.3 * Math.sin(TAU * hz(m) * 2.01 * t)) * Math.exp(-t * 1.6) * Math.min(1, t * 90), 1.3);
for (let b = 42; b < 47; b += 1) voice(low, b, 0.9, 0.38, 0, (t) => Math.sin(TAU * (43 * t + 1.3 * (1 - Math.exp(-t * 30)))) * Math.exp(-t * 8), 0.3);
{ const f = filter(); voice(dry, 45.5, 2.45, 0.5, 0, (t, u) => f(rnd(), 200 + 9000 * u * u, 1.4, 1) * u ** 3, 0.3); }
// Home.
boom(48, 1.3); drop(48, 55, 3200); for (const [b, n] of [[48, [57, 64, 69, 72, 76]], [50, [53, 60, 69, 72, 77]], [52, [48, 60, 67, 72, 76]], [54, [55, 62, 67, 74, 79]]]) chord(b, 2, n, 2, 4200, 2600, 0.5);
[[48, 88], [48.75, 91], [49.5, 88], [50.5, 86], [51.25, 84], [52, 83], [52.75, 84], [53.5, 88], [54.25, 95]].forEach(([b, m], i) => voice(dry, b, 3, 0.2, i % 2 ? 0.4 : -0.4, (t) => (Math.sin(TAU * hz(m) * t + 0.9 * Math.exp(-t * 6) * Math.sin(TAU * hz(m) * 2 * t))) * Math.exp(-t * 3.2), 0.9));
boom(55, 1); relay(56.5, 1.1); chord(55, 7, [45, 57, 64, 67, 71], 1.1, 1500, 160, 0.9);

// The hall: concrete, twenty metres by forty-eight. Everything but the low end steps aside for the kick.
const duck = new Float32Array(N).fill(1); for (const [b, g] of kicks) { const a = Math.round(b * B * SR), n = Math.round(0.26 * SR); for (let i = 0; i < n && a + i < N; i++) duck[a + i] = Math.min(duck[a + i], 1 - 0.68 * Math.min(1, g) * (1 - i / n) ** 1.5); }
const D = [2311, 2903, 3547, 4211, 4919, 5477, 6143, 6841], lines = D.map((d) => new Float32Array(d)), lp = new Float32Array(8), hp = [filter(), filter()], cut = [filter(), filter()], mix = bus(); let peak = 0;
for (let i = 0; i < N; i++) {
  const x = [0, 1].map((c) => hp[c](send[c][i], 180, 0.7, 2)); let sum = 0; const o = lines.map((l, k) => { lp[k] += 0.36 * (l[i % D[k]] - lp[k]); sum += lp[k]; return lp[k]; }); lines.forEach((l, k) => { l[i % D[k]] = (o[k] - sum * 0.25) * 0.86 + x[k % 2] * 0.42; });
  // The black before the drop is really black: the hall is cut off too.
  const b = i / SR / B, hush = 1 - 0.93 * ss(29.55, 29.75, b) * (1 - ss(31.97, 32, b)), wet = [o[0] - o[2] + o[4] - o[6], o[1] - o[3] + o[5] - o[7]];
  for (const c of [0, 1]) { const v = Math.tanh(low[c][i] * 0.95) + Math.tanh((dry[c][i] + wet[c] * 0.5 * hush) * duck[i] * 1.15) * 0.95, y = Math.tanh(cut[c](v, 26, 0.7, 2) * 0.82) * Math.min(1, i / 2000, (N - i) / (0.5 * SR)); mix[c][i] = y; peak = Math.max(peak, Math.abs(y)); }
}
const out = Buffer.alloc(44 + N * 4); out.write('RIFF', 0); out.writeUInt32LE(36 + N * 4, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(2, 22); out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 4, 28); out.writeUInt16LE(4, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) for (const c of [0, 1]) out.writeInt16LE(Math.round((mix[c][i] / peak) * 0.89 * 32767), 44 + i * 4 + c * 2);
writeFileSync(process.argv[2] ?? '.tmp/pendulum.wav', out); console.log((N / SR).toFixed(2), 's, peak before levelling', peak.toFixed(2));
