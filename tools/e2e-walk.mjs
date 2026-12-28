// Third user-flow test: walk through every door with the real keys, sit down, play, stand up. Silent.
import { build, preview } from 'vite';
import { launch } from './browser.mjs';
import { arrived, skip } from './skip.mjs';
await build({ logLevel: 'error', build: { outDir: '.tmp/dist-walk' } });
const port = Number(process.env.PORT ?? 5195), server = await preview({ build: { outDir: '.tmp/dist-walk' }, preview: { port, host: '127.0.0.1' } }), browser = await launch(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0; const ok = (n, v, x = '') => { if (!v) failed++; console.log(v ? 'ok  ' : 'FAIL', n, x); };
try {
  const page = await browser.newPage(), errors = [];
  // Walking needs no pretty picture: this keeps the computer free for whoever is using it.
  await page.evaluateOnNewDocument(() => localStorage.setItem('beamkeys.settings.v1', JSON.stringify({ volume: 0.5, resolution: '720', graphics: 'low', crowd: 0.25, look: 1 })));
  await page.evaluateOnNewDocument(() => { window.audioMade = 0; const A = window.AudioContext; window.AudioContext = class extends A { constructor(...a) { super(...a); window.audioMade++; } }; });
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (['error', 'warn'].includes(m.type())) errors.push(m.text()); });
  await page.setViewport({ width: 960, height: 600 }); await page.goto(`http://127.0.0.1:${port}/?test`); await page.waitForSelector('.key'); await wait(1000);
  const get = (f, ...a) => page.evaluate(f, ...a), shot = (n) => page.screenshot({ path: `.tmp/s/k-${n}.png` });
  const at = () => get(() => { const { ctl, store } = window.beamkeysTest, w = ctl.walker, s = store(); return { x: w.x, y: w.y, z: w.z, yaw: w.yaw, stage: s.doc.stage.id, mode: s.mode, near: s.nearDesk, fade: s.fade, undo: s.past.length }; });
  const press = (text) => get((text) => [...document.querySelectorAll('.top button')].find((b) => b.textContent.trim() === text).click(), text);
  // Heads for a point, holding W, until the venue changes. A tenth of a second of the game at a time, without waiting for it; the fade at a door runs in real time.
  const walk = async (x, z, until, ms = 26000) => {
    await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyW'); let p, t = 0;
    do { await get((x, z) => { const w = window.beamkeysTest.ctl.walker; w.yaw = Math.atan2(-(x - w.x), -(z - w.z)); }, x, z); if (p?.fade) await wait(20); else { await skip(page, 100); t += 100; } p = await at(); } while (t < ms && !until(p));
    await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft'); return p;
  };
  const through = async (to, x, z) => { const p = await walk(x, z, (p) => p.stage === to); ok(`door to ${to}`, p.stage === to, `${p.x.toFixed(1)}, ${p.z.toFixed(1)}`); await arrived(page, to).catch(() => {}); return p.stage === to; };

  await press('Explore'); await wait(400); let p = await at(); ok('explore starts at the entrance', p.mode === 'walk' && p.z > 55); await shot('entrance');
  await page.keyboard.down('KeyW'); await wait(700); await page.keyboard.up('KeyW'); await wait(200); const q = await at(); ok('W walks forward', q.z < p.z - 1, `${(p.z - q.z).toFixed(1)} m`);
  await page.mouse.move(480, 300); await page.mouse.down(); await page.mouse.move(620, 300, { steps: 6 }); await page.mouse.up(); await wait(100); ok('the mouse turns the head', Math.abs((await at()).yaw - q.yaw) > 0.1);
  await page.evaluate(() => document.exitPointerLock());
  // Losing the mouse opens the menu, like Escape does.
  await wait(300); if (await get(() => window.beamkeysTest.store().menu)) { await page.keyboard.press('Escape'); await wait(200); }
  const doors = await get(() => window.beamkeysTest.doors), out = async (id) => { const d = doors[id].find((d) => d.to === 'street'); return through('street', d.x, d.z); };
  await out('festival'); await shot('street');
  for (const d of doors.street) {
    // Down the middle of the road first, so nobody walks into a terrace.
    if (d.to !== 'festival') await walk(0, d.z, (p) => Math.abs(p.x) < 0.6 && Math.abs(p.z - d.z) < 0.6);
    if (!(await through(d.to, d.x, d.z))) continue;
    await shot(d.to);
    if (d.to === 'cafe') {
      const c = doors.cafe.find((d) => d.to === 'cellar'); await walk(0.2, 1, (p) => Math.hypot(p.x - 0.2, p.z - 1) < 0.4, 6000); await through('cellar', c.x, c.z); await shot('cellar');
      await walk(0, -5, (p) => p.near, 9000); p = await at(); ok('the desk can be reached', p.near); await shot('desk');
      await page.keyboard.press('KeyE'); await wait(400); p = await at(); ok('E sits down', p.mode === 'play'); await page.keyboard.down('KeyF'); await wait(500); ok('and the keys play', await get(() => window.beamkeysTest.ctl.show.voices.voices.length > 0)); await shot('sat'); await page.keyboard.up('KeyF');
      await press('Explore'); await wait(300); ok('standing up again', (await at()).mode === 'walk');
      const w = doors.cellar.find((d) => d.to === 'well'); await walk(0, w.z, (p) => Math.hypot(p.x, p.z - w.z) < 0.6, 6000); await through('well', w.x, w.z); await shot('well'); const v = doors.well[0]; await through('cellar', v.x, v.z); await walk(0, w.z, (p) => Math.hypot(p.x, p.z - w.z) < 0.6, 6000);
      const b = doors.cellar[0]; await through('cafe', b.x, b.z); await walk(0.2, 1, (p) => Math.hypot(p.x - 0.2, p.z - 1) < 0.4, 6000);
    }
    if (d.to === 'warehouse') { const c = doors.warehouse.find((d) => d.to === 'shards'); await walk(-8, c.z, (p) => Math.hypot(p.x + 8, p.z - c.z) < 0.6, 6000); await through('shards', c.x, c.z); await shot('shards'); const b = doors.shards[0]; await through('warehouse', b.x, b.z); await walk(0, 17, (p) => Math.hypot(p.x, p.z - 17) < 0.6, 6000); }
    await out(d.to);
  }
  ok('walking leaves no undo steps', (await at()).undo === 0);
  ok('no audio was created', (await get(() => window.audioMade)) === 0); ok('no console errors', errors.length === 0, [...new Set(errors)].join(' | ').slice(0, 500));
} finally { await browser.close(); await new Promise((r) => server.httpServer.close(r)); }
console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
