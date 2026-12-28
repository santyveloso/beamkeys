// Fourth user-flow test: the Escape menu, its settings, and animations that go on while you walk. Silent.
import { build, preview } from 'vite';
import { launch } from './browser.mjs';
import { arrived, skip } from './skip.mjs';
await build({ logLevel: 'error', build: { outDir: '.tmp/dist-menu' } });
const server = await preview({ build: { outDir: '.tmp/dist-menu' }, preview: { port: 5191, host: '127.0.0.1' } }), browser = await launch(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0; const ok = (n, v, x = '') => { if (!v) failed++; console.log(v ? 'ok  ' : 'FAIL', n, x); };
try {
  const page = await browser.newPage(), errors = [];
  const clips = [];
  page.on('request', r => { if (r.url().includes('/sounds/')) clips.push(r.url().split('/').pop()); });
  await page.evaluateOnNewDocument(() => {
    window.contexts = 0;
    // Render the graph to Chrome's silent sink so gain automation runs without an audio device.
    window.AudioContext = class extends AudioContext {
      constructor() { super({ sinkId: { type: 'none' } }); window.contexts++; }
    };
  });
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (['error', 'warn'].includes(m.type())) errors.push(m.text()); });
  await page.setViewport({ width: 1600, height: 900 }); await page.goto('http://127.0.0.1:5191/?test'); await page.waitForSelector('.key'); await wait(800);
  const get = (f, ...a) => page.evaluate(f, ...a), key = (k) => page.keyboard.press(k), shot = (n) => page.screenshot({ path: `.tmp/s/m-${n}.png` });
  const st = () => get(() => { const { ctl, store } = window.beamkeysTest, s = store(), e = ctl.show.engine; return { mode: s.mode, menu: s.menu, map: s.map, set: s.settings, sound: s.sound, w: e.width, crowd: e.crowd.count, live: [...new Set(ctl.show.voices.voices.filter((v) => !v.releasing && v.source === 'live').map((v) => v.code))].sort().join(), z: ctl.walker.z }; });
  const press = (text) => get((text) => { const b = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === text); b.click(); }, text);
  const slide = (label, v) => get((label, v) => { const i = [...document.querySelectorAll('.set')].find((l) => l.textContent.startsWith(label)).querySelector('input[type=range]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); }, label, v);

  await page.keyboard.down('KeyD'); await page.keyboard.down('KeyF'); await wait(300);
  await press('Explore'); await wait(300); let p = await st(); ok('held animations go on in explore', p.mode === 'walk' && p.live === 'KeyD,KeyF', p.live);
  await page.keyboard.up('KeyD'); await page.keyboard.up('KeyF'); await wait(400); p = await st(); ok('and stay after the fingers leave', p.live === 'KeyD,KeyF', p.live);
  await page.keyboard.down('KeyW'); await wait(500); await page.keyboard.up('KeyW'); await wait(200); p = await st(); ok('walking adds no animation and stops none', p.live === 'KeyD,KeyF', p.live); await shot('explore');
  await key('Escape'); await wait(200); p = await st(); ok('Escape opens the menu', p.menu && p.mode === 'walk'); await shot('menu');
  const z = p.z; await page.keyboard.down('KeyW'); await wait(400); await page.keyboard.up('KeyW'); ok('nobody walks behind the menu', Math.abs((await st()).z - z) < 0.05);
  await press('My DJ'); await page.waitForSelector('.dj-editor canvas');
  await press('Techno'); await press('Save look · 0'); await press('Resident'); await press('Save look · 1');
  await shot('dj');
  await page.click('.dj-saved button'); await press('Wear');
  await page.waitForSelector('.dj-editor', { hidden:true });
  await press('My DJ'); await page.waitForSelector('.dj-editor');
  ok('two saved looks and the selected DJ survive reopening', await get(() => {
    const data=JSON.parse(localStorage.getItem('beamkeys.wardrobe.v1'));
    return document.querySelectorAll('.dj-saved').length===2 && data.active.hair==='bun' && data.saved[1].top==='cut';
  }));
  await key('Escape'); await wait(250);
  ok('Escape leaves the wardrobe before the menu', (await st()).menu && !await page.$('.dj-editor'));
  const full = p.crowd; await slide('Crowd', 0.5); await wait(700); p = await st(); ok('half the crowd', p.crowd > full * 0.4 && p.crowd < full * 0.6, `${full} > ${p.crowd}`);
  await slide('Crowd', 1.5); await wait(900); p = await st(); ok('a bigger crowd', p.crowd > full * 1.3, String(p.crowd));
  await slide('Crowd', 0); await wait(700); ok('an empty venue', (await st()).crowd === 0); await slide('Crowd', 1); await wait(700); ok('and back', (await st()).crowd === full);
  const smoke = () => get(() => window.beamkeysTest.ctl.show.engine.smoke);
  await slide('Smoke', 0.25); await wait(300); const thin = await smoke(); await slide('Smoke', 2); await wait(300); const dense = await smoke(); await slide('Smoke', 1); await wait(300);
  ok('the smoke goes thin, dense and back', thin === 0.25 && dense === 2 && await smoke() === 1, `${thin} ${dense}`);
  await press('720p'); await wait(300); p = await st(); ok('720p', p.w === 1280, String(p.w)); await press('1080p'); await wait(300); p = await st(); ok('1080p is capped by the window', p.w === 1600, String(p.w));
  for (const q of ['Low', 'High', 'Medium']) { await press(q); await wait(900); await shot(q); } ok('quality can be changed', (await st()).set.graphics === 'medium');
  await key('Escape'); await wait(200); p = await st(); ok('Escape closes it', !p.menu && p.mode === 'walk');
  await key('Tab'); await wait(300); p = await st(); ok('back at the desk they still play', p.mode === 'play' && p.live === 'KeyD,KeyF', p.live);
  await key('KeyD'); await wait(200); ok('a new press lets go', (await st()).live === 'KeyF');
  await page.reload(); await page.waitForSelector('.key'); await wait(800); p = await st(); ok('settings are remembered', p.set.resolution === '1080', JSON.stringify(p.set));
  // One clock for the whole world: it runs by itself, stops where you say, and goes with you to the next place and onto the map.
  const hour = () => get(() => window.beamkeysTest.ctl.show.engine.hour), h0 = await hour(); await wait(1500); const h1 = await hour(); ok('time passes by itself', h1 !== h0 && (h1 - h0 + 24) % 24 < 0.2, `${h0} > ${h1}`);
  await key('Escape'); await wait(200); await key('Escape'); await wait(200); await page.click('[data-time-opt="day"]'); await skip(page, 4500); ok('noon when you ask for it', Math.abs(await hour() - 12.5) < 0.1, String(await hour())); await shot('noon'); await key('Escape'); await wait(200);
  await page.select('.top select', 'wicker'); await arrived(page, 'wicker'); await skip(page, 1500); ok('the next place is at the same hour', Math.abs(await hour() - 12.5) < 0.1 && await get(() => window.beamkeysTest.ctl.show.engine.shared.uDayMix.value > 0.9)); await shot('wicker-noon');
  await press('Map'); await page.waitForSelector('.map.ready'); await skip(page, 3000); ok('and so is the map', await get(() => window.beamkeysTest.ctl.show.atlas.shared.uKey.value.x > 2)); await shot('map-noon'); await key('Escape'); await arrived(page, 'wicker'); await wait(300);
  const at = () => get(() => { const s = window.beamkeysTest.store(); return [s.mode, s.menu, s.map].join(); });
  if (!(await get(() => window.beamkeysTest.store().menu))) { await key('Escape'); await wait(200); if (!(await get(() => window.beamkeysTest.store().menu))) { await key('Escape'); await wait(200); } }
  await key('KeyE'); await wait(500); const e1 = await at(); await key('Escape'); await wait(300); await key('KeyE'); await wait(500); const e2 = await at(); await key('Escape'); await wait(300); await key('KeyM'); await wait(500); const e3 = await at(); await key('KeyM'); await wait(500);
  ok('the letters shown in the menu work', e1 === 'walk,false,false' && e2 === 'play,false,false' && e3 === 'play,false,true' && await at() === 'play,false,false', [e1, e2, e3].join(' '));
  await page.select('.top select', 'monolith'); await arrived(page, 'monolith'); await skip(page, 1500);
  const lean = () => get(() => { const w = window.beamkeysTest.ctl.show.engine.world, y = (i) => w.lensPos[i * 3 + 1], b = window.beamkeysTest.ctl.show.mixer.items.map((it, i) => [it.group, i]).filter(([g]) => g === 'belly').map(([, i]) => i); return y(b[20]) - y(b[0]); });
  const rest = () => get(() => { const e = window.beamkeysTest.ctl.show.engine; for (let i = 0; i < 4000; i++) e.flying.update(1 / 60, e.flown); }).then(() => skip(page, 300));
  await press('Left'); await rest(); const l0 = await lean(); await press('Right'); await skip(page, 3000); const slow = await lean(); ok('a heavy block has barely turned after three seconds', slow < l0 - 0.05 && slow > l0 - 3, `${l0.toFixed(1)} to ${slow.toFixed(1)}`); await rest(); const l1 = await lean(); await press('Level'); await rest(); const l2 = await lean(); ok('the block and its lamps lean left, right and level', l0 > 5 && l1 < -5 && Math.abs(l2) < 0.4, [l0, l1, l2].map((v) => v.toFixed(1)).join(' ')); await shot('cables');
  await press('Edit'); await get(() => window.beamkeysTest.store && [...document.querySelectorAll('[role=tab]')][1].click()); await wait(500); ok('the editor draws it where its parts are', Math.abs(await lean() - l0) < 0.3); await press('Play'); await wait(400);
  await page.select('.top select', 'cellar'); await arrived(page, 'cellar'); await skip(page, 1200); ok('indoors there is no sun', await get(() => window.beamkeysTest.ctl.show.engine.shared.uSunCol.value.x === 0));
  await key('Escape'); await wait(200); ok('works from the desk too', (await st()).menu); await key('Escape'); await wait(200); ok('no sound was turned on', !(await st()).sound);
  ok('silent until opt-in, no sound downloads', !clips.length && await get(() => !window.contexts));
  await press('Turn sound on');
  await page.waitForFunction(() => window.beamkeysTest.ctl.sound.bed?.name === 'club');
  ok('loads just the cellar loop', clips.join() === 'club.mp3' && await get(() => window.contexts === 1), clips.join());
  // A fresh GainNode reads 1 before Chrome renders its first audio block.
  // Observe the fade-in before waiting for its end.
  await page.waitForFunction(() => {
    const gain = window.beamkeysTest.ctl.sound.bed.fade.gain.value;
    return gain > 0 && gain < 1;
  });
  await page.waitForFunction(() => window.beamkeysTest.ctl.sound.bed.fade.gain.value === 1);
  await get(() => { window.cellarSound = window.beamkeysTest.ctl.sound.bed; });
  await page.select('.top select', 'wicker');
  await page.waitForFunction(() => window.beamkeysTest.ctl.sound.bed?.name === 'canyon');
  await wait(600);
  const mix = await get(() => {
    const next = window.beamkeysTest.ctl.sound.bed, old = window.cellarSound;
    return { previous: old.fade.gain.value, current: next.fade.gain.value,
      looping: old.source.loop && next.source.loop && next.source.loopStart > 0 && next.source.loopEnd === next.source.buffer.duration };
  });
  ok('both loops overlap during travel', mix.looping && mix.previous > 0 && mix.current > 0 &&
    Math.abs(mix.previous + mix.current - 1) < 0.02, JSON.stringify(mix));
  await page.waitForFunction(() => !window.beamkeysTest.ctl.sound.active.has(window.cellarSound.source));
  ok('old loop stops after the fade', await get(() => window.beamkeysTest.ctl.sound.bed.fade.gain.value === 1));
  await key('Escape'); await wait(250); await slide('Volume', 0.25); await wait(300);
  const volume = await get(() => window.beamkeysTest.ctl.sound.master.gain.value);
  ok('Escape volume reaches the master', Math.abs(volume - 0.25) < 0.001, String(volume));
  await key('Escape');
  await page.select('.top select', 'monolith');
  await page.waitForSelector('.flown');
  await press('Right');
  await page.waitForFunction(() => window.beamkeysTest.ctl.sound.motor?.gain.gain.value > 0.15);
  const motor = () => get(() => window.beamkeysTest.ctl.sound.motor?.gain.gain.value ?? 0);
  const fast = await motor();
  ok('moving cables drive the motor', fast > 0.15 && clips.includes('pendulum.mp3'), String(fast));
  await skip(page, 20000); // the block takes that long to come to rest
  await page.waitForFunction(() => {
    const sound = window.beamkeysTest.ctl.sound;
    return !sound.motor && sound.active.size === 1;
  });
  await wait(900);
  ok('motor disappears at rest', await motor() === 0);
  await press('Left');
  await page.waitForFunction(() => window.beamkeysTest.ctl.sound.motor?.gain.gain.value > 0.1);
  ok('reversing reuses the motor recording', clips.filter(c => c === 'pendulum.mp3').length === 1);
  await page.select('.top select', 'works'); await arrived(page, 'works');
  const look = () => get(() => { const { name, t } = window.beamkeysTest.ctl.show.mixer.looks; return `${name} ${t}`; }), xs = () => get(() => { const m = window.beamkeysTest.ctl.show.mixer; return Math.max(...m.lights.filter((l) => l.group === 'x').map((l) => m.level[l.index])); });
  await page.keyboard.down('KeyP'); await skip(page, 3000); const open = await look(); await page.keyboard.up('KeyP'); await skip(page, 3000);
  ok('The Works: P held calls the burst, letting go brings the curtain back', open === 'burst 1' && await look() === 'curtain 1', open);
  const lit = await xs(); await press('White beams'); await skip(page, 200); const dark = await xs(); await press('White beams'); await skip(page, 200);
  ok('The Works: the X switches off and on by itself', lit > 0.3 && dark === 0 && await xs() > 0.3, `${lit} ${dark}`);
  await press('Turn sound off');
  ok('switching off releases every source', await get(() => !window.beamkeysTest.ctl.sound.active.size));
  ok('no console errors', errors.length === 0, [...new Set(errors)].join(' | ').slice(0, 500));
} finally { await browser.close(); await new Promise((r) => server.httpServer.close(r)); }
console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
