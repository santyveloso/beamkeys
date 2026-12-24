// The small things of the world, played through the real app with real keys. Silent. Usage: node tools/e2e-secrets.mjs [names]
// Time is stepped by hand, so a minute of show takes seconds and always gives the same picture. Pictures go to .tmp/segredos/.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { launch } from './browser.mjs';
const all = readdirSync('tools/secrets').filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4)).sort(), names = process.argv.slice(2).length ? process.argv.slice(2) : all;
mkdirSync('.tmp/segredos', { recursive: true });
const PORT = Number(process.env.PORT ?? 5189), server = await createServer({ cacheDir: process.cwd() + '/.tmp/vite-secrets', server: { port: PORT, host: '127.0.0.1', hmr: false, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await launch(['--hide-scrollbars']), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
try {
  for (const name of names) {
    const context = await browser.createBrowserContext(), page = await context.newPage(), errors = [];
    page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (['error', 'warn'].includes(m.type()) && !m.text().includes('404')) errors.push(m.text()); });
    await page.setViewport({ width: 1280, height: 720 });
    const start = async () => {
      await page.goto(`http://127.0.0.1:${PORT}/?test`); await page.waitForFunction('window.beamkeysTest?.ctl', { timeout: 60000 });
      await page.evaluate(() => {
        const { ctl } = window.beamkeysTest; let now = performance.now(); ctl.stopOpening();
        const step = (s, dt) => { cancelAnimationFrame(ctl.raf); for (let k = Math.round(s / dt); k > 0; k--) { ctl.frame((now += dt * 1000)); cancelAnimationFrame(ctl.raf); } };
        window.T = { ctl, show: ctl.show, s: ctl.show.secrets, step };
        step(0.1, 1 / 60);
      });
    };
    await start();
    const t = {
      page, wait, start,
      ev: (f, ...a) => page.evaluate(f, ...a),
      ok: (what, v, x = '') => { if (!v) failed++; console.log(v ? 'ok  ' : 'FAIL', `${name}: ${what}`, x); },
      run: (s, dt = 1 / 60) => page.evaluate((s, dt) => { window.T.step(s, dt); }, s, dt),
      /** Travels the way the app does. `walk` starts on foot. */
      go: async (id, walk = false) => {
        await page.evaluate((id, walk) => { const { ctl } = window.T; if (walk) ctl.explore(); if (ctl.show.doc.stage.id !== id) ctl.visit(id); }, id, walk);
        await wait(520); await page.evaluate(() => { window.T.step(0.05, 1 / 60); return window.T.s.ready; }); await wait(60); await page.evaluate(() => window.T.step(0.5, 1 / 60));
      },
      down: (...k) => (async () => { for (const x of k) await page.keyboard.down(x); })(),
      up: (...k) => (async () => { for (const x of k) await page.keyboard.up(x); })(),
      tap: async (k, s = 0.1) => { await page.keyboard.down(k); await page.evaluate((s) => window.T.step(s, 1 / 60), s); await page.keyboard.up(k); },
      stand: (x, z, yaw, pitch = 0) => page.evaluate((x, z, yaw, pitch) => Object.assign(window.T.ctl.walker, { x, z, yaw, pitch, vx: 0, vz: 0 }), x, z, yaw, pitch),
      /** The map, opened and closed as the player does. */
      map: async (on = true) => {
        if (on) { await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /^(map|mapa)$/i.test(b.textContent.trim())).click()); await page.waitForFunction(() => window.T.show.atlas && document.querySelector('.map.ready'), { timeout: 60000 }); await page.evaluate(() => window.T.step(0.3, 1 / 30)); }
        else { await page.evaluate(() => document.querySelector('.map .close').click()); await wait(60); await page.evaluate(() => window.T.step(0.2, 1 / 30)); }
      },
      found: (id) => page.evaluate((id) => window.T.s.memory.has(id), id),
      hour: (h) => page.evaluate((h) => { window.T.show.day.hour = h; }, h),
      /** A free camera for one picture, or the picture as the player sees it. */
      shot: async (n, cam) => {
        const data = await page.evaluate((cam) => {
          const { show } = window.T, r = show.engine.rig, keep = r.manual, c = r.camera, was = [c.position.clone(), c.quaternion.clone(), c.fov], walker = window.T.ctl.walker, on = walker.active;
          if (cam) { r.manual = true; walker.active = false; c.position.set(...cam.pos); c.fov = cam.fov ?? 50; c.up.set(0, 1, 0); c.lookAt(...cam.look); c.updateProjectionMatrix(); }
          window.T.step(1 / 60, 1 / 60); const url = document.querySelector('canvas').toDataURL('image/jpeg', 0.92);
          if (cam) { r.manual = keep; walker.active = on; c.position.copy(was[0]); c.quaternion.copy(was[1]); c.fov = was[2]; c.updateProjectionMatrix(); }
          return url;
        }, cam ?? null);
        writeFileSync(`.tmp/segredos/${name}-${n}.jpg`, Buffer.from(data.split(',')[1], 'base64'));
      },
    };
    try { await (await import(`./secrets/${name}.mjs`)).default(t); } catch (e) { failed++; console.log('FAIL', `${name}: stopped`, e.message.slice(0, 600)); }
    t.ok('no console errors', errors.length === 0, [...new Set(errors)].join(' | ').slice(0, 1200));
    await context.close();
  }
} finally { await browser.close(); await server.close(); }
console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
