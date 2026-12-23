// Real vsync: a muted Chrome window opened in the background for under a minute, never focused.
// Usage: node tools/fps-window.mjs [seconds per stage] [w] [h] [stages] [adapt: let the app lower its own resolution]
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import puppeteer from 'puppeteer-core';
import { build, preview } from 'vite';
const [seconds = '9', w = '2560', h = '1440'] = process.argv.slice(2), wait = (ms) => new Promise((r) => setTimeout(r, ms)), port = 9337;
const gpu = () => +(execFileSync('ioreg', ['-r', '-d', '1', '-c', 'IOAccelerator']).toString().match(/"Device Utilization %"=(\d+)/)?.[1] ?? -1);
await build({ logLevel: 'error' });
const server = await preview({ preview: { port: 5190, host: '127.0.0.1' } });
const idle = []; for (let i = 0; i < 5; i++) { idle.push(gpu()); await wait(400); }
console.log('GPU already in use by other apps, %:', idle.join(' '));
execFileSync('open', ['-g', '-n', '-a', 'Google Chrome', '--args', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(`${tmpdir()}/beamkeys-`)}`, '--mute-audio', '--no-first-run', '--no-default-browser-check', '--window-size=900,560', '--window-position=40,60', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-features=MacWebContentsOcclusion,CalculateNativeWinOcclusion', 'about:blank']);
let browser; for (let i = 0; i < 40 && !browser; i++) { await wait(250); browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${port}`, defaultViewport: null, protocolTimeout: 900_000 }).catch(() => undefined); }
try {
  const page = (await browser.pages())[0];
  await page.setViewport({ width: +w, height: +h });
  await page.goto('http://127.0.0.1:5190/?test'); await page.waitForSelector('.key'); await wait(800);
  const hz = await page.evaluate(() => new Promise((done) => { const t = []; const f = (x) => { t.push(x); if (t.length < 40) requestAnimationFrame(f); else { const d = t.slice(1).map((v, i) => v - t[i]).sort((a, b) => a - b); done(1000 / d[5]); } }; requestAnimationFrame(f); }));
  console.log('screen refresh about', hz.toFixed(0), 'Hz');
  for (const stage of (process.argv[5] ?? 'festival,arena,club,loops,lattice').split(',')) {
    await page.select('.top select', stage); await wait(700);
    if (process.argv[6] !== 'adapt') await page.evaluate(() => { const c = window.beamkeysTest.ctl; c.quality.update = () => false; c.quality.pixels = innerWidth * innerHeight; c.resize(); });
    const r = await page.evaluate((s) => new Promise((done) => {
      const { show } = window.beamkeysTest.ctl, KEYS = ['KeyQ', 'KeyY', 'KeyD', 'KeyX', 'KeyC', 'KeyV'], hold = () => { for (const k of KEYS) if (!show.voices.voices.some((v) => v.code === k)) show.down(k); }; hold();
      const d = [], slow = [], sizes = []; const note = setInterval(() => { const p = `${show.engine.width}x${show.engine.height}`; if (sizes.at(-1) !== p) sizes.push(p); }, 250); let last = 0, t0 = 0; const f = (t) => { t0 ||= t; if (t - t0 > 1500) { if (last) { d.push(t - last); if (t - last > 40) slow.push([Math.round(t - t0), Math.round(t - last), show.voices.voices.length]); } last = t; } else hold(); if (t - t0 < s * 1000 + 1500) requestAnimationFrame(f); else { const o = [...d].sort((a, b) => a - b), e = show.engine, n = show.voices.voices.length; show.allUp(); clearInterval(note); done({ sizes: sizes.length > 1 ? sizes : undefined, size: `${e.width}x${e.height}`, voices: n, slow, fps: +(1000 * d.length / d.reduce((a, b) => a + b, 0)).toFixed(1), median: +o[o.length >> 1].toFixed(1), p95: +o[Math.floor(o.length * 0.95)].toFixed(1), worst: +o.at(-1).toFixed(1), late: d.filter((x) => x > 25.5).length, frames: d.length, low1: +(1000 / (o.slice(-Math.max(1, Math.round(o.length * 0.01))).reduce((x, y) => x + y, 0) / Math.max(1, Math.round(o.length * 0.01)))).toFixed(1), worstSecond: (() => { let best = 1e9; for (let a = 0, b = 0, t = 0; b < d.length; b++) { t += d[b]; while (t > 1000) t -= d[a++]; if (a > 0) best = Math.min(best, b - a + 1); } return best; })(), over17ms: +(100 * d.filter((x) => x > 17.5).length / d.length).toFixed(1) }); } }; requestAnimationFrame(f); }), +seconds);
    console.log(stage, JSON.stringify(r));
  }
} finally { await browser?.close(); await new Promise((r) => server.httpServer.close(r)); }
process.exit(0);
