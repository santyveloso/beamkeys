// In every venue, through the real interface: change a key, move and duplicate a light, reload, export, and import on a clean browser.
import { writeFileSync } from 'node:fs';
import { preview, build } from 'vite';
import { launch } from './browser.mjs';
await build({ logLevel: 'error', build: { outDir: '.tmp/dist-venues' } });
const server = await preview({ build: { outDir: '.tmp/dist-venues' }, preview: { port: 5196, host: '127.0.0.1' } }), browser = await launch([], { light: true }), wait = (ms) => new Promise((r) => setTimeout(r, ms)), URL = 'http://127.0.0.1:5196/?test';
let failed = 0; const ok = (name, v, extra = '') => { if (!v) failed++; console.log(v ? 'ok  ' : 'FAIL', name, extra); };
const errors = [], open = async () => {
  const page = await (await browser.createBrowserContext()).newPage(); await page.setViewport({ width: 1440, height: 860 });
  await page.evaluateOnNewDocument(() => { window.audioMade = 0; const A = window.AudioContext; window.AudioContext = class extends A { constructor(...a) { super(...a); window.audioMade++; } }; });
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (['error', 'warn'].includes(m.type())) errors.push(m.text()); });
  await page.goto(URL); await page.waitForSelector('.key'); await wait(500); return page;
};
// Same content, whatever the order of the fields.
const plain = (v) => (Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, plain(v[k])])) : v), same = (a, b) => JSON.stringify(plain(a)) === JSON.stringify(plain(b));
try {
  const page = await open(), other = await open(), doc = (p = page) => p.evaluate(() => window.beamkeysTest.store().doc), slowest = { ms: 0 };
  const venues = await page.$$eval('.top select option', (o) => o.map((x) => x.value).filter((v) => v !== 'street' && v !== 'cafe')); // walk-only places have nothing to edit
  for (const id of venues) {
    await page.select('.top select', id); await wait(900); const start = await doc();
    // A key: open the editor, pick the key, open the list, pick the animation.
    const t0 = Date.now(), want = venues.indexOf(id) % 2 ? 'Laser fan' : 'Spiral';
    await page.keyboard.press('Tab'); await wait(150); await page.evaluate(() => document.querySelectorAll('.tabs button')[0].click()); await wait(50); await page.click('.key[data-code=KeyP]'); await page.click('.layer .anim');
    await page.evaluate((w) => [...document.querySelectorAll('.anims button')].find((b) => b.textContent === w).click(), want); await wait(60);
    const ms = Date.now() - t0; if (ms > slowest.ms) Object.assign(slowest, { ms, id });
    const key = (await doc()).keys.KeyP.layers[0].anim === (want === 'Spiral' ? 'spiral' : 'laserFan');
    // A light: select it, nudge it, duplicate it.
    await page.evaluate(() => document.querySelectorAll('.tabs button')[1].click()); await wait(300);
    const light = await page.evaluate(() => { const { store, select } = window.beamkeysTest, l = store().doc.stage.items.find((i) => ['beam', 'spot', 'wash'].includes(i.kind)); select(l.id); return l; }); await wait(120);
    await page.keyboard.press('ArrowRight'); await wait(120); const moved = (await doc()).stage.items.find((i) => i.id === light.id), n = (await doc()).stage.items.length;
    await page.evaluate(() => [...document.querySelectorAll('.scroll button')].find((b) => b.textContent === 'Duplicate').click()); await wait(120);
    const edited = await doc(), light2 = Math.abs(moved.p[0] - light.p[0]) + Math.abs(moved.p[2] - light.p[2]) > 0.2 && edited.stage.items.length > n;
    await page.keyboard.press('Tab'); await wait(700); await page.reload(); await page.waitForSelector('.key'); await wait(500); const reloaded = same(await doc(), edited);
    writeFileSync('.tmp/venue.beamkeys.json', await page.evaluate(async () => (await window.beamkeysTest.exportFile(window.beamkeysTest.store().doc)).text()));
    if (!(await other.$('.more'))) await other.click('.more-button'); await (await other.$('.more input[type=file]')).uploadFile('.tmp/venue.beamkeys.json'); await wait(900);
    const imported = same(await doc(other), edited);
    // And the imported show still plays.
    await other.evaluate(() => document.activeElement?.blur()); await other.keyboard.down('KeyP'); await wait(200); const plays = await other.evaluate(() => window.beamkeysTest.ctl.show.voices.voices.some((v) => v.code === 'KeyP')); await other.keyboard.up('KeyP');
    ok(id, start.stage.id === id && key && light2 && reloaded && imported && plays, JSON.stringify({ key, light: light2, reload: reloaded, import: imported, plays, ms }));
  }
  ok('all venues seen', venues.length === 20, String(venues.length)); console.log('slowest key change', JSON.stringify(slowest));
  ok('no audio was created', !(await page.evaluate(() => window.audioMade)) && !(await other.evaluate(() => window.audioMade))); ok('no console errors', errors.length === 0, errors.slice(0, 3).join(' | ').slice(0, 500));
} finally { await browser.close(); await new Promise((r) => server.httpServer.close(r)); }
console.log(failed ? `${failed} FAILED` : 'ALL PASSED'); process.exit(failed ? 1 : 0);
