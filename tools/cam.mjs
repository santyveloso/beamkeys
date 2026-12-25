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
    // Eye of the crowd, low and aslant, close to the rig, high from a corner, and from behind the desk.
    const room = v.room, R = v.rig, eye = c.crowd.pos, top = room ? room.height - 1.2 : Math.max(12, R.top * 1.4), side = room ? room.half - 1.2 : Math.max(14, Math.abs(eye[2] - R.cz) * 0.8);
    const CHECK = { hero: { pos: [...eye], look: [...c.crowd.look], fov: c.crowd.fov ?? 50 }, low: { pos: [-Math.min(side, 9), 0.6, eye[2] * 0.7], look: [R.cx + 2, 1.2, R.cz], fov: 55 }, close: { pos: [R.cx + 1.5, R.cy, R.cz + 3.5], look: [R.cx, R.cy, R.cz], fov: 40 }, high: { pos: [side, top, room ? room.front - 1.5 : eye[2] + 6], look: [0, 1, R.cz * 0.5], fov: 60 }, reverse: { pos: [0, c.stage.pos[1] + 2.2, R.cz - 1.5], look: [0, 1.4, eye[2] + 8], fov: 65 } };
    window.aim = (words) => { if (words.startsWith('check-')) return CHECK[words.slice(6)]; const [f, t] = words.split('>'), from = spot(f), to = spot(t); if (land) from.a[1] = Math.max(from.a[1], land(from.a[0], from.a[2]).h + 0.4); return { pos: from.a, look: to.a, fov: to.fov ?? from.fov ?? 45 }; };
    window.place = (s) => { const k = e.rig.camera; e.rig.manual = true; k.position.set(...s.pos); k.fov = s.fov; k.up.set(0, 1, 0); k.lookAt(...s.look); k.updateProjectionMatrix(); };
    if (o.amb !== undefined) lab.show.ambience = Number(o.amb);
    lab.keys([...(o.keys ?? '')].map((x) => 'Key' + x));
  }, opt);
  for (const { name, way } of plan) for (const hour of (opt.hours ?? 'own').split(',')) {
    const label = `${out}${name}${opt.hours ? `-${hour.replace('.', 'h')}` : ''}.png`, seenAt = await page.evaluate((way, hour, t) => { const s = window.aim(way), e = window.lab.show.engine; e.hour = hour === 'own' ? null : Number(hour); window.place(s); window.lab.skip(t); return { ...s, calls: e.renderer.info.render.calls, overflow: e.field.overflow }; }, way, hour, Number(opt.t ?? 2));
    writeFileSync(label, Buffer.from((await page.evaluate(() => { window.lab.run(1 / 60); return document.getElementById('c').toDataURL('image/png'); })).split(',')[1], 'base64')); console.log(label, JSON.stringify(seenAt));
  }
} finally { await browser.close(); await server.close(); }

