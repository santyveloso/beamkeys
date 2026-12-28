// Usage: node tools/shots.mjs out-prefix '[{"stage":"festival","cam":"crowd","keys":["KeyQ"],"t":3,"name":"tornado"}]' [w] [h]
import { createServer } from 'vite';
import { launch } from './browser.mjs';
const [prefix, json, w = '1920', h = '1080'] = process.argv.slice(2);
const server = await createServer({ cacheDir: process.cwd() + '/.tmp/vite', server: { port: Number(process.env.PORT ?? 5198), host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const browser = await launch(['--hide-scrollbars']);
try {
  const page = await browser.newPage();
  await page.setViewport({ width: +w, height: +h });
  const seen = new Set();
  page.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 1500)));
  page.on('console', (m) => { const t = m.text(); if (['error', 'warn'].includes(m.type()) && !seen.has(t)) { seen.add(t); console.log(m.type(), t.slice(0, 1800)); } });
  let stage = '';
  for (const s of JSON.parse(json)) {
    if (s.stage !== stage || s.fresh) { stage = s.stage; await page.goto(`http://127.0.0.1:${server.config.server.port}/lab.html?stage=${stage}&w=${w}&h=${h}${s.slice ? '&slice' : ''}`); await page.waitForFunction('window.lab', { timeout: 60000 }); }
    if (s.map) await page.evaluate((o) => window.lab.map(o), s.over ?? null);
    const info = await page.evaluate((s) => {
      const { lab } = window; lab.show.allUp(); lab.cam(s.cam ?? 'crowd'); if (s.amb !== undefined) lab.show.ambience = s.amb; if (s.clock !== undefined) lab.show.engine.sunClock = s.clock;
      if (s.pos) { lab.show.engine.rig.manual = true; const c = lab.show.engine.rig.camera; c.position.set(...s.pos); c.fov = s.fov ?? 40; c.lookAt(...s.look); c.updateProjectionMatrix(); } else lab.show.engine.rig.manual = false;
      if (s.smoke) lab.show.engine.smoke = s.smoke; lab.skip(1.2); if (s.flown) { lab.show.engine.flown = s.flown; if (!s.moving) lab.show.engine.flying.settle(s.flown); } if (s.hour !== undefined) lab.show.engine.hour = s.hour; lab.keys(s.keys ?? []); lab.skip(s.t ?? 2); lab.finish();
      const e = lab.show.engine; return { calls: e.renderer.info.render.calls, tris: e.renderer.info.render.triangles, crowd: e.crowd.count, lights: lab.show.mixer.lights.length, overflow: e.field.overflow };
    }, s);
    // The buffer is read in the same task as the draw, so it is never blank.
    const data = await page.evaluate(() => { window.lab.run(1 / 60); return document.getElementById('c').toDataURL('image/png'); });
    const { writeFileSync } = await import('node:fs');
    writeFileSync(`${prefix}${s.name}.png`, Buffer.from(data.split(',')[1], 'base64'));
    console.log(s.name, JSON.stringify(info));
    if (s.post) { const { execFileSync } = await import('node:child_process'); execFileSync('python3', ['tools/post.py', `${prefix}${s.name}.png`, s.post, s.text ?? '', s.now ?? 'A afinar']); }
  }
} finally { await browser.close(); await server.close(); }
