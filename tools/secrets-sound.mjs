// How loud the small sounds are beside the ones the game already has. Reads files only, plays nothing.
// First: SOUND=1 node tools/e2e-secrets.mjs. Then: node tools/secrets-sound.mjs. Loudness in LUFS, peaks in dBFS, all at the volume the game starts with.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
const RATE = 44100, db = (x) => 20 * Math.log10(Math.max(x, 1e-6)), f = (x) => (x < -90 ? '  -  ' : x.toFixed(1).padStart(5));
/** One second-order filter over a whole channel. */
const run = (x, [b0, b1, b2, a1, a2]) => { const y = new Float32Array(x.length); let p = 0, q = 0; for (let i = 0; i < x.length; i++) { const v = x[i], o = b0 * v + p; p = b1 * v - a1 * o + q; q = b2 * v - a2 * o; y[i] = o; } return y; };
const high = (hz, Q) => { const w = (2 * Math.PI * hz) / RATE, c = Math.cos(w), a = Math.sin(w) / (2 * Q), n = 1 + a; return [(1 + c) / 2 / n, -(1 + c) / n, (1 + c) / 2 / n, (-2 * c) / n, (1 - a) / n]; };
const shelf = (hz, gain, Q) => { const A = 10 ** (gain / 40), w = (2 * Math.PI * hz) / RATE, c = Math.cos(w), a = Math.sin(w) / (2 * Q), s = 2 * Math.sqrt(A) * a, n = A + 1 - (A - 1) * c + s; return [(A * (A + 1 + (A - 1) * c + s)) / n, (-2 * A * (A - 1 + (A + 1) * c)) / n, (A * (A + 1 + (A - 1) * c - s)) / n, (2 * (A - 1 - (A + 1) * c)) / n, (A + 1 - (A - 1) * c - s) / n]; };
/** Loudest 0.4 s and loudest 3 s, weighted like the ear (BS.1770). `small` hears it through a laptop, which has nothing under 180 Hz. */
function loud(chs, small = false) {
  const n = chs[0].length, H = RATE / 10, sums = new Float64Array(Math.ceil(n / H)); for (const x of chs) { let y = run(run(x, shelf(1681.97, 4, 0.7072)), high(38.135, 0.5003)); if (small) y = run(run(y, high(180, 0.54)), high(180, 1.31)); for (let i = 0; i < n; i++) sums[Math.floor(i / H)] += y[i] * y[i]; }
  const top = (k) => { let best = 0, s = 0; for (let i = 0; i < sums.length; i++) { s += sums[i]; if (i >= k) s -= sums[i - k]; best = Math.max(best, s); } return best > 1e-12 ? -0.691 + 10 * Math.log10(best / (k * H)) : -99; }; return [top(4), top(30)];
}
const peak = (chs) => { let m = 0; for (const x of chs) for (const v of x) m = Math.max(m, Math.abs(v)); return m; };
/** Cuts: a jump between two samples far above what the sound around it does. Counts them, and gives the worst and where. */
function cuts(chs) {
  let n = 0, worst = 0, at = 0, last = -1; for (const x of chs) { const W = 1764; for (let i = W; i + W < x.length; i += 1) { const d = Math.abs(x[i + 1] - 2 * x[i] + x[i - 1]); if (d < 0.002) continue; let m = 0; for (let k = i - W; k <= i + W; k++) if (Math.abs(k - i) > 4) m = Math.max(m, Math.abs(x[k + 1] - 2 * x[k] + x[k - 1])); if (d > 6 * m) { if (i - last > W) n++; last = i; if (d > worst) { worst = d; at = i / RATE; } } } last = -1; } return n ? `${n} (${db(worst).toFixed(0)} dB at ${at.toFixed(1)} s)` : '0';
}
const split = (buf, k, use) => { const d = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength >> 2), n = Math.floor(d.length / k); return use.map((c) => { const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = d[i * k + c]; return x; }); };
const src = readFileSync('src/audio/sound.ts', 'utf8'), level = Object.fromEntries([...src.match(/const levels[^{]*\{([^}]*)\}/)[1].matchAll(/(\w+): ([\d.]+)/g)].map((m) => [m[1], Number(m[2])]));
console.log('the game            0.4 s   3 s | laptop 0.4 s | peak');
for (const file of readdirSync('public/sounds').filter((x) => x.endsWith('.mp3'))) { const name = file.slice(0, -4), g = (level[name] ?? 0.16) * 0.5, chs = split(execFileSync('ffmpeg', ['-v', 'error', '-i', `public/sounds/${file}`, '-af', `volume=${g},apad=pad_dur=1`, '-ac', '2', '-ar', `${RATE}`, '-f', 'f32le', '-'], { maxBuffer: 1 << 29 }), 2, [0, 1]), [a, b] = loud(chs), [c] = loud(chs, true); console.log(`${(name + (name in level ? '' : ' (bed)')).padEnd(18)} ${f(a)} ${f(b)} |        ${f(c)} | ${f(db(peak(chs)))}`); }
console.log('\nthe secrets         0.4 s   3 s | laptop 0.4 s | peak  after limiter | cuts');
for (const file of readdirSync('.tmp/segredos/sound').filter((x) => x.endsWith('.f32')).sort()) { const buf = readFileSync(`.tmp/segredos/sound/${file}`), a = split(buf, 4, [0, 1]), b = split(buf, 4, [2, 3]), [m, s] = loud(a), [l] = loud(a, true); if (peak(a) < 1e-5) continue; console.log(`${file.slice(0, -4).padEnd(18)} ${f(m)} ${f(s)} |        ${f(l)} | ${f(db(peak(a)))} ${f(db(peak(b)))}         | ${cuts(a)}`); }
