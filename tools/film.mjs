// The camera for every video of the game. `node tools/film.mjs festival crowd --keys C` films one take: see take.mjs for all it can do.
// With no words, a file name or --stills it makes the demo film, as it always did:
// The demo film: silent, rendered frame by frame with a fixed step and real motion blur, cut on the beat.
// Usage: node tools/film.mjs out.mp4 [width] [blur samples] [shots, e.g. 3-7]
//        node tools/film.mjs --stills folder/ [width] [1] [shots]   three frames of every shot
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { launch } from './browser.mjs';
import { SHOTS, BPM } from './film-shots.mjs';
if (process.argv[2] && process.argv[2] !== '--stills' && !/\.(mp4|mov|mkv)$/.test(process.argv[2])) { await import('./take.mjs'); process.exit(); }
const [out = '.tmp/film.mp4', width = '1920', blur = '4', range] = process.argv[2] === '--stills' ? process.argv.slice(3) : process.argv.slice(2);
const stills = process.argv[2] === '--stills', FPS = 24, w = +width, h = Math.round(w / 2.39 / 2) * 2, [lo, hi = lo] = (range ?? `0-${SHOTS.length - 1}`).split('-').map(Number);
const server = await createServer({ server: { port: 5197, host: '127.0.0.1' }, logLevel: 'error' }); await server.listen();
const browser = await launch(['--hide-scrollbars']);
const ff = stills ? null : spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });

