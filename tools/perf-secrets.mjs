// What the small things of the world cost while nothing happens: the same frame with and without them, in turns. Usage: node tools/perf-secrets.mjs [stages]
import { createServer } from 'vite';
import { UNCAPPED, launch } from './browser.mjs';
const PORT = Number(process.env.PORT ?? 5185), server = await createServer({ cacheDir: process.cwd() + '/.tmp/vite-secrets', server: { port: PORT, host: '127.0.0.1', hmr: false, strictPort: true }, logLevel: 'error' }); await server.listen();
const browser = await launch(UNCAPPED);
try {
  const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 720 }); await page.goto(`http://127.0.0.1:${PORT}/?test`); await page.waitForFunction('window.beamkeysTest?.ctl', { timeout: 60000 });
  await page.evaluate(() => { const { ctl } = window.beamkeysTest; ctl.stopOpening(); cancelAnimationFrame(ctl.raf); ctl.explore(); });
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['festival', 'lagoon', 'champagne', 'dunes', 'eightball', 'wicker', 'paperbark', 'salt', 'street', 'cafe', 'club', 'arena', 'loops', 'lattice', 'monolith', 'cellar', 'well', 'warehouse', 'shards', 'helix', 'wave'];
  for (const id of ids) {
    await page.evaluate((id) => { const { ctl } = window.beamkeysTest; if (ctl.show.doc.stage.id !== id) ctl.visit(id); }, id); await new Promise((r) => setTimeout(r, 700));
    console.log(id.padEnd(10), await page.evaluate(async () => {
      const { ctl } = window.beamkeysTest, show = ctl.show, s = show.secrets, gl = show.engine.renderer.getContext(), px = new Uint8Array(4); cancelAnimationFrame(ctl.raf); await s.ready;
      const frame = () => { const t = performance.now(); show.frame(1 / 60); const c = performance.now() - t; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return [performance.now() - t, c]; };
      for (let i = 0; i < 40; i++) frame(); const on = [], off = [], con = [], coff = []; let calls = 0;
      for (let r = 0; r < 10; r++) for (const w of [true, false]) { show.secrets = w ? s : null; s.root.visible = w; frame(); frame(); for (let i = 0; i < 9; i++) { const [a, c] = frame(); (w ? on : off).push(a); (w ? con : coff).push(c); } calls += (w ? 1 : -1) * show.engine.renderer.info.render.calls; }
      show.secrets = s; s.root.visible = true; const m = (a) => a.sort((x, y) => x - y)[a.length >> 1]; return `with ${m(on).toFixed(2)} ms, without ${m(off).toFixed(2)} ms, cpu ${(m(con) - m(coff)).toFixed(2)} ms, draws ${(calls / 10).toFixed(1)}`;
    }));
  }
} finally { await browser.close(); await server.close(); }
