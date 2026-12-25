// The small things of the world, played through the real app with real keys. Silent. Usage: node tools/e2e-secrets.mjs [names]
// Time is stepped by hand, so a minute of show takes seconds and always gives the same picture. Pictures go to .tmp/segredos/.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { launch } from './browser.mjs';
// SOUND=1 also writes what each one sounds like to .tmp/segredos/sound/: rendered in step with the picture, never played. tools/secrets-sound.mjs measures it.
const SOUND = !!process.env.SOUND, RATE = 44100, LONG = 200;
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
        const step = (s, dt) => { cancelAnimationFrame(ctl.raf); const e = ctl.show.engine; for (let n = Math.round(s / dt), k = n; k > 0; k--) { e.unseen = k > 4 && (n - k) % 8 !== 0; ctl.frame((now += dt * 1000)); cancelAnimationFrame(ctl.raf); } e.unseen = false; };
        window.T = { ctl, show: ctl.show, s: ctl.show.secrets, step, play: async (s, dt) => step(s, dt) };
        step(0.1, 1 / 60);
      });
      if (SOUND) await page.evaluate((RATE, LONG) => {
        // The same way out as in the game: volume, then the limiter. Two channels before it and two after.
        const c = new OfflineAudioContext(4, RATE * LONG, RATE), out = c.createGain(), limit = c.createDynamicsCompressor(), a = c.createChannelSplitter(2), b = c.createChannelSplitter(2), m = c.createChannelMerger(4); out.gain.value = 0.5; out.channelCount = 2; out.channelCountMode = 'explicit'; limit.threshold.value = -14; limit.ratio.value = 12; limit.attack.value = 0.002;
        out.connect(a); out.connect(limit).connect(b); a.connect(m, 0, 0); a.connect(m, 1, 1); b.connect(m, 0, 2); b.connect(m, 1, 3); m.connect(c.destination);
        let at = 0, over = false; Object.defineProperty(T.ctl.sound, 'open', { get: () => (over ? null : { ctx: c, out }) });
        const go = () => new Promise((ok) => { at += 1 / 60; c.suspend(at).then(ok); if (T.tape) c.resume(); else T.tape = c.startRendering(); }), real = T.step;
        T.play = async (s, dt) => { for (let k = Math.round(s / dt); k > 0; k--) { real(dt, dt); for (let n = Math.round(dt * 60); n > 0 && !over; n--) { if (at > LONG - 1) over = true; else await go(); } } };
        T.cut = async () => { over = true; if (!T.tape) return 0; c.resume(); T.tape = await T.tape; return Math.floor(at * RATE); };
        T.slice = (from, to) => { const n = to - from, d = new Float32Array(n * 4); for (let k = 0; k < 4; k++) { const x = T.tape.getChannelData(k); for (let i = 0; i < n; i++) d[i * 4 + k] = x[from + i]; } const u = new Uint8Array(d.buffer); let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(t); };
      }, RATE, LONG);
    };
    let part = 0;
    const keep = async () => { if (!SOUND) return; const n = await page.evaluate(() => window.T?.cut()), bits = []; for (let i = 0; i < n; i += RATE * 5) bits.push(Buffer.from(await page.evaluate((a, b) => T.slice(a, b), i, Math.min(n, i + RATE * 5)), 'base64')); if (n) { mkdirSync('.tmp/segredos/sound', { recursive: true }); writeFileSync(`.tmp/segredos/sound/${name}${part++ || ''}.f32`, Buffer.concat(bits)); } };
    await start();
    const t = {
      page, wait, keep, start: async () => { await keep(); await start(); },
      ev: (f, ...a) => page.evaluate(f, ...a),
      ok: (what, v, x = '') => { if (!v) failed++; console.log(v ? 'ok  ' : 'FAIL', `${name}: ${what}`, x); },
      run: (s, dt = 1 / 60) => page.evaluate((s, dt) => window.T.play(s, dt), s, dt),
      /** Travels the way the app does. `walk` starts on foot. */
      go: async (id, walk = false) => {
        await page.evaluate((id, walk) => { const { ctl } = window.T; if (walk) ctl.explore(); if (ctl.show.doc.stage.id !== id) ctl.visit(id); }, id, walk);
        await wait(520); await page.evaluate(() => { window.T.step(0.05, 1 / 60); return window.T.s.ready; }); await wait(60); await page.evaluate(() => window.T.step(0.5, 1 / 60));
      },
      down: (...k) => (async () => { for (const x of k) await page.keyboard.down(x); })(),
      up: (...k) => (async () => { for (const x of k) await page.keyboard.up(x); })(),
      tap: async (k, s = 0.1) => { await page.keyboard.down(k); await page.evaluate((s) => window.T.play(s, 1 / 60), s); await page.keyboard.up(k); },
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
    await keep();
    t.ok('no console errors', errors.length === 0, [...new Set(errors)].join(' | ').slice(0, 1200));
    await context.close();
  }
} finally { await browser.close(); await server.close(); }
console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
