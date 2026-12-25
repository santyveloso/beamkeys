// Fifth user-flow test: the map on M, the VIP pass and the stairs. Silent.
import { build, preview } from 'vite';
import { launch } from './browser.mjs';
import { arrived, skip } from './skip.mjs';
await build({ logLevel: 'error', build: { outDir: '.tmp/dist-world' } });
const server = await preview({ build: { outDir: '.tmp/dist-world' }, preview: { port: 5194, host: '127.0.0.1' } }), browser = await launch([], { light: true }), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0; const ok = (n, v, x = '') => { if (!v) failed++; console.log(v ? 'ok  ' : 'FAIL', n, x); };
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (['error', 'warn'].includes(m.type())) errors.push(m.text()); });
  await page.setViewport({ width: 1600, height: 900 }); await page.goto('http://127.0.0.1:5194/?test'); await page.waitForSelector('.key'); await wait(700);
  const key = (k) => page.keyboard.press(k), shot = (n) => page.screenshot({ path: `.tmp/s/w-${n}.png` }), st = () => page.evaluate(() => { const { ctl, store } = window.beamkeysTest, s = store(), w = ctl.walker; return { mode: s.mode, map: s.map, stage: s.doc.stage.id, near: s.near, pass: s.pass, x: w.x, y: w.y, z: w.z, hint: document.querySelector('.hint')?.textContent }; });
  const click = (label) => page.evaluate((l) => document.querySelector(`.map button[aria-label="${l}"]`).click(), label), top = (text) => page.evaluate((t) => [...document.querySelectorAll('.top button')].find((b) => b.textContent.trim() === t).click(), text);
  // Stand somewhere, look somewhere, then walk with the real keys. The seconds of walking pass at once; tools/e2e-walk.mjs also walks in real time.
  const stand = (x, z, yaw) => page.evaluate((x, z, yaw) => Object.assign(window.beamkeysTest.ctl.walker, { x, z, yaw, pitch: 0, vx: 0, vz: 0 }), x, z, yaw), walk = async (ms) => { await page.keyboard.down('KeyW'); await skip(page, ms); await page.keyboard.up('KeyW'); await skip(page, 300); };

  // A download that goes silent is given up (after 15 s, shortened here), and the next try works.
  const net = await page.createCDPSession(); await net.send('Fetch.enable', { patterns: [{ urlPattern: '*/map-*.bin' }] }); const held = new Promise((r) => net.once('Fetch.requestPaused', () => r(true)));
  await page.evaluate(() => { const later = window.setTimeout; window.setTimeout = (f, ms, ...a) => later(f, ms === 15000 ? 600 : ms, ...a); });
  await top('Map'); const silent = await Promise.race([held, wait(5000)]); await wait(1500); const gone = await page.evaluate(() => { const s = window.beamkeysTest.store(); return [s.map, s.notice].join(); }); ok('a map that never arrives says so', silent && gone === 'false,mapFail', gone); await net.send('Fetch.disable');
  await top('Map'); await page.waitForSelector('.map.ready'); await wait(500); let p = await st(); ok('the button opens the map', p.map); await shot('map');
  const spots = await page.evaluate(() => { const r = [...document.querySelectorAll('.map .spot')].map((b) => b.getBoundingClientRect()); const names = [...document.querySelectorAll('.map .spot')].map((b) => b.ariaLabel); let hit = 0; const on = []; r.forEach((a, i) => r.forEach((b, j) => { if (i < j && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 12 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 12) { hit++; on.push(`${names[i]}/${names[j]}`); } })); return { n: r.length, hit, on }; });
  ok('every place is on it, none on top of another', spots.n === 23 && spots.hit === 0, JSON.stringify(spots));
  await page.keyboard.down('KeyT'); await wait(300); ok('keys play the map', await page.evaluate(() => { const a = window.beamkeysTest.ctl.show; return !!a.atlas && a.voices.voices.some((v) => v.code === 'KeyT'); })); await page.keyboard.up('KeyT');
  await click('Salt Lake'); await arrived(page, 'salt'); p = await st(); ok('from the desk it goes to a desk', p.mode === 'play' && p.stage === 'salt' && !p.map, `${p.mode} ${p.stage}`);
  await top('Explore'); await wait(300); await key('KeyM'); await wait(500); ok('M opens it on foot', (await st()).map); await page.hover('.map button[aria-label="Wicker"]'); await wait(450); await shot('hover');
  await key('KeyM'); await wait(200); ok('M closes it', !(await st()).map);
  await stand(0, 0, 0); await wait(300); p = await st(); ok('the rope says where the pass is', p.near === 'rope' && p.hint.includes('Café Lua'), p.hint); await shot('rope');
  await walk(900); p = await st(); ok('nobody passes the rope', p.y < 0.1 && p.z > -2, `${p.y.toFixed(2)} ${p.z.toFixed(2)}`);
  await key('KeyM'); await page.waitForSelector('.map.ready'); await click('Café Lua'); await arrived(page, 'cafe'); p = await st(); ok('travels on foot', p.mode === 'walk' && p.stage === 'cafe');
  await stand(-0.9, 1.2, 0.7); await wait(300); p = await st(); ok('the pass is in reach', p.near === 'pass', p.hint); await key('KeyE'); await wait(300); p = await st(); ok('and you take it', p.pass && p.near === null); await shot('pass');
  await wait(2400);
  ok('the pass waits for inspection', await page.evaluate(() => document.querySelector('.vip-pickup')?.open && window.beamkeysTest.ctl.walker.paused));
  const card = await page.$eval('.vip-stage', el => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width }; });
  const side = () => page.$eval('.vip-turn', el => new DOMMatrix(getComputedStyle(el).transform).m11);
  await page.mouse.move(card.x, card.y); await page.mouse.down();
  await page.mouse.move(card.x + card.w * 0.8, card.y, { steps: 6 }); await page.mouse.up(); await wait(650);
  ok('drag to the reverse', await side() < -0.99); await shot('pass-back');
  await key('ArrowLeft'); await wait(650);
  ok('arrows rotate without walking', await side() > 0.99 && Math.abs((await st()).z - p.z) < 0.01);
  await key('Escape'); await page.waitForSelector('.vip-pickup', { hidden: true, timeout: 5000 });
  ok('the card leaves but access stays', (await st()).pass && !!(await st()).hint && await page.evaluate(() => !window.beamkeysTest.ctl.walker.paused));
  for (const [name, id, x, z, yaw, high] of [['Salt Lake', 'salt', 0, 1.5, 0, 0.8], ['Wicker', 'wicker', 0, 7, 0, 1.5], ['Festival', 'festival', 0, 7.5, 0, 2.2], ['Dunes', 'dunes', 8.6, -6.6, Math.PI / 2, 2.2], ['Pink Lagoon', 'lagoon', 0, 6.5, 0, 1.2], ['Murmuration', 'bando', 0, -72, 0, 3.2], ['The Dam', 'dam', 1.25, -26, 0, 4]]) {
    await key('KeyM'); await page.waitForSelector('.map.ready'); await click(name); await arrived(page, id); await stand(x, z, yaw); await wait(200); await walk(2600); p = await st();
    ok(`${id}: up the stairs`, p.stage === id && p.y > high - 0.1, `${p.y.toFixed(2)} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`); await shot(`up-${id}`);
  }
  // The bridge over the springs is a long one, and the trail behind the audience leads to the salt.
  await key('KeyM'); await page.waitForSelector('.map.ready'); await click('Champagne Pool'); await arrived(page, 'champagne'); await stand(0, 23, 0); await wait(200); await walk(9000); p = await st(); ok('champagne: over the bridge', p.stage === 'champagne' && p.y > 2.3, `${p.y.toFixed(2)} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`); await shot('up-champagne');
  await stand(0, 52, Math.PI); await wait(200); await walk(3500); await arrived(page, 'salt').catch(() => {}); p = await st(); ok('champagne: the trail leads to the salt lake', p.stage === 'salt', p.stage);
  await key('KeyM'); await page.waitForSelector('.map.ready'); await click('The Wave'); await arrived(page, 'wave'); await stand(0, 66, Math.PI); await wait(200); await walk(3500); await arrived(page, 'wicker').catch(() => {}); p = await st(); ok('the wave: the trail leads to the wicker canyon', p.stage === 'wicker', p.stage);
  await stand(13, 51, Math.atan2(-2.5, -4)); await wait(200); await walk(3000); await arrived(page, 'wave').catch(() => {}); p = await st(); ok('the wave: and back', p.stage === 'wave', p.stage);
  await key('KeyM'); await page.waitForSelector('.map.ready'); await click('Pink Lagoon'); await arrived(page, 'lagoon'); await stand(50, 9, -Math.PI / 2); await wait(200); await walk(4500); await arrived(page, 'eightball').catch(() => {}); p = await st(); ok('lagoon: the pier leads to the 8 ball', p.stage === 'eightball', p.stage); await shot('eightball-arrival');
  await stand(-18, 54, Math.PI); await wait(200); await walk(3000); await arrived(page, 'lagoon').catch(() => {}); p = await st(); ok('lagoon: and back', p.stage === 'lagoon', p.stage); await wait(400); await shot('lagoon-arrival');
  await stand(24, 12, 0); await wait(200); await walk(4000); p = await st(); ok('lagoon: the rail holds', p.stage === 'lagoon' && p.z > 1.4 && p.z < 12 && p.y > -0.1, `${p.y.toFixed(2)} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
  await key('KeyM'); await page.waitForSelector('.map.ready'); await click('Murmuration'); await arrived(page, 'bando'); await stand(0, 151, Math.PI); await wait(200); await walk(3500); await arrived(page, 'helix').catch(() => {}); p = await st(); ok('bando: the trail leads to the helix', p.stage === 'helix', p.stage);
  await stand(-34, 20, Math.PI / 2); await wait(200); await walk(3000); await arrived(page, 'bando').catch(() => {}); p = await st(); ok('bando: and back', p.stage === 'bando', p.stage); await wait(400); await shot('bando-arrival');
  await key('KeyM'); await page.waitForSelector('.map.ready'); await click('The Dam'); await arrived(page, 'dam'); await stand(76, 5, Math.PI * 1.5); await wait(200); await walk(3500); await arrived(page, 'festival').catch(() => {}); p = await st(); ok('dam: the tunnel leads to the festival', p.stage === 'festival', p.stage);
  await stand(53, 24, Math.PI * 1.5); await wait(200); await walk(3500); await arrived(page, 'dam').catch(() => {}); p = await st(); ok('dam: and back', p.stage === 'dam', p.stage); await wait(400); await shot('dam-arrival');
  await page.setViewport({ width: 2560, height: 1080 }); await key('KeyM'); await wait(500); await shot('wide'); await key('Escape'); await wait(200); ok('Escape closes it', !(await st()).map);
  ok('no console errors', errors.length === 0, [...new Set(errors)].join(' | ').slice(0, 500));
} finally { await browser.close(); await new Promise((r) => server.httpServer.close(r)); }
console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
