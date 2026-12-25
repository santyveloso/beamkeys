/**
 * One unbroken take, computed frame by frame in the real engine: many exposures per frame, a lens with focus and weight.
 *
 *   node tools/oner.mjs pendulum --at 0,8,16           stills at those beats
 *   node tools/oner.mjs pendulum --sheet 2             a still every two beats
 *   node tools/oner.mjs pendulum --film out.mp4        the film; --sound score.wav puts the music on it
 *   node tools/oner.mjs pendulum --check               how close the lens gets to anything
 *
 * Options: --size 1920x804  --n 16 (exposures per frame)  --fps 24  --part 1/2 (frames of one half, as pictures)  --out folder/
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { launch } from './browser.mjs';
const args = process.argv.slice(2), opt = {}; for (let i = args.length - 1; i >= 0; i--) if (args[i].startsWith('--')) { opt[args[i].slice(2)] = args[i + 1] ?? true; args.splice(i, 2); }
const { default: take } = await import(`./takes/${args[0]}.mjs`), [w, h] = (opt.size ?? (opt.film ? '1920x804' : '960x402')).split('x').map(Number), fps = +(opt.fps ?? 24), n = +(opt.n ?? (opt.film ? 16 : 8)), out = opt.out ?? `.tmp/${args[0]}/`, total = Math.round((take.beats * 60 * fps) / take.bpm);
mkdirSync(out, { recursive: true });
const server = await createServer({ cacheDir: process.cwd() + '/.tmp/vite-oner', server: { port: Number(process.env.PORT ?? 5196), host: '127.0.0.1', hmr: false }, logLevel: 'error' }); await server.listen();
const browser = await launch(['--hide-scrollbars']);
let ff = null;
try {
  const page = await browser.newPage(); await page.setViewport({ width: 800, height: 450 }); page.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 900))); page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) console.log(m.text().slice(0, 900)); });
  await page.goto(`http://127.0.0.1:${server.config.server.port}/lab.html?stage=${take.stage}&w=${w}&h=${h}`); await page.waitForFunction('window.lab', { timeout: 60000 });
  await page.evaluate(async (name) => { const [{ setup }, { defaultLayer }, { HANGS }] = await Promise.all([import('/tools/oner-page.js'), import('/src/core/keymap.ts'), import('/src/core/flown.ts')]), { default: take } = await import(`/tools/takes/${name}.mjs`); window.lab.layer = defaultLayer; window.lab.left = HANGS.left.slice(0, 3); window.take = setup(take); }, args[0]);
  const shot = async (i, k) => Buffer.from((await page.evaluate((i, fps, k, open) => { window.take.frame(i, fps, k, open); return document.getElementById('c').toDataURL('image/png'); }, i, fps, k, take.shutter ?? 0.5)).split(',')[1], 'base64');
  const near = await page.evaluate((beats) => { const all = []; for (let b = 0; b <= beats; b += 0.125) all.push({ b, ...window.take.room(b) }); return all; }, take.beats);
  for (const k of ['block', 'cable', 'man', 'wall']) { const m = near.reduce((a, c) => (c[k] < a[k] ? c : a)); console.log('nearest', k, m[k], 'm at beat', m.b, 'lens', m.eye.join(',')); }
  if (opt.check) { /* only the distances */ }
  else if (opt.film) {
    const began = Date.now();
    ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-', ...(opt.sound ? ['-i', opt.sound] : []), '-c:v', 'libx264', '-preset', 'slow', '-crf', opt.crf ?? '15', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-vf', 'scale=out_color_matrix=bt709', ...(opt.sound ? ['-c:a', 'aac', '-b:a', '256k', '-shortest'] : []), '-movflags', '+faststart', opt.film], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let i = 0; i < total; i++) { if (!ff.stdin.write(await shot(i, n))) await new Promise((r) => ff.stdin.once('drain', r)); if (i % 48 === 47) console.log(i + 1, 'of', total, ((Date.now() - began) / 1000).toFixed(0) + 's'); }
  } else {
    const beats = opt.sheet ? Array.from({ length: Math.ceil(take.beats / +opt.sheet) }, (_, i) => i * +opt.sheet) : String(opt.at).split(',').map(Number); let at = 0;
    for (const b of beats) { const i = Math.min(total - 1, Math.round((b * 60 * fps) / take.bpm)); await page.evaluate((a, z, fps) => window.take.skip(a, z, fps), at, i, fps); writeFileSync(`${out}${String(b).padStart(4, '0')}.png`, await shot(i, n)); at = i + 1; }
  }
} finally { if (ff) { ff.stdin.end(); await new Promise((r) => ff.on('close', r)); } await browser.close(); await server.close(); }
