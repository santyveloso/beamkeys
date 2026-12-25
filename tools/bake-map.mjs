// Builds src/assets/map.bin: the real stages as small models. Usage: node tools/bake-map.mjs [venue ...]
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createServer } from 'vite';
import { launch } from './browser.mjs';
const IDS = ['festival', 'arena', 'club', 'loops', 'lattice', 'cellar', 'warehouse', 'monolith', 'well', 'shards', 'eightball', 'paperbark', 'wicker', 'helix', 'dunes', 'salt', 'champagne', 'wave', 'lagoon', 'bando', 'dam', 'street', 'cafe'], only = process.argv.slice(2);
const server = await createServer({ server: { port: 5199, host: '127.0.0.1', watch: null }, logLevel: 'error' }); await server.listen();
const browser = await launch(), DIR = '.tmp/bake'; (await import('node:fs')).mkdirSync(DIR, { recursive: true });
try {
  const todo = only.length ? only : [...IDS], work = async () => {
    const page = await browser.newPage(); page.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 600))); await page.setViewport({ width: 320, height: 180 });
    for (let id; (id = todo.shift());) {
      await page.goto(`http://127.0.0.1:5199/lab.html?stage=${id}&w=320&h=180&apart`); await page.waitForFunction('window.lab', { timeout: 60000 });
      const r = await page.evaluate(async (id) => { window.lab.skip(window.lab.show.engine.venue.fabric ? 4 : 0.1, 1 / 30); const { bake } = await import('/src/atlas/bake.ts'); return JSON.stringify(bake(id, window.lab.show.engine)); }, id), o = JSON.parse(r);
      console.log(id, o.tris, 'tris', o.verts, 'verts', JSON.stringify(o.stats)); writeFileSync(`${DIR}/${id}.json`, r);
    }
    await page.close();
  };
  await Promise.all([work(), work()]);
} finally { await browser.close(); await server.close(); }
if (IDS.every((id) => existsSync(`${DIR}/${id}.json`))) {
  // One file: a JSON heading with offsets, then positions, looks and indices of every venue.
  const head = [], parts = []; let at = 0; const add = (b) => { const o = at; parts.push(b); at += b.length; const pad = (4 - (at % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); at += pad; } return o; };
  for (const id of IDS) { const o = JSON.parse(readFileSync(`${DIR}/${id}.json`)); head.push({ id, min: o.min, size: o.size, verts: o.verts, tris: o.tris, lamps: o.lamps, pos: add(Buffer.from(Uint16Array.from(o.pos).buffer)), look: add(Buffer.from(Uint8Array.from(o.look))), index: add(Buffer.from(Uint32Array.from(o.index).buffer)) }); }
  const h = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - ((4 + h.length) % 4)) % 4, 32), n = Buffer.alloc(4); n.writeUInt32LE(h.length + pad.length);
  const file = gzipSync(Buffer.concat([n, h, pad, ...parts]), { level: 9 }); writeFileSync('src/assets/map.bin', file);
  console.log('total', head.reduce((s, x) => s + x.tris, 0), 'tris', (file.length / 1e6).toFixed(2), 'MB');
} else { console.error('map.bin NOT written: .tmp/bake lacks other venues. Run once without arguments.'); process.exit(1); }
process.exit();
