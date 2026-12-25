// This copy against another one: the same frames of the same places, a few of one and a few of the other, in turns. Usage: node tools/perf-against.mjs <other checkout> [places] [--walk]
import { createServer } from 'vite';
import { UNCAPPED, launch } from './browser.mjs';
const [other, ...rest] = process.argv.slice(2), walk = rest.includes('--walk'), ids = rest.filter((x) => !x.startsWith('--')), roots = [process.cwd(), other], servers = [], pages = [];
for (const [i, root] of roots.entries()) { const s = await createServer({ root, configFile: `${root}/vite.config.ts`, cacheDir: `${process.cwd()}/.tmp/vite-against-${i}`, server: { port: 5181 + i, host: '127.0.0.1', hmr: false, strictPort: true }, logLevel: 'error' }); await s.listen(); servers.push(s); }
const browser = await launch(UNCAPPED), wait = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  for (const i of [0, 1]) {
    const p = await (await browser.createBrowserContext()).newPage(); await p.setViewport({ width: 1280, height: 720 }); await p.goto(`http://127.0.0.1:${5181 + i}/?test`); await p.waitForFunction('window.beamkeysTest?.ctl', { timeout: 60000 });
    await p.evaluate(() => { const { ctl } = window.beamkeysTest; ctl.stopOpening(); cancelAnimationFrame(ctl.raf); });
    pages.push(p);
  }
  const all = ids.length ? ids : await pages[0].evaluate(async () => (await import('/src/stages/index.ts')).STAGE_IDS);
  for (const id of all) {
    for (const p of pages) { await p.evaluate((id, walk) => { const { ctl } = window.beamkeysTest; if (walk) ctl.explore(); if (ctl.show.doc.stage.id !== id) ctl.visit(id); }, id, walk); await wait(700); }
    const go = (p, n, warm) => p.evaluate((n, warm) => {
      const { ctl } = window.beamkeysTest, { show } = ctl, gl = show.engine.renderer.getContext(), px = new Uint8Array(4), out = []; cancelAnimationFrame(ctl.raf);
      for (let i = -warm; i < n; i++) { const t = performance.now(); show.frame(1 / 60); const c = performance.now() - t; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i >= 0) out.push([performance.now() - t, c]); } return out;
    }, n, warm);
    for (const p of pages) await go(p, 0, 90); const t = [[], []], cpu = [[], []];
    for (let r = 0; r < 14; r++) for (const i of r % 2 ? [1, 0] : [0, 1]) for (const [a, c] of await go(pages[i], 9, 3)) { t[i].push(a); cpu[i].push(c); }
    const m = (a) => a.sort((x, y) => x - y)[a.length >> 1], [a, b, c, d] = [m(t[0]), m(t[1]), m(cpu[0]), m(cpu[1])]; console.log(id.padEnd(10), `here ${a.toFixed(2)} ms, there ${b.toFixed(2)} ms (${a >= b ? '+' : ''}${(((a - b) / b) * 100).toFixed(0)}%), cpu ${c.toFixed(2)} / ${d.toFixed(2)}`);
  }
} finally { await browser.close(); for (const s of servers) await s.close(); }
