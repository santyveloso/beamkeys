// Plays and edits the real app in a muted background browser and checks the promises in the README.
import { writeFileSync } from 'node:fs';
import { preview, build } from 'vite';
import { launch } from './browser.mjs';
await build({ logLevel: 'error', build: { outDir: '.tmp/dist-main' } });
const server = await preview({ build: { outDir: '.tmp/dist-main' }, preview: { port: 5192, host: '127.0.0.1' } });
const browser = await launch(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const ok = (name, v, extra = '') => { if (!v) failed++; console.log(v ? 'ok  ' : 'FAIL', name, extra); };
try {
  const page = await browser.newPage(), errors = [];
  await page.setViewport({ width: 1440, height: 860 });
  // Any attempt to open an audio device is recorded from the very first script.
  const watchAudio = () => { window.audioMade = 0; const A = window.AudioContext; window.AudioContext = class extends A { constructor(...a) { super(...a); window.audioMade++; } }; const p = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { if (!this.muted) window.audioMade++; return p.call(this); }; };
  await page.evaluateOnNewDocument(watchAudio);
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (['error', 'warn'].includes(m.type())) errors.push(m.text()); });
  await page.goto('http://127.0.0.1:5192/?test'); await page.waitForSelector('.key'); await wait(1500);
  const state = () => page.evaluate(() => { const { ctl, store } = window.beamkeysTest, s = store(), d = s.doc; return { playing: [...new Set(ctl.show.voices.voices.filter((v) => !v.releasing).map((v) => `${v.source}:${v.code}`))].sort(), all: ctl.show.voices.voices.length, opening: s.opening, amb: ctl.show.ambience, speed: s.speed, int: s.intensity, mode: s.mode, takes: d.takes.length, items: d.stage.items.length, stage: d.stage.id, keys: d.keys, sel: s.selection, blackout: ctl.show.isBlackout, gate: ctl.show.mixer.gate, total: ctl.show.mixer.total, tab: s.tab, cam: ctl.show.engine.rig.shot, list: d.stage.items }; });
  let s = await state();
  ok('opening plays by itself', s.opening && s.playing.some((p) => p.startsWith('opening')));
  await page.keyboard.down('KeyQ'); await wait(60); s = await state();
  ok('any key takes over', !s.opening && s.playing.join() === 'live:KeyQ', s.playing.join());
  const six = ['KeyY', 'KeyD', 'KeyF', 'KeyX', 'KeyC'];
  for (const k of six) await page.keyboard.down(k);
  await wait(300); s = await state(); ok('six keys at once', s.playing.length === 6, s.playing.join(' '));
  for (const k of ['KeyQ', ...six]) await page.keyboard.up(k);
  await wait(1300); s = await state(); ok('nothing stays stuck', s.playing.length === 0 && s.all === 0, `${s.all} voices`);
  await page.keyboard.down('KeyW'); await page.evaluate(() => window.dispatchEvent(new Event('blur'))); await wait(50); s = await state(); ok('losing focus releases everything', s.playing.length === 0); await page.keyboard.up('KeyW');
  await page.keyboard.down('Shift'); await page.keyboard.press('KeyE'); await page.keyboard.up('Shift'); await wait(200); s = await state(); ok('shift latches', s.playing.join() === 'live:KeyE');
  await page.keyboard.press('KeyE'); await wait(50); s = await state(); ok('pressing again releases', s.playing.length === 0);
  await page.keyboard.press('Digit2'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowUp'); await wait(100); s = await state(); ok('ambience, speed, intensity persist', s.amb === 1 && s.speed === 1.5 && s.int === 1.1, `${s.amb} ${s.speed} ${s.int}`);
  await page.keyboard.down('Space'); await wait(300); await page.keyboard.down('Backspace'); await wait(80); s = await state(); ok('blackout beats everything', s.blackout && s.total === 0); await page.keyboard.up('Backspace'); await page.keyboard.up('Space');
  await wait(1800);
  await page.keyboard.press('Enter'); await page.keyboard.down('KeyT'); await wait(500); await page.keyboard.up('KeyT'); await wait(600); await page.keyboard.press('Enter'); await wait(100); s = await state(); ok('record makes a loop', s.takes === 1);
  let heard = false; for (let i = 0; i < 40 && !heard; i++) { await wait(60); heard = (await state()).playing.some((p) => p.startsWith('loop')); } ok('loop plays back', heard);
  await page.keyboard.press('Enter'); await page.keyboard.down('KeyF'); await wait(300); await page.keyboard.up('KeyF'); await page.keyboard.press('Enter'); s = await state(); ok('overdub adds a second loop', s.takes === 2);
  await page.evaluate(() => document.querySelectorAll('.loop .x').forEach((b) => b.click())); await wait(900); s = await state(); ok('deleting loops leaves no voices', s.takes === 0 && s.all === 0, `${s.takes} ${s.all}`);

  // Change a key, timed.
  const t0 = Date.now(); await page.keyboard.press('Tab'); await wait(150);
  await page.click('.key[data-code=KeyP]'); await page.click('.layer .anim'); await page.evaluate(() => [...document.querySelectorAll('.anims button')].find((b) => b.textContent === 'Laser fan').click()); await wait(50);
  s = await state(); ok('change a key', s.keys.KeyP.layers[0].anim === 'laserFan', `${Date.now() - t0} ms scripted, 4 actions`);
  const a = await (await page.$('.key[data-code=KeyQ]')).boundingBox(), b = await (await page.$('.key[data-code=KeyR]')).boundingBox();
  await page.mouse.move(a.x + 20, a.y + 20); await page.mouse.down(); await page.mouse.move(b.x + 20, b.y + 20, { steps: 6 }); await page.mouse.up(); await wait(50);
  s = await state(); ok('drag swaps two keys', s.keys.KeyQ.layers[0].anim === 'sweepRight' && s.keys.KeyR.layers[0].anim === 'tornado');
  await page.evaluate(() => [...document.querySelectorAll('.scroll > button')].find((b) => b.textContent === 'Add animation').click()); await page.evaluate(() => [...document.querySelectorAll('.anims button')].find((b) => b.textContent === 'Flames').click()); await wait(50);
  s = await state(); ok('several animations on one key', s.keys.KeyR.layers.length === 2, s.keys.KeyR.layers.map((l) => l.anim).join('+'));

  // Stage editing.
  await page.evaluate(() => document.querySelectorAll('.tabs button')[1].click()); await wait(700);
  const at = (id) => page.evaluate((id) => { const { ctl, store } = window.beamkeysTest, c = ctl.show.engine.rig.camera, it = store().doc.stage.items.find((i) => i.id === id), v = c.position.clone().set(it.p[0], it.p[1] - 0.4, it.p[2]).project(c); return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight]; }, id);
  const n0 = s.items; let p = await at('wings-4'); await page.mouse.click(...p); await wait(150); s = await state();
  const picked = s.list.find((i) => i.id === s.sel[0]); ok('click selects a light', !!picked, picked?.id);
  if (picked) {
    await page.keyboard.press('ArrowRight'); await wait(150); s = await state();
    const now = s.list.find((i) => i.id === picked.id), twin = s.list.filter((i) => i.kind === picked.kind && Math.abs(i.p[0] + now.p[0]) < 0.02 && Math.abs(i.p[1] - now.p[1]) < 0.02);
    ok('move with symmetry', Math.abs(now.p[0] - picked.p[0] - 0.25) < 0.01 && twin.length > 0);
    await page.evaluate(() => [...document.querySelectorAll('.scroll button')].find((b) => b.textContent === 'Duplicate').click()); await wait(150); s = await state(); ok('duplicate (mirrored)', s.items === n0 + 2, `${n0} -> ${s.items}`);
    await page.keyboard.press('Delete'); await wait(150); s = await state(); ok('delete (mirrored)', s.items === n0);
  }
  const lib = await page.evaluate(() => { const r = [...document.querySelectorAll('.lib')].find((b) => b.textContent === 'Truss').getBoundingClientRect(); return [r.x + 10, r.y + 10]; });
  await page.mouse.move(...lib); await page.mouse.down(); await page.mouse.move(700, 560, { steps: 8 }); await page.mouse.up(); await wait(200); s = await state(); ok('drag from library to stage', s.items > n0, `${s.items - n0} added`);
  const before = s.items; await page.keyboard.down('Meta'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Meta'); await wait(150); s = await state(); ok('undo', s.items < before);
  await page.keyboard.down('Meta'); await page.keyboard.down('Shift'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Shift'); await page.keyboard.up('Meta'); await wait(150); s = await state(); ok('redo', s.items === before);
  await wait(700); const saved = await state(), audio1 = await page.evaluate(() => window.audioMade); await page.reload(); await page.waitForSelector('.key'); await wait(600); s = await state();
  ok('reload keeps stage and keys', s.items === saved.items && JSON.stringify(s.keys) === JSON.stringify(saved.keys));
  const file = await page.evaluate(async () => (await window.beamkeysTest.exportFile(window.beamkeysTest.store().doc)).text()); writeFileSync('.tmp/e2e.beamkeys.json', file);
  await page.evaluate(() => { localStorage.clear(); }); const p2 = await (await browser.createBrowserContext()).newPage(); await p2.evaluateOnNewDocument(watchAudio); await p2.goto('http://127.0.0.1:5192/?test'); await p2.waitForSelector('.key');
  await p2.click('.more-button'); await (await p2.$('.more input[type=file]')).uploadFile('.tmp/e2e.beamkeys.json'); await wait(700);
  const im = await p2.evaluate(() => window.beamkeysTest.store().doc); ok('import on a clean browser keeps everything', JSON.stringify(im) === JSON.stringify(JSON.parse(file), Object.keys({ ...JSON.parse(file) }).length ? undefined : undefined).replace('"app":"beamkeys",', '').replace(',"media":{}', ''));
  writeFileSync('.tmp/bad.json', '{"version":9}'); await p2.click('.more-button').catch(() => {}); if (!(await p2.$('.more'))) await p2.click('.more-button'); await (await p2.$('.more input[type=file]')).uploadFile('.tmp/bad.json'); await wait(200); ok('bad file is refused with a message', await p2.evaluate(() => document.querySelector('.notice')?.textContent.includes('not a Beamkeys')));
  for (const id of ['arena', 'club', 'festival']) { await page.select('.top select', id); await wait(900); s = await state(); ok(`stage ${id}`, s.stage === id); }
  ok('no audio was created', audio1 === 0 && (await page.evaluate(() => window.audioMade)) === 0 && (await p2.evaluate(() => window.audioMade)) === 0);
  ok('no console errors', errors.length === 0, errors.slice(0, 3).join(' | ').slice(0, 600));
} finally { await browser.close(); await new Promise((r) => server.httpServer.close(r)); }
console.log(failed ? `${failed} FAILED` : 'ALL PASSED'); process.exit(failed ? 1 : 0);
