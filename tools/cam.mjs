/**
 * The camera operator. Goes anywhere in a stage, takes pictures at real size, or flies between two places and films it.
 *
 *   node tools/cam.mjs champagne trees,water                      named views, from tools/views.json
 *   node tools/cam.mjs champagne "dj right 6 up 5 > crowd"        said in words
 *   node tools/cam.mjs champagne "trees -> water" --film 4        a four second flight, without sound, to mp4
 *
 * In words: `place [direction metres]... > place [direction metres]... [fov degrees]`. The first half is where the camera stands,
 * the second what it looks at. Places: dj, stage, crowd, or x,y,z. Directions are those of someone standing at that place:
 * the DJ faces the crowd and the crowd faces the stage. up, down, left, right, front, back.
 *
 * Options: --hours 6.4,12.5,18.4,0 (one picture each)  --keys QD  --amb 9  --size 1920x1080  --out .tmp/cam-  --t 2
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createServer } from 'vite';
import { launch } from './browser.mjs';

const args = process.argv.slice(2), opt = {};
for (let i = args.length - 1; i >= 0; i--) if (args[i].startsWith('--')) { opt[args[i].slice(2)] = args[i + 1]; args.splice(i, 2); }
const [stage, wanted = 'all'] = args, [w, h] = (opt.size ?? '1920x1080').split('x').map(Number), out = opt.out ?? `.tmp/cam-${stage}-`;
const file = new URL('./views.json', import.meta.url), saved = JSON.parse(readFileSync(file, 'utf8'))[stage] ?? {};
const names = wanted === 'all' ? Object.keys(saved) : opt.film || wanted.includes('>') ? [wanted] : wanted.split(',');
const words = (s) => { const v = saved[s.trim()] ?? s.trim(); if (!v.includes('>')) throw new Error(`No view called "${s.trim()}" in tools/views.json for ${stage}. There are: ${Object.keys(saved).join(', ') || 'none'}`); return v; };
const plan = names.map((n) => ({ name: saved[n] ? n : opt.name ?? 'view', way: opt.film ? n.split('->').map(words) : [words(n)] }));

const server = await createServer({ cacheDir: process.cwd() + '/.tmp/vite-cam', server: { port: Number(process.env.PORT ?? 5189), host: '127.0.0.1', hmr: false }, logLevel: 'error' });
await server.listen();
const browser = await launch(['--hide-scrollbars']);
mkdirSync(out.endsWith('/') ? out : dirname(out), { recursive: true });
try {
  const page = await browser.newPage(); await page.setViewport({ width: 800, height: 450 });
  page.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 1500)));
  const seen = new Set(); page.on('console', (m) => { const t = m.text(); if (['error', 'warn'].includes(m.type()) && !t.includes('404') && !seen.has(t)) { seen.add(t); console.log(m.type(), t.slice(0, 1800)); } });
  await page.goto(`http://127.0.0.1:${server.config.server.port}/lab.html?stage=${stage}&w=${w}&h=${h}`); await page.waitForFunction('window.lab', { timeout: 60000 });
  await page.evaluate((o) => {
    const { lab } = window, e = lab.show.engine, v = e.venue, c = v.cameras;
    // Facing: 1 looks at the crowd (+z), -1 looks at the stage.
    const PLACES = { dj: { at: [0, c.stage.pos[1] - 1.1, c.stage.pos[2] + 1], f: 1 }, stage: { at: [v.rig.cx, v.rig.cy, v.rig.cz], f: 1 }, crowd: { at: [0, 1.7, c.crowd.pos[2]], f: -1 } };
    const spot = (s) => {
      const q = s.trim().split(/\s+/), p = PLACES[q[0]] ?? { at: q[0].split(',').map(Number), f: 1 }, a = [...p.at]; let fov = null;
      if (a.length !== 3 || a.some(Number.isNaN)) throw new Error(`Where is "${q[0]}"? Use dj, stage, crowd or x,y,z.`);
      for (let i = 1; i < q.length; i += 2) { const n = Number(q[i + 1]), d = { up: [0, n, 0], down: [0, -n, 0], left: [n * p.f, 0, 0], right: [-n * p.f, 0, 0], front: [0, 0, n * p.f], back: [0, 0, -n * p.f] }[q[i]]; if (q[i] === 'fov') fov = n; else if (d && !Number.isNaN(n)) d.forEach((x, k) => (a[k] += x)); else throw new Error(`I do not know "${q[i]} ${q[i + 1]}".`); }
      return { a, fov };
    };
    const land = e.world?.scene?.plan?.ground ?? v.scene?.(e.shared ?? {})?.plan?.ground;
    window.aim = (words) => { const [f, t] = words.split('>'), from = spot(f), to = spot(t); if (land) from.a[1] = Math.max(from.a[1], land(from.a[0], from.a[2]).h + 0.4); return { pos: from.a, look: to.a, fov: to.fov ?? from.fov ?? 45 }; };
    window.place = (s) => { const k = e.rig.camera; e.rig.manual = true; k.position.set(...s.pos); k.fov = s.fov; k.up.set(0, 1, 0); k.lookAt(...s.look); k.updateProjectionMatrix(); };
    if (o.amb !== undefined) lab.show.ambience = Number(o.amb);
    lab.keys([...(o.keys ?? '')].map((x) => 'Key' + x));
  }, opt);
  const picture = () => page.evaluate((jpg) => { window.lab.run(1 / 60); return document.getElementById('c').toDataURL(jpg ? 'image/jpeg' : 'image/png', 0.95); }, !!opt.film).then((d) => Buffer.from(d.split(',')[1], 'base64'));
  for (const { name, way } of plan) for (const hour of (opt.hours ?? 'own').split(',')) {
    const label = `${out}${name}${opt.hours ? `-${hour.replace('.', 'h')}` : ''}`, shots = await page.evaluate((way, hour, t) => { const s = way.map(window.aim); window.lab.show.engine.hour = hour === 'own' ? null : Number(hour); window.place(s[0]); window.lab.skip(t); return s; }, way, hour, Number(opt.t ?? 2));
    if (!opt.film) { writeFileSync(`${label}.png`, await picture()); console.log(`${label}.png`, JSON.stringify(shots[0])); continue; }
    const n = Math.round(Number(opt.film) * 30), frames = [], mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
    for (let i = 0; i < n; i++) {
      const u = (i / (n - 1)) * (shots.length - 1), j = Math.min(shots.length - 2, Math.floor(u)), q = u - j, k = q * q * (3 - 2 * q), A = shots[j], B = shots[j + 1];
      await page.evaluate((s) => { window.place(s); window.lab.run(1 / 60); }, { pos: mix(A.pos, B.pos, k), look: mix(A.look, B.look, k), fov: A.fov + (B.fov - A.fov) * k }); frames.push(await picture());
    }
    const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', '30', '-i', '-', '-c:v', 'libx264', '-crf', '17', '-pix_fmt', 'yuv420p', `${label}.mp4`], { input: Buffer.concat(frames) }); console.log(r.status ? String(r.stderr) : `${label}.mp4`);
  }
} finally { await browser.close(); await server.close(); }

