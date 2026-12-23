// Renders the demo film frame by frame with a fixed step: silent, and independent of how fast the machine is.
// Usage: node tools/video.mjs out.mp4 [w] [h] [fps] [only,these,stages]
import { spawn } from 'node:child_process';
import { createServer } from 'vite';
import { launch } from './browser.mjs';
const [out = '.tmp/film.mp4', w = '1920', h = '1080', fps = '30', only] = process.argv.slice(2);
/** stage, seconds, palette, camera (preset, or two positions with two targets and a lens), and when keys go down and up. */
const SCENES = [
  { stage: 'festival', name: 'Festival', s: 5, amb: 0, cam: 'crowd', keys: [[0.05, 3, 'Q'], [2.4, 5, 'D'], [2.8, 5, 'T']] },
  { stage: 'eightball', name: '8 Ball', s: 6, amb: 4, move: [[-3, 3, 38], [2, 3.6, 27], [0, 9, 0], [0, 10.5, 0], 66], keys: [[0.5, 4.5, 'T'], [3.4, 7, 'Z']] },
  { stage: 'eightball', name: '8 Ball', s: 4, amb: 4, move: [[-24, 7, 34], [-14, 6.4, 27], [2, 10.5, 2], [2, 11, 4], 58], keys: [[0.4, 4, 'Q']] },
  { stage: 'paperbark', name: 'Paperbark', s: 5, amb: 4, move: [[4, 2.4, 24], [-4, 2.8, 17], [0, 7.4, 2], [0, 8.6, 4], 80], keys: [[0.5, 4, 'P'], [2.6, 6, 'Z']] },
  { stage: 'wicker', name: 'Wicker', s: 6, amb: 1, move: [[-12, 5, 33], [2, 3.4, 22], [0, 9, 0], [0, 9.6, 0], 62], keys: [[1, 6.6, 'U'], [3.4, 5.6, 'C']] },
  { stage: 'helix', name: 'Helix', s: 6, amb: 0, move: [[-20, 4, 25], [5, 3.4, 26], [0, 10, 0], [0, 9.8, 0], 64], keys: [[0.4, 3.2, 'D'], [2.8, 6, 'O']] },
  { stage: 'well', name: 'The Well', s: 3, amb: 2, cam: 'crowd', keys: [[0.3, 4, 'I']] },
  { stage: 'shards', name: 'Shards', s: 3, amb: 0, cam: 'crowd', keys: [[0.3, 4, 'W'], [2, 4, 'L']] },
  { stage: 'lattice', name: 'Hive', s: 3, amb: 3, cam: 'crowd', keys: [[0.3, 4, 'T']] },
  { stage: 'arena', name: 'Arena', s: 5, amb: 2, cam: 'crowd', keys: [[0.3, 5, 'Y'], [2, 5, 'SPACE']] },
].filter((s) => !only || only.split(',').includes(s.stage));
const server = await createServer({ server: { port: 5197, host: '127.0.0.1' }, logLevel: 'error' }); await server.listen();
const browser = await launch(['--hide-scrollbars']);
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', fps, '-c:v', 'mjpeg', '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
try {
  const page = await browser.newPage(); await page.setViewport({ width: +w, height: +h }); page.on('pageerror', (e) => console.log('pageerror', e.message));
  let stage = '';
  for (const s of SCENES) {
    if (s.stage !== stage) { stage = s.stage; await page.goto(`http://127.0.0.1:5197/lab.html?stage=${stage}&w=${w}&h=${h}`); await page.waitForFunction('window.lab', { timeout: 60000 }); }
    await page.evaluate((s) => { const { lab } = window; lab.show.allUp(); lab.show.ambience = s.amb; lab.show.engine.rig.manual = false; lab.cam(s.cam ?? 'crowd'); lab.run(2.5); }, s);
    const n = Math.round(s.s * fps);
    for (let i = 0; i < n; i++) {
      const data = await page.evaluate((s, i, n, fps) => {
        const { lab } = window, t = i / fps, code = (k) => (k === 'SPACE' ? 'Space' : `Key${k}`), e = lab.show.engine, was = (i - 1) / fps;
        for (const [a, b, k] of s.keys) { if (a > was && a <= t) lab.keys([code(k)]); if (b > was && b <= t) lab.keys([], [code(k)]); }
        if (s.move) { const [p, q, l, m, fov] = s.move, u = i / (n - 1), k = u * u * (3 - 2 * u), mix = (a, b) => a.map((v, j) => v + (b[j] - v) * k), c = e.rig.camera; e.rig.manual = true; c.position.set(...mix(p, q)); c.fov = fov; c.lookAt(...mix(l, m)); c.updateProjectionMatrix(); }
        lab.run(1 / fps, 1 / fps);
        const gl = document.getElementById('c'), W = gl.width, H = gl.height, o = (window.film ??= Object.assign(document.createElement('canvas'), { width: W, height: H })), g = o.getContext('2d'), z = H / 1080;
        g.globalAlpha = 1; g.drawImage(gl, 0, 0);
        // Which keys are held, and where we are.
        g.font = `600 ${26 * z}px "Archivo Variable", sans-serif`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#fff'; g.globalAlpha = 0.85; g.fillText(s.name, 56 * z, H - 64 * z);
        let x = W - 56 * z; g.textAlign = 'center';
        for (const [a, b, k] of [...s.keys].reverse()) { const cw = (k === 'SPACE' ? 150 : 58) * z; x -= cw; const on = t >= a && t < b; g.globalAlpha = on ? 1 : 0.3; g.beginPath(); g.roundRect(x, H - 93 * z, cw, 58 * z, 12 * z); if (on) { g.fillStyle = '#fff'; g.fill(); g.fillStyle = '#000'; } else { g.strokeStyle = '#fff'; g.lineWidth = 2 * z; g.stroke(); g.fillStyle = '#fff'; } g.fillText(k, x + cw / 2, H - 63 * z); x -= 12 * z; }
        // Short fades between places.
        const f = Math.min(1, i / (0.25 * fps), (n - 1 - i) / (0.25 * fps)); if (f < 1) { g.globalAlpha = 1 - f; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); }
        return o.toDataURL('image/jpeg', 0.93);
      }, s, i, n, +fps);
      if (!ff.stdin.write(Buffer.from(data.split(',')[1], 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
    }
    console.log(s.name, n);
  }
} finally { ff.stdin.end(); await new Promise((r) => ff.on('close', r)); await browser.close(); await server.close(); }
