// Second user-flow test: rhythm, loop mute, box select, rotation, own media, strobe warning, languages, small windows.
import { build, preview } from 'vite';
import { launch } from './browser.mjs';
await build({ logLevel: 'error', build: { outDir: '.tmp/dist-more' } });
const server = await preview({ build: { outDir: '.tmp/dist-more' }, preview: { port: 5193, host: '127.0.0.1' } }), browser = await launch(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0; const ok = (n, v, x = '') => { if (!v) failed++; console.log(v ? 'ok  ' : 'FAIL', n, x); };
try {
  const page = await browser.newPage(), errors = [];
  await page.evaluateOnNewDocument(() => { window.audioMade = 0; const A = window.AudioContext; window.AudioContext = class extends A { constructor(...a) { super(...a); window.audioMade++; } }; });
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (['error', 'warn'].includes(m.type())) errors.push(m.text()); });
  await page.setViewport({ width: 1440, height: 860 }); await page.goto('http://127.0.0.1:5193/?test'); await page.waitForSelector('.key'); await wait(1200);
  const get = (f, ...a) => page.evaluate(f, ...a), button = (root, text) => get((root, text) => { const b = [...document.querySelectorAll(`${root} button`)].find((b) => b.textContent.trim() === text); b?.click(); return !!b; }, root, text);
  const shot = (n) => page.screenshot({ path: `.tmp/s/m-${n}.png` });

  // Tap tempo and quantize.
  // Half a second apart by the event's own time, so a busy computer cannot tap off the beat.
  await get(() => { const b = document.querySelector('.bpm button'); for (let i = 0; i < 6; i++) b.dispatchEvent(Object.defineProperty(new PointerEvent('pointerdown', { bubbles: true }), 'timeStamp', { value: performance.now() + i * 500 })); });
  const bpm = await get(() => window.beamkeysTest.store().doc.bpm); ok('tap tempo', Math.abs(bpm - 120) <= 4, `${bpm} for 120 tapped`);
  await page.click('.more-button'); ok('quantize option', await button('.more', 'Bar')); await page.mouse.click(700, 300); await wait(200);
  const start = await get(() => new Promise((done) => { const { show } = window.beamkeysTest.ctl; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyT', key: 't' })); const v = show.voices.voices.find((x) => x.code === 'KeyT' && x.source === 'live'); done({ start: v?.startBeat, now: show.clock.beat }); }));
  ok('bar quantize waits for the bar', start.start !== undefined && Math.abs(start.start / 4 - Math.round(start.start / 4)) < 1e-6 && start.start >= start.now - 0.2, JSON.stringify(start));
  await get(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyT', key: 't' }))); await page.click('.more-button'); await button('.more', 'Off'); await page.mouse.click(700, 300);

  // Loop mute.
  await page.keyboard.press('Enter'); await page.keyboard.down('KeyT'); await wait(900); await page.keyboard.up('KeyT'); await page.keyboard.press('Enter'); await wait(100);
  await page.click('.loop button'); let heard = 0; for (let i = 0; i < 40; i++) { await wait(60); heard += await get(() => window.beamkeysTest.ctl.show.voices.voices.filter((v) => v.source.startsWith('loop') && !v.releasing).length); }
  ok('muted loop is silent on stage', heard === 0 && (await get(() => window.beamkeysTest.store().doc.takes[0].muted)));
  await page.click('.loop .x'); await page.focus('body').catch(() => {});

  // Strobe warning.
  await page.click('.more-button'); await get(() => [...document.querySelectorAll('.more .check')].find((l) => /strobe/i.test(l.textContent)).querySelector('input').click()); await wait(200);
  ok('strobe warning opens first', (await page.$('dialog[open]')) && !(await get(() => window.beamkeysTest.store().fullStrobe))); await shot('strobe'); await wait(150); // a key sent right after a screenshot can get lost
  await page.keyboard.press('Enter'); await page.waitForFunction(() => !document.querySelector('dialog[open]'), { timeout: 4000 }).catch(() => console.log('dialog stayed open')); ok('the safe answer is the default', !(await get(() => window.beamkeysTest.store().fullStrobe)) && !(await page.$('dialog[open]')));
  await get(() => [...document.querySelectorAll('.more .check')].find((l) => /strobe/i.test(l.textContent))?.querySelector('input').click()); await wait(150);
  await get(() => [...document.querySelectorAll('dialog button')].at(-1)?.click()); await wait(150); ok('limit can be lifted after the warning', await get(() => window.beamkeysTest.store().fullStrobe)); await get(() => { const i = [...document.querySelectorAll('.more .check')].find((l) => /strobe/i.test(l.textContent)).querySelector('input'); i.click(); }); await page.mouse.click(700, 300); await wait(150);

  // Stage editor: box selection, rotation with the gizmo, own media.
  await page.keyboard.press('Tab'); await wait(200); await get(() => document.querySelectorAll('.tabs button')[1].click()); await wait(900);
  await page.keyboard.down('Shift'); await page.mouse.move(12, 130); await page.mouse.down(); await page.mouse.move(760, 520, { steps: 8 }); await shot('box'); await page.mouse.up(); await page.keyboard.up('Shift'); await wait(150);
  const many = await get(() => window.beamkeysTest.store().selection.length); ok('box selects several', many > 3, `${many} items`);
  const moved = await get(() => { const { store } = window.beamkeysTest, id = store().selection[0]; return store().doc.stage.items.find((i) => i.id === id).p; }); await page.keyboard.press('ArrowUp'); await wait(100);
  ok('the group moves together', (await get(() => { const { store } = window.beamkeysTest, id = store().selection[0]; return store().doc.stage.items.find((i) => i.id === id).p; })).join() !== moved.join());
  await get(() => { const { store } = window.beamkeysTest, s = store().doc.stage.items.filter((i) => i.kind === 'screen'); window.beamkeysTest.ctl.editor; window.pickId = s[Math.floor(s.length / 2)].id; });
  const setSel = (id) => get((id) => window.beamkeysTest.select?.(id), id);
  const id = await get(() => window.pickId); await setSel(id); await wait(200);
  ok('screen selected', (await get(() => window.beamkeysTest.store().selection.join())) === id);
  for (const [name, file] of [['picture', '.tmp/pic.png'], ['video', '.tmp/clip.mp4']]) {
    const input = await page.$('.scroll input[type=file]'); if (!input) { ok(`own ${name}`, false, 'no file field'); continue; }
    await input.uploadFile(file); await wait(1200); const c = await get((id) => window.beamkeysTest.store().doc.stage.items.find((i) => i.id === id).content, id); ok(`own ${name} on a screen`, c.startsWith('media:'), c); await shot(name);
  }
  await button('.scroll', 'Rotate'); await wait(150);
  const grip = await (async () => { const c = await get((id) => { const { ctl, store } = window.beamkeysTest, cam = ctl.show.engine.rig.camera, i = store().doc.stage.items.find((x) => x.id === id), v = cam.position.clone().set(...i.p).project(cam); return [(v.x * .5 + .5) * innerWidth, (.5 - v.y * .5) * innerHeight]; }, id);
    for (let r = 20; r < 170; r += 6) for (const a of [0, .8, 1.6, 2.4, 3.1, 4, 4.7, 5.5]) { const x = c[0] + Math.cos(a) * r, y = c[1] + Math.sin(a) * r; await page.mouse.move(x, y); if (/^[XYZ]$/.test(await get(() => window.beamkeysTest.ctl.editor.gizmo.axis ?? ''))) return [x, y]; } return null; })();
  const r0 = await get((id) => window.beamkeysTest.store().doc.stage.items.find((i) => i.id === id).r.join(), id);
  if (grip) { await page.mouse.move(...grip); await page.mouse.down(); await page.mouse.move(grip[0] + 50, grip[1] + 40, { steps: 8 }); await shot('rotate'); await page.mouse.up(); await wait(100); }
  ok('rotate with the gizmo', !!grip && (await get((id) => window.beamkeysTest.store().doc.stage.items.find((i) => i.id === id).r.join(), id)) !== r0);

  // Only what depends on an item is built again when it moves; the stairs follow the deck, and a place you leave gives its memory back.
  const place = await get(async () => {
    const { ctl, store } = window.beamkeysTest, w = ctl.show.engine.world, wait = (ms) => new Promise((r) => setTimeout(r, ms)), find = (f) => store().doc.stage.items.find(f).id, still = {}, foot = () => { const f = w.access?.flights[0]; return [f?.x, f?.z].join(); };
    const nudge = async (id, x, z) => { window.beamkeysTest.select(id); await wait(80); ctl.editor.nudge(x, z, false); await wait(150); };
    let shell = w.shell, tape = w.tape; await nudge(find((i) => i.kind === 'truss'), 0.25, 0); still.lamp = w.shell === shell && w.tape !== tape;
    const x = foot(); await nudge(find((i) => i.kind === 'deck' && i.group === 'deck'), 0, 1); still.deck = w.shell !== shell && foot() !== x;
    dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ', key: 'z', metaKey: true })); await wait(200); still.undo = foot() === x;
    shell = w.shell; const doc = store().doc; await nudge(find((i) => i.kind === 'truss'), 0, 0); still.none = store().doc === doc; window.beamkeysTest.select('');
    return still;
  });
  ok('moving a truss leaves the place standing', place.lamp); ok('moving the deck moves the stairs', place.deck); ok('undo puts them back', place.undo); ok('a nudge of nothing is no edit', place.none);

  // Languages and small windows, in both modes.
  await page.keyboard.press('Tab'); await page.click('.more-button'); await get(() => [...document.querySelectorAll('.more > button')].at(-1).click()); await wait(150); ok('Portuguese', await get(() => /Tocar/.test(document.body.textContent))); await page.mouse.click(700, 300); await shot('pt');
  for (const [w, h] of [[3440, 1330], [1280, 720], [1024, 640], [820, 600]]) for (const mode of ['play', 'edit']) {
    await page.setViewport({ width: w, height: h }); await get((m) => { if (window.beamkeysTest.store().mode !== m) dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab', key: 'Tab' })); }, mode); await wait(500);
    const bad = await get(() => { const out = []; for (const e of document.querySelectorAll('.top button, .top select, .key, .amb, .tabs button')) { const r = e.getBoundingClientRect(); if (r.width && (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1)) out.push(e.textContent.trim().slice(0, 14)); } if (document.documentElement.scrollWidth > innerWidth) out.push('side scroll'); return out; });
    ok(`fits ${w}x${h} ${mode}`, bad.length === 0, bad.join(', ')); await shot(`${w}-${mode}`);
  }
  { const seen = await get(async () => { const { ctl } = window.beamkeysTest, i = ctl.show.engine.renderer.info, out = []; for (let k = 0; k < 3; k++) { for (const id of ['wave', 'eightball']) { ctl.visit(id); await new Promise((r) => setTimeout(r, 1500)); } out.push([i.memory.textures, i.programs.length]); } return out; });
    ok('going back and forth keeps no pictures and loses no shaders', seen[2][0] <= seen[1][0] && seen[2][1] === seen[1][1], JSON.stringify(seen)); }
  ok('no audio was created', (await get(() => window.audioMade)) === 0); ok('no console errors', errors.length === 0, errors.slice(0, 3).join(' | ').slice(0, 500));
} finally { await browser.close(); await new Promise((r) => server.httpServer.close(r)); }
console.log(failed ? `${failed} FAILED` : 'ALL PASSED'); process.exit(failed ? 1 : 0);
