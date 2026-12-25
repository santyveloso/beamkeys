// The white town, played with the real keys: jets, roofs, awnings, lanterns, the bell, lights on foot, and the doors. Silent.
import { build, preview } from 'vite';
import { mkdirSync } from 'node:fs';
import { arrive, launch } from './browser.mjs';
import { arrived, skip } from './skip.mjs';
mkdirSync('.tmp/s', { recursive: true });
await build({ logLevel: 'error', build: { outDir: '.tmp/dist-town' } });
const port = Number(process.env.PORT ?? 5199), server = await preview({ build: { outDir: '.tmp/dist-town' }, preview: { port, strictPort: true, host: '127.0.0.1' } }), browser = await launch([], { light: true });
let failed = 0; const ok = (n, v, x = '') => { if (!v) failed++; console.log(v ? 'ok  ' : 'FAIL', n, x); };
try {
  const page = await browser.newPage(), errors = [], get = (f, ...a) => page.evaluate(f, ...a);
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (['error', 'warn'].includes(m.type())) errors.push(m.text()); });
  await page.evaluateOnNewDocument(() => { window.audioMade = 0; const A = window.AudioContext; window.AudioContext = class extends A { constructor(...a) { super(...a); window.audioMade++; } }; });
  await page.setViewport({ width: 960, height: 600 }); await page.goto(`http://127.0.0.1:${port}/?test`); await page.waitForSelector('.key');
  await arrive(page, 'town', true);
  const at = () => get(() => { const { ctl, store } = window.beamkeysTest, w = ctl.walker, t = w.toys; return { x: w.x, y: w.body.y, z: w.z, down: w.body.down, vy: w.body.vy, stage: store().doc.stage.id, lit: t?.lit.map((v) => v >= 0), rung: t?.rung, voices: ctl.show.voices.voices.filter((v) => !v.releasing).map((v) => v.source + v.code) }; });
  const face = (x, z) => get((x, z) => { const w = window.beamkeysTest.ctl.walker; w.yaw = Math.atan2(-(x - w.x), -(z - w.z)); }, x, z);
  /** Puts you somewhere, to test one thing at a time. */
  const put = (x, z, y = 0) => get((x, z, y) => { const w = window.beamkeysTest.ctl.walker; Object.assign(w.body, { x, z, y, vx: 0, vy: 0, vz: 0, down: y === 0, air: 0, ease: 0, thrown: false }); w.x = x; w.z = z; }, x, z, y);
  /** Holds W towards a point until something is true. Seconds it took, in game time, or -1. */
  const go = async (x, z, until, ms = 9000) => { await page.keyboard.down('KeyW'); let t = 0, p; do { await face(x, z); await skip(page, 50); t += 50; p = await at(); } while (!until(p) && t < ms); await page.keyboard.up('KeyW'); return until(p) ? t / 1000 : -1; };

  let p = await at(); ok('you come out of the arch of the festival', p.stage === 'town' && p.z < -12, `${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
  await put(0, 16.6); // where you stand when you come from the old street
  const first = await go(0, 0, (q) => q.vy > 6, 9000); ok('walking straight on, the first jet throws you', first > 0, `after ${first} s`);
  let top = 0, lantern = -1; for (let t = 0; t < 4; t += 0.05) { await skip(page, 50); p = await at(); top = Math.max(top, p.y); if (lantern < 0 && p.lit.some(Boolean)) lantern = first + t; if (p.down) break; }
  ok('it throws you over the roofs', top > 7, `${top.toFixed(1)} m`); console.log('     first lantern', lantern < 0 ? 'not yet' : `after ${lantern.toFixed(1)} s`);

  await put(0, 3); let s = await go(0, 0, (q) => q.vy > 6); ok('the middle jet', s > 0);
  for (const [name, x, z, h] of [['café', -18, -1, 4.2], ['club', 18.4, 1, 5.2], ['south house', 9, 18, 4.4]]) { await put(0, 2.2); await face(0, 0); await go(0, 0, (q) => q.vy > 6); s = await go(x, z, (q) => q.down && q.y > h - 0.1, 5000); p = await at(); ok(`from the water to the roof: ${name}`, s > 0, `${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}`); }
  await put(-10.6, 1.6); await face(-20, 1.6); await page.keyboard.down('KeyW'); await skip(page, 250); await page.keyboard.press('Space'); await skip(page, 100); let high = 0; for (let t = 0; t < 2; t += 0.05) { await skip(page, 50); high = Math.max(high, (await at()).y); } await page.keyboard.up('KeyW'); ok('one jump onto the awning and it throws you on', high > 5, `${high.toFixed(1)} m`);
  await put(14.6, 14.2); s = await go(14.6, 8.2, (q) => q.y > 3.7, 6000); ok('or take the stairs', s > 0, `${(await at()).y.toFixed(1)} m`);
  // From the water to the bell in one go, walking and jumping only: café roof, tall house, north roof, belfry.
  const hop = async (x, z, until, ms = 5000) => { await face(x, z); await page.keyboard.down('KeyW'); await skip(page, 60); await page.keyboard.press('Space'); return go(x, z, until, ms); };
  await put(0, 2.2); await go(0, 0, (q) => q.vy > 6); await go(-17.4, -0.6, (q) => q.down && q.y > 4, 5000); await go(-17.4, -0.9, (q) => q.z < -0.7 && q.down, 3000);
  for (const [name, x, z, tx, tz, y] of [['the tall house', -17.4, -3.7, -18, -8.8, 6.6], ['the north roof', -18, -12.2, -11, -18, 8.4], ['the bell', -5.6, -18.6, 0, -18.4, 14]]) {
    // Up to the edge of the washing, a jump onto it, and on.
    p = await at(); const d = Math.hypot(x - p.x, z - p.z), k = Math.max(0, d - 2.9) / d; if (k > 0) await go(p.x + (x - p.x) * k, p.z + (z - p.z) * k, (q) => Math.hypot(q.x - x, q.z - z) < 3, 5000);
    const thrown = await hop(x, z, (q) => q.vy > 8, 3000); s = await go(tx, tz, (q) => q.down && q.y > y - 0.05, 5000); p = await at(); ok(`washing throws you up to ${name}`, thrown > 0 && s > 0, `${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}`);
  }
  s = await go(0, -18.2, (q) => q.rung >= 0, 3000); await skip(page, 600); p = await at(); ok('touching the bell starts the show', p.rung >= 0 && p.voices.some((v) => v.startsWith('town')), p.voices.join());
  await skip(page, 20000); p = await at(); ok('and it ends by itself', p.rung < 0 && !p.voices.some((v) => v.startsWith('town')));
  const all = await get(() => { const t = window.beamkeysTest.ctl.walker.toys; return t.ground.lanterns.map((l) => [l.x, l.z, l.y]); }); for (const [x, z, y] of all) { await put(x, z, y - 1.6); await skip(page, 60); } p = await at(); ok('all the lanterns can be lit', p.lit.every(Boolean), `${p.lit.filter(Boolean).length} of ${p.lit.length}`);
  await put(0, -18.2, 14); await skip(page, 400); await skip(page, 20000); p = await at(); ok('with all of them the show puts them out again', p.lit.every((v) => !v));
  await put(-12, 9); await skip(page, 100); await page.keyboard.down('KeyT'); await skip(page, 100); ok('a letter plays the lights on foot', (await at()).voices.includes('liveKeyT')); await page.keyboard.up('KeyT'); await skip(page, 100); ok('and lets go', !(await at()).voices.includes('liveKeyT'));
  const doors = await get(() => window.beamkeysTest.doors); await put(-14.6, 2.5, 4.3); await skip(page, 30); p = await at(); ok('a door does not catch you on the roof above it', p.stage === 'town');
  for (const d of doors.town.filter((d) => d.to !== 'street')) { const n = (d.n * Math.PI) / 180; await put(d.x + Math.sin(n) * 3, d.z + Math.cos(n) * 3); await go(d.x, d.z, (q) => q.stage === d.to, 4000); await arrived(page, d.to).catch(() => {}); const there = (await at()).stage === d.to;
    const b = doors[d.to].find((q) => q.to === 'street'); await get((x, z) => { const w = window.beamkeysTest.ctl.walker; w.x = x; w.z = z; }, b.x, b.z); await skip(page, 50); await arrived(page, 'town').catch(() => {}); ok(`door to ${d.to}, and back to this town`, there && (await at()).stage === 'town'); }
  await put(0, 16); await go(0, 18.6, (q) => q.stage === 'street', 4000); await arrived(page, 'street').catch(() => {}); ok('the old street is still there', (await at()).stage === 'street');
  ok('no audio was created', (await get(() => window.audioMade)) === 0); ok('no console errors', !errors.length, [...new Set(errors)].join(' | ').slice(0, 500));
} finally { await browser.close(); await new Promise((r) => server.httpServer.close(r)); }
console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
