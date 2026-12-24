// What a person gets: the built app, real key presses, real screen refreshes. Counts late frames.
// Usage: node tools/fps.mjs [seconds] [w] [h] [hz]   hz 0 = as fast as it can; 60 = like a 60 Hz screen
import { build, preview } from 'vite';
import { UNCAPPED, launch } from './browser.mjs';
const [seconds = '12', w = '2560', h = '1440', hz = '60'] = process.argv.slice(2);
await build({ logLevel: 'error' });
const server = await preview({ preview: { port: 5190, host: '127.0.0.1' } }), browser = await launch(UNCAPPED), wait = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  const page = await browser.newPage();
  await page.setViewport({ width: +w, height: +h });
  // Headless Chrome has no screen, so it draws as often as it can. This hands out frames on a fixed 1/hz grid.
  if (+hz) await page.evaluateOnNewDocument((step) => {
    const raf = window.requestAnimationFrame.bind(window); let queue = [], last = -1;
    const tick = (t) => { const n = Math.floor(t / step); if (n !== last) { last = n; const q = queue; queue = []; for (const f of q) f(t); } raf(tick); };
    raf(tick); window.requestAnimationFrame = (f) => queue.push(f);
  }, 1000 / +hz);
  await page.goto('http://127.0.0.1:5190/?test'); await page.waitForSelector('.key'); await wait(1500);
  for (const stage of ['festival', 'arena', 'club']) {
    await page.select('.top select', stage); await wait(1500);
    // Same resolution from start to end: the automatic quality control must not hide a slow frame.
    await page.evaluate(() => { const c = window.beamkeysTest.ctl; c.quality.update = () => false; c.quality.pixels = innerWidth * innerHeight; c.resize(); });
    for (const k of ['KeyQ', 'KeyY', 'KeyD', 'KeyX', 'KeyC', 'KeyV']) await page.keyboard.down(k);
    await wait(2500);
    const r = await page.evaluate((s) => new Promise((done) => { const d = []; let last = 0; const t0 = performance.now(), f = (t) => { if (last) d.push(t - last); last = t; if (t - t0 < s * 1000) requestAnimationFrame(f); else { d.sort((a, b) => a - b); const e = window.beamkeysTest.ctl.show.engine; done({ size: `${e.width}x${e.height}`, keys: new Set(window.beamkeysTest.ctl.show.voices.voices.map((v) => v.code)).size, fps: +(d.length / (d.reduce((a, b) => a + b, 0) / 1000)).toFixed(1), median: +d[d.length >> 1].toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1), late: `${d.filter((x) => x > 25).length}/${d.length}` }); } }; requestAnimationFrame(f); }), +seconds);
    console.log(stage, JSON.stringify(r));
    for (const k of ['KeyQ', 'KeyY', 'KeyD', 'KeyX', 'KeyC', 'KeyV']) await page.keyboard.up(k);
    await wait(800);
  }
} finally { await browser.close(); await new Promise((r) => server.httpServer.close(r)); }
process.exit(0);
