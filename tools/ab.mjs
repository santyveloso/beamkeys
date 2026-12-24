// Fair before/after timing: both versions stay open in one browser and take turns every few frames, so
// whatever else the computer is doing hits both equally. Usage: node tools/ab.mjs <old dir> [stage] [w] [h] [hour] [cam]
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { UNCAPPED, launch } from './browser.mjs';
const [old, stage = 'festival', w = '2560', h = '1440', hour = '', cam = 'crowd'] = process.argv.slice(2);
const dirs = { before: resolve(old), after: process.cwd() }, servers = [], pages = {}, ms = { before: [], after: [] };
const browser = await launch(UNCAPPED);
try {
  for (const [i, [name, root]] of Object.entries(dirs).entries()) {
    const s = await createServer({ root, configFile: `${root}/vite.config.ts`, cacheDir: `${root}/.tmp/vite`, server: { port: 5180 + i, host: '127.0.0.1' }, logLevel: 'error' });
    await s.listen(); servers.push(s);
    const p = (pages[name] = await browser.newPage());
    p.on('pageerror', (e) => console.log(name, e.message.slice(0, 500)));
    await p.goto(`http://127.0.0.1:${5180 + i}/lab.html?stage=${stage}&w=${w}&h=${h}&cam=${cam}`);
    await p.waitForFunction('window.lab', { timeout: 60000 });
    await p.evaluate((hour) => { const { lab } = window; if (hour) lab.show.engine.hour = +hour; lab.keys(['KeyQ', 'KeyY', 'KeyD', 'KeyX', 'KeyC', 'KeyV']); lab.run(3); lab.finish(); }, hour);
  }
  mkdirSync('.tmp/ab', { recursive: true });
  for (const n of Object.keys(pages)) writeFileSync(`.tmp/ab/${stage}-${n}.png`, Buffer.from((await pages[n].evaluate(() => { window.lab.run(1 / 60); return document.getElementById('c').toDataURL('image/png'); })).split(',')[1], 'base64'));
  for (let k = 0; k < 40; k++) for (const n of k % 2 ? ['after', 'before'] : ['before', 'after']) ms[n].push(...(await pages[n].evaluate(() => { const o = []; for (let i = 0; i < 14; i++) { const t = performance.now(); window.lab.show.frame(1 / 60); window.lab.finish(); if (i > 3) o.push(performance.now() - t); } return o; })));
  const q = (a, p) => +[...a].sort((x, y) => x - y)[Math.floor(a.length * p)].toFixed(2);
  for (const n of Object.keys(ms)) console.log(stage, cam, hour, n.padEnd(6), `p10 ${q(ms[n], 0.1)}  median ${q(ms[n], 0.5)}  p95 ${q(ms[n], 0.95)}`);
} finally { await browser.close(); for (const s of servers) await s.close(); }
