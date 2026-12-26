/**
 * The camera operator: goes anywhere in a stage and takes pictures at real size. For films there is `film.mjs`.
 *
 *   node tools/cam.mjs wicker                                 the check: five angles that show the faults of any stage
 *   node tools/cam.mjs champagne trees,water                  named views of a stage, from tools/views.json
 *   node tools/cam.mjs champagne "dj right 6 up 5 > crowd"    anywhere: where it stands > what it looks at
 *
 * `place [direction metres]... > place [direction metres]... [fov degrees]`. Places: dj, stage, crowd, or x,y,z. Directions are
 * those of someone standing there: the DJ faces the crowd, the crowd faces the stage. up, down, left, right, front, back.
 *
 * Options: --hours 6.4,12.5,18.4,0 (one picture each)  --keys QD  --amb 9  --size 1920x1080  --out .tmp/cam-  --t 2
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { launch } from './browser.mjs';

const args = process.argv.slice(2), opt = {};
for (let i = args.length - 1; i >= 0; i--) if (args[i].startsWith('--')) { opt[args[i].slice(2)] = args[i + 1]; args.splice(i, 2); }
const [stage, wanted = 'check'] = args, [w, h] = (opt.size ?? '1920x1080').split('x').map(Number), out = opt.out ?? `.tmp/cam-${stage}-`;
const file = new URL('./views.json', import.meta.url), saved = JSON.parse(readFileSync(file, 'utf8'))[stage] ?? {};
const names = wanted === 'all' ? Object.keys(saved) : wanted === 'check' ? ['hero', 'low', 'close', 'high', 'reverse'].map((n) => 'check-' + n) : wanted.includes('>') ? [wanted] : wanted.split(',');
const words = (s) => { if (s.startsWith('check-')) return s;  const v = saved[s.trim()] ?? s.trim(); if (!v.includes('>')) throw new Error(`No view called "${s.trim()}" in tools/views.json for ${stage}. There are: ${Object.keys(saved).join(', ') || 'none'}`); return v; };
const plan = names.map((n) => ({ name: saved[n] || n.startsWith('check-') ? n : opt.name ?? 'view', way: words(n) }));

const server = await createServer({ cacheDir: process.cwd() + '/.tmp/vite-cam', server: { port: Number(process.env.PORT ?? 5189), host: '127.0.0.1', hmr: false }, logLevel: 'error' });
await server.listen();
const browser = await launch(['--hide-scrollbars']);
mkdirSync(out.endsWith('/') ? out : dirname(out), { recursive: true });
try {
  const page = await browser.newPage(); await page.setViewport({ width: 800, height: 450 });
  page.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 1500)));
  const seen = new Set(); page.on('console', (m) => { const t = m.text(); if (['error', 'warn'].includes(m.type()) && !t.includes('404') && !seen.has(t)) { seen.add(t); console.log(m.type(), t.slice(0, 1800)); } });
  await page.goto(`http://127.0.0.1:${server.config.server.port}/lab.html?stage=${stage}&w=${w}&h=${h}`); await page.waitForFunction('window.lab', { timeout: 60000 });
  await page.addScriptTag({ path: fileURLToPath(new URL('./aim.js', import.meta.url)) });
  await page.evaluate((o) => {
    const { lab } = window, e = lab.show.engine;
    window.place = (s) => { const k = e.rig.camera; e.rig.manual = true; k.position.set(...s.pos); k.fov = s.fov; k.up.set(0, 1, 0); k.lookAt(...s.look); k.updateProjectionMatrix(); };
    if (o.amb !== undefined) lab.show.ambience = Number(o.amb);
    lab.keys([...(o.keys ?? '')].map((x) => 'Key' + x));
  }, opt);
  for (const { name, way } of plan) for (const hour of (opt.hours ?? 'own').split(',')) {
    const label = `${out}${name}${opt.hours ? `-${hour.replace('.', 'h')}` : ''}.png`, seenAt = await page.evaluate((way, hour, t) => { const s = window.aim(way), e = window.lab.show.engine; e.hour = hour === 'own' ? null : Number(hour); window.place(s); window.lab.skip(t); return { ...s, calls: e.renderer.info.render.calls, overflow: e.field.overflow }; }, way, hour, Number(opt.t ?? 2));
    writeFileSync(label, Buffer.from((await page.evaluate(() => { window.lab.run(1 / 60); return document.getElementById('c').toDataURL('image/png'); })).split(',')[1], 'base64')); console.log(label, JSON.stringify(seenAt));
  }
} finally { await browser.close(); await server.close(); }

