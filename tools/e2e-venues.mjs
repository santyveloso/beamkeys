// In every venue, through the real interface: change a key, move and duplicate a light, reload, export, and import on a clean browser.
import { writeFileSync } from 'node:fs';
import { preview, build } from 'vite';
import { launch } from './browser.mjs';
await build({ logLevel: 'error', build: { outDir: '.tmp/dist-venues' } });
const port = Number(process.env.PORT ?? 5196), server = await preview({ build: { outDir: '.tmp/dist-venues' }, preview: { port, host: '127.0.0.1' } }), browser = await launch([], { light: true }), wait = (ms) => new Promise((r) => setTimeout(r, ms)), URL = `http://127.0.0.1:${port}/?test`;
let failed = 0; const ok = (name, v, extra = '') => { if (!v) failed++; console.log(v ? 'ok  ' : 'FAIL', name, extra); };
const errors = [], open = async () => {
  const page = await (await browser.createBrowserContext()).newPage(); await page.setViewport({ width: 1440, height: 860 });
  await page.evaluateOnNewDocument(() => { window.audioMade = 0; const A = window.AudioContext; window.AudioContext = class extends A { constructor(...a) { super(...a); window.audioMade++; } }; });
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (['error', 'warn'].includes(m.type())) errors.push(m.text()); });
  await page.goto(URL); await page.waitForSelector('.key'); await wait(500); return page;
};
// Same content, whatever the order of the fields.
const plain = (v) => (Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, plain(v[k])])) : v), same = (a, b) => JSON.stringify(plain(a)) === JSON.stringify(plain(b));
// The place has changed, the fade is over and the new stage is loaded.
const arrived = (page, id) => page.waitForFunction((id) => { const { ctl, store } = window.beamkeysTest; return store().doc.stage.id === id && ctl.show.engine.venue.id === id && !ctl.travelling && !store().fade; }, { timeout: 15000 }, id);
// Only one of the two pages is looked at: the other stops drawing meanwhile. The rest of it goes on working.
const rest = (page) => page.evaluate(() => cancelAnimationFrame(window.beamkeysTest.ctl.raf));
const wake = (page) => page.evaluate(() => { const { ctl } = window.beamkeysTest; cancelAnimationFrame(ctl.raf); ctl.last = 0; ctl.frame(performance.now()); });
// True as soon as it holds, false if it still does not after five seconds.
const soon = async (f) => { for (const t = Date.now(); Date.now() - t < 5000; await wait(40)) if (await f()) return true; return false; };
try {
  const page = await open(), other = await open(), doc = (p = page) => p.evaluate(() => window.beamkeysTest.store().doc), slowest = { ms: 0 };
  const venues = await page.$$eval('.top select option', (o) => o.map((x) => x.value).filter((v) => v !== 'street' && v !== 'cafe' && v !== 'town')); // walk-only places have nothing to edit
  await rest(other);
  for (const id of venues) {
    await page.select('.top select', id); await arrived(page, id); const start = await doc();
    // A key: open the editor, pick the key, open the list, pick the animation.
    const t0 = Date.now(), want = venues.indexOf(id) % 2 ? 'Laser fan' : 'Spiral';
    await page.keyboard.press('Tab'); await wait(150); await page.evaluate(() => document.querySelectorAll('.tabs button')[0].click()); await wait(50); await page.click('.key[data-code=KeyP]'); await page.click('.layer .anim');
    await page.evaluate((w) => [...document.querySelectorAll('.anims button')].find((b) => b.textContent === w).click(), want); await wait(60);
    const ms = Date.now() - t0; if (ms > slowest.ms) Object.assign(slowest, { ms, id });
    const key = (await doc()).keys.KeyP.layers[0].anim === (want === 'Spiral' ? 'spiral' : 'laserFan');
    // A light: select it, nudge it, duplicate it.
    await page.evaluate(() => document.querySelectorAll('.tabs button')[1].click()); await wait(300);
    const light = await page.evaluate(() => { const { store, select } = window.beamkeysTest, l = store().doc.stage.items.find((i) => ['beam', 'spot', 'wash'].includes(i.kind)); select(l.id); return l; }); await wait(120);
    await page.keyboard.press('ArrowRight'); const now = async () => (await doc()).stage.items.find((i) => i.id === light.id); await soon(async () => !same((await now()).p, light.p)); const moved = await now(), n = (await doc()).stage.items.length;
    await page.evaluate(() => [...document.querySelectorAll('.scroll button')].find((b) => b.textContent === 'Duplicate').click()); await soon(async () => (await doc()).stage.items.length > n);
    const edited = await doc(), light2 = Math.abs(moved.p[0] - light.p[0]) + Math.abs(moved.p[2] - light.p[2]) > 0.2 && edited.stage.items.length > n;
    await page.keyboard.press('Tab');
    // Saving happens by itself a moment after the last change.
    await soon(async () => same(await page.evaluate(() => JSON.parse(localStorage.getItem('beamkeys.show.v1'))?.keys), edited.keys) && same(await page.evaluate(() => JSON.parse(localStorage.getItem('beamkeys.show.v1')).stage), edited.stage));
    await page.reload(); await page.waitForFunction(() => window.beamkeysTest?.ctl && document.querySelector('.key')); const reloaded = await soon(async () => same(await doc(), edited));
    await rest(page); await wake(other);
    writeFileSync('.tmp/venue.beamkeys.json', await page.evaluate(async () => (await window.beamkeysTest.exportFile(window.beamkeysTest.store().doc)).text()));
    if (!(await other.$('.more'))) await other.click('.more-button'); await (await other.$('.more input[type=file]')).uploadFile('.tmp/venue.beamkeys.json');
    const imported = await soon(async () => same(await doc(other), edited)); await arrived(other, id);
    // And the imported show still plays.
    await other.evaluate(() => document.activeElement?.blur()); await other.keyboard.down('KeyP'); const plays = await soon(() => other.evaluate(() => window.beamkeysTest.ctl.show.voices.voices.some((v) => v.code === 'KeyP'))); await other.keyboard.up('KeyP'); await rest(other); await wake(page);
    ok(id, start.stage.id === id && key && light2 && reloaded && imported && plays, JSON.stringify({ key, light: light2, reload: reloaded, import: imported, plays, ms }));
  }
  ok('all venues seen', venues.length === 22, String(venues.length)); console.log('slowest key change', JSON.stringify(slowest));
  ok('no audio was created', !(await page.evaluate(() => window.audioMade)) && !(await other.evaluate(() => window.audioMade))); ok('no console errors', errors.length === 0, errors.slice(0, 3).join(' | ').slice(0, 500));
} finally { await browser.close(); await new Promise((r) => server.httpServer.close(r)); }
console.log(failed ? `${failed} FAILED` : 'ALL PASSED'); process.exit(failed ? 1 : 0);
