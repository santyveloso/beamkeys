/** Looks for what an eye would catch: flashing, still or empty pictures, cuts off the beat, a lens too close to something. */
import { spawnSync } from 'node:child_process';
const gray = (file, w, h) => { const b = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=${w}:${h}:flags=area,format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 2 ** 31 - 1 }).stdout, n = b.length / (w * h); return Array.from({ length: n }, (_, i) => b.subarray(i * w * h, (i + 1) * w * h)); };
export async function check(file, { fps, lead, bpm, shots, near }) {
  const small = gray(file, 32, 13), mid = gray(file, 240, 100), bad = [], lum = small.map((p) => p.reduce((a, v) => a + v, 0) / p.length / 255);
  // Flashing: turns of brightness of a tenth or more, over the whole picture. Six turns a second are three flashes, the limit for people with photosensitive epilepsy.
  const turns = []; let low = lum[0], high = lum[0], way = 0; lum.forEach((v, i) => { if (way <= 0 && v - low >= 0.1) { turns.push(i); way = 1; high = v; } else if (way >= 0 && high - v >= 0.1) { turns.push(i); way = -1; low = v; } if (way > 0) high = Math.max(high, v); else if (way < 0) low = Math.min(low, v); else { low = Math.min(low, v); high = Math.max(high, v); } });
  let worst = 0, when = 0; turns.forEach((t, i) => { const n = turns.filter((x, k) => k >= i && x < t + fps).length; if (n > worst) { worst = n; when = t; } }); if (worst > 6) bad.push(`flashing: ${worst} turns in the second from ${(when / fps).toFixed(1)} s`);
  for (const s of shots) {
    const a = s.a + lead, z = Math.min(s.z + lead, mid.length); let same = 0, empty = 0; for (let f = a; f < z; f++) { if (f > a && Buffer.compare(mid[f], mid[f - 1]) === 0) same++; if (Math.max(...mid[f]) < 26) empty++; }
    const moving = z - a - 1; if (moving > 2 && same > moving * 0.3) bad.push(`shot ${s.i}: ${same} of ${moving} pictures repeat`); if (empty > (z - a) * 0.4) bad.push(`shot ${s.i}: ${empty} of ${z - a} pictures are nearly black`);
    const off = Math.abs(s.beat * 2 - Math.round(s.beat * 2)) / 2; if (off > 0.01) bad.push(`shot ${s.i}: cut at beat ${s.beat}, off the half beat by ${((off * 60000) / bpm).toFixed(0)} ms`); if (s.z - s.a < 6) bad.push(`shot ${s.i}: only ${s.z - s.a} pictures long`);
    const here = near.filter((q) => q.b >= s.beat && q.b < (shots[s.i + 1]?.beat ?? 1e9)); for (const [k, least] of [['block', 0.5], ['man', 0.02], ['wall', 0.15], ['cable', 0.15]]) { const m = here.reduce((p, q) => (q[k] < p[k] ? q : p), { [k]: 99 }); if (m[k] < least) bad.push(`shot ${s.i}: the lens is ${m[k]} m from the ${k} at beat ${m.b}`); }
  }
  console.log(`checked: ${worst} turns of brightness a second at most, brightest ${Math.max(...lum).toFixed(2)}`); console.log(bad.length ? bad.map((x) => '  ! ' + x).join('\n') : '  nothing wrong found'); return bad;
}