/** Runs in the page: draws one frame of a shot and returns it as a JPEG. */
const draw = (s, i, n, fps, sub, bpm, quality) => {
  const { lab } = window, e = lab.show.engine, cam = e.rig.camera, gl = document.getElementById('c'), W = gl.width, H = gl.height;
  const film = (window.film ??= Object.assign(document.createElement('canvas'), { width: W, height: H })), g = film.getContext('2d'), z = H / 804;
  const spline = (pts, u) => { // Catmull-Rom through the points, so the camera never turns a corner.
    if (pts.length === 1) return pts[0];
    const f = Math.min(u, 0.99999) * (pts.length - 1), k = Math.floor(f), t = f - k, at = (j) => pts[Math.max(0, Math.min(pts.length - 1, j))], [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
    return b.map((_, q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t));
  };
  const EASE = { line: (u) => u, inout: (u) => u * u * (3 - 2 * u), in: (u) => u * u, out: (u) => 1 - (1 - u) * (1 - u), whip: (u) => u ** 5 };
  const code = (k) => (k === 'SPACE' ? 'Space' : k === 'DARK' ? 'Backspace' : `Key${k}`), beats = (t) => (t * bpm) / 60, wob = (t, a, p) => Math.sin(t * a + p) + 0.5 * Math.sin(t * a * 2.3 + p * 3);
  for (let q = 0; q < sub; q++) {
    // Shutter open for half of the frame, like a film camera.
    const t = (i + (q / sub) * 0.5) / fps, dt = q ? 0.5 / sub / fps : (1 - (0.5 * (sub - 1)) / sub) / fps, b = beats(t), was = beats(t - dt);
    for (const [on, off, k] of s.keys) { if (on >= 0 && on > was && on <= b) lab.keys([code(k)]); if (off > was && off <= b) lab.keys([], [code(k)]); }
    const u = EASE[s.ease ?? 'inout'](Math.min(1, t / ((n + (s.over ?? 0)) / fps))), p = spline(s.pos, u), l = spline(s.look, u), hand = s.hand ?? 0.02, fov = s.fov.length > 1 ? s.fov[0] + (s.fov[1] - s.fov[0]) * u : s.fov[0], roll = s.roll ? s.roll[0] + (s.roll[1] - s.roll[0]) * u : 0;
    e.rig.manual = true; cam.position.set(p[0] + wob(t, 1.3, 1) * hand, p[1] + wob(t, 1.7, 2) * hand, p[2]); cam.fov = fov;
    const L = Math.hypot(l[0] - p[0], l[1] - p[1], l[2] - p[2]) * hand * 0.12;
    cam.up.set(0, 1, 0); if (s.up) cam.up.set(...s.up); cam.lookAt(l[0] + wob(t, 0.9, 4) * L, l[1] + wob(t, 1.1, 5) * L, l[2]); cam.rotateZ((roll * Math.PI) / 180); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    lab.run(dt, dt); g.globalAlpha = 1 / (q + 1); g.drawImage(gl, 0, 0);
  }
  g.globalAlpha = 1;
  if (!s.bare) window.paint(g, W, H, z, s, i, n, fps, bpm);
  return film.toDataURL('image/jpeg', quality);
};

try {
  const page = await browser.newPage(); await page.setViewport({ width: w, height: h }); page.on('pageerror', (e) => console.log('pageerror', e.message));
  let stage = '', beat = 0, frame = 0, tail = []; const began = Date.now();
  for (const [index, s] of SHOTS.entries()) {
    // Cuts fall on the beat of the whole film, so rounding never piles up.
    beat += s.beats; const end = Math.round((beat * 60 * FPS) / BPM), n = end - frame; frame = end;
    if (index < lo || index > hi) continue;
    if (s.stage !== stage) { stage = s.stage; await page.goto(`http://127.0.0.1:5197/lab.html?stage=${stage}&w=${w}&h=${h}`); await page.waitForFunction('window.lab', { timeout: 60000 }); await page.addScriptTag({ url: '/tools/film-titles.js', type: 'module' }); await page.waitForFunction('window.paint'); }
    // Get up to speed before the shot begins: cloth moving, smoke drifting, early keys already down.
    await page.evaluate((s, bpm, draw, n) => { const { lab } = window; lab.show.allUp(); lab.show.ambience = s.amb; const c = lab.show.engine.rig; c.manual = true; c.camera.position.set(...s.pos[0]); c.camera.fov = s.fov[0]; c.camera.lookAt(...s.look[0]); c.camera.updateProjectionMatrix(); lab.run(2.2);
      const early = s.keys.filter((k) => k[0] < 0).sort((a, b) => a[0] - b[0]); let at = early.length ? early[0][0] : 0; for (const [on, , k] of early) { lab.run(((on - at) * 60) / bpm); at = on; lab.keys([k === 'SPACE' ? 'Space' : k === 'DARK' ? 'Backspace' : `Key${k}`]); } lab.run((-at * 60) / bpm); window.draw ??= eval(`(${draw})`); void n; }, s, BPM, draw.toString(), n);
    // Frames filmed past the cut, to dissolve into the next shot.
    await page.evaluate(async (list) => { window.tail = await Promise.all(list.map((src) => new Promise((r) => { const im = new Image(); im.onload = () => r(im); im.src = src; }))); }, tail); tail = [];
    const want = stills ? [0.06, 0.5, 0.94].map((u) => Math.round(u * (n - 1))) : null;
    for (let i = 0; i < n; i++) {
      if (want && !want.includes(i)) { await page.evaluate((s, i, n, fps, bpm) => { const code = (k) => (k === 'SPACE' ? 'Space' : k === 'DARK' ? 'Backspace' : `Key${k}`), b = (i / fps) * bpm / 60, was = ((i - 1) / fps) * bpm / 60; for (const [on, off, k] of s.keys) { if (on >= 0 && on > was && on <= b) window.lab.keys([code(k)]); if (off > was && off <= b) window.lab.keys([], [code(k)]); } window.lab.run(1 / fps, 1 / fps); }, s, i, n, FPS, BPM); continue; }
      const data = await page.evaluate((s, i, n, fps, sub, bpm, q) => window.draw(s, i, n, fps, sub, bpm, q), s, i, n, FPS, stills ? 1 : +blur, BPM, 0.95), jpg = Buffer.from(data.split(',')[1], 'base64');
      if (stills) writeFileSync(`${out}${String(index).padStart(2, '0')}-${want.indexOf(i)}.jpg`, jpg);
      else if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once('drain', r));
    }
    if (!stills) for (let i = n; i < n + (s.over ?? 0); i++) tail.push(await page.evaluate((s, i, n, fps, sub, bpm) => window.draw({ ...s, bare: true }, i, n, fps, sub, bpm, 0.9), s, i, n, FPS, +blur, BPM));
    console.log(index, s.stage, n, `${((Date.now() - began) / 1000).toFixed(0)}s`);
  }
  console.log('film', (frame / FPS).toFixed(1), 's');
} finally { if (ff) { ff.stdin.end(); await new Promise((r) => ff.on('close', r)); } await browser.close(); await server.close(); }
