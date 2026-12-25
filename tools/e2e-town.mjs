// The festival isles, played with the real keys: jets, swimming, boats, the big wheel, the carousel, the lighthouse, lanterns, lights on foot, and the doors. Silent.
import { build, preview } from 'vite';
import { mkdirSync } from 'node:fs';
import { arrive, launch } from './browser.mjs';
import { arrived, skip } from './skip.mjs';
mkdirSync('.tmp/s', { recursive: true });
await build({ logLevel: 'error', build: { outDir: '.tmp/dist-town' } });
const port = Number(process.env.PORT ?? 5199), server = await preview({ build: { outDir: '.tmp/dist-town' }, preview: { port, strictPort: true, host: '127.0.0.1' } }), browser = await launch([], { light: true });
let failed = 0; const ok = (n, v, x = '') => { if (!v) failed++; console.log(v ? 'ok  ' : 'FAIL', n, x); };
try {
  const page = await browser.newPage(), errors = [], get = (f, ...a) => page.evaluate(f, ...a);
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (['error', 'warn'].includes(m.type())) errors.push(m.text()); });
  await page.evaluateOnNewDocument(() => { window.audioMade = 0; const A = window.AudioContext; window.AudioContext = class extends A { constructor(...a) { super(...a); window.audioMade++; } }; });
  await page.setViewport({ width: 960, height: 600 }); await page.goto(`http://127.0.0.1:${port}/?test`); await page.waitForSelector('.key');
  await arrive(page, 'street', true);
  const at = () => get(() => { const { ctl, store } = window.beamkeysTest, w = ctl.walker, t = w.toys; return { x: w.x, y: w.body.y, z: w.z, down: w.body.down, vy: w.body.vy, stage: store().doc.stage.id, lit: t?.lit.map((v) => v >= 0), rung: t?.rung, voices: ctl.show.voices.voices.filter((v) => !v.releasing).map((v) => v.source + v.code) }; });
  const face = (x, z) => get((x, z) => { const w = window.beamkeysTest.ctl.walker; w.yaw = Math.atan2(-(x - w.x), -(z - w.z)); }, x, z);
  /** Puts you somewhere, to test one thing at a time. */
  const put = (x, z, y = 0) => get((x, z, y) => { const w = window.beamkeysTest.ctl.walker; Object.assign(w.body, { x, z, y, vx: 0, vy: 0, vz: 0, down: y === 0, air: 0, ease: 0, thrown: false }); w.x = x; w.z = z; }, x, z, y);
  /** Holds W towards a point until something is true. Seconds it took, in game time, or -1. */
  const go = async (x, z, until, ms = 9000) => { await page.keyboard.down('KeyW'); let t = 0, p; do { await face(x, z); await skip(page, 50); t += 50; p = await at(); } while (!until(p) && t < ms); await page.keyboard.up('KeyW'); return until(p) ? t / 1000 : -1; };

  await put(0, 30); await go(0, 33.6, (q) => q.stage === 'town', 4000); await arrived(page, 'town').catch(() => {});
  let p = await at(); ok('you arrive on the jetty', p.stage === 'town' && p.z > 24 && Math.abs(p.x) < 3, `${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
  const hint = () => get(() => document.querySelector('.hint.walk')?.textContent ?? ''), ride = () => get(() => { const t = window.beamkeysTest.ctl.walker.toys; return t.ride && { on: t.ride.on, b: t.ride.on === 'boat' ? { ...t.boats[t.ride.i] } : null }; });
  const first = await go(0, 8, (q) => q.vy > 6, 9000); ok('walking straight on, the first jet throws you', first > 0, `after ${first} s`);
  let top = 0; for (let t = 0; t < 4; t += 0.05) { await skip(page, 50); p = await at(); top = Math.max(top, p.y); if (p.down) break; } ok('high over the fair', top > 7, `${top.toFixed(1)} m`);

  // Into the sea with a run and a jump, and back up without help.
  await put(0, 27.5); await skip(page, 100); await face(-9, 27.5); await page.keyboard.down('KeyW'); await skip(page, 150); await page.keyboard.press('Space'); let wet = false; for (let t = 0; t < 3 && !wet; t += 0.05) { await skip(page, 50); wet = await get(() => window.beamkeysTest.ctl.walker.body.wet); } await page.keyboard.up('KeyW'); p = await at(); ok('jump off the jetty and you swim', wet && p.y < -1.5, `${p.y.toFixed(2)} m`);
  await skip(page, 400); await face(0, p.z); await page.keyboard.down('KeyW'); for (let t = 0; t < 4; t += 0.05) { p = await at(); if (p.x > -2.7) break; await skip(page, 50); } await page.keyboard.press('Space'); for (let t = 0; t < 2; t += 0.05) { await skip(page, 50); p = await at(); if (p.down && p.y >= -0.01) break; } await page.keyboard.up('KeyW'); ok('Space lifts you back onto it', p.y >= -0.01 && p.down, `${p.x.toFixed(1)}, ${p.y.toFixed(2)}`);

  // A boat, steered with the real keys to another island.
  await put(1.2, 29.6); await skip(page, 300); ok('beside a boat you are told what E does', /E/.test(await hint()) && /(boat|barco)/i.test(await hint()), await hint()); await page.keyboard.press('KeyE'); await skip(page, 300); ok('E takes the boat', (await ride())?.on === 'boat');
  await page.keyboard.down('KeyW'); await skip(page, 1500); let r = await ride(); ok('W drives it out', Math.abs(r.b.v) > 5 && r.b.z > 33, `${r.b.v.toFixed(1)} m/s`); const yaw = r.b.yaw, look = await get(() => window.beamkeysTest.ctl.walker.yaw); await page.keyboard.down('KeyD'); await skip(page, 700); await page.keyboard.up('KeyD'); r = await ride(); ok('D turns it right, and your eyes with it', r.b.yaw < yaw - 0.3 && (await get(() => window.beamkeysTest.ctl.walker.yaw)) < look - 0.3, `${(((yaw - r.b.yaw) * 180) / Math.PI).toFixed(0)}°`);
  const steer = async (x, z, ms) => { for (let t = 0; t < ms; t += 100) { r = await ride(); const d = Math.hypot(x - r.b.x, z - r.b.z); if (d < 5) break; let e = Math.atan2(-(x - r.b.x), -(z - r.b.z)) - r.b.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); const want = e > 0.12 ? 'KeyA' : e < -0.12 ? 'KeyD' : null; for (const k of ['KeyA', 'KeyD']) await (k === want ? page.keyboard.down(k) : page.keyboard.up(k)); await skip(page, 100); } for (const k of ['KeyA', 'KeyD']) await page.keyboard.up(k); return Math.hypot(x - r.b.x, z - r.b.z); };
  const left = await steer(-26, 33, 20000); await page.keyboard.up('KeyW'); await skip(page, 1500); ok('and takes you to the beach', left < 6, `${left.toFixed(1)} m away`); await page.keyboard.press('KeyE'); await skip(page, 200); ok('E lets you off', !(await ride()));

  // The big wheel.
  await put(15.5, 0.4); await skip(page, 200); ok('at the wheel you are told what E does', /(wheel|roda)/i.test(await hint()), await hint()); await page.keyboard.press('KeyE'); let high = 0, turn = 0; for (; turn < 46; turn += 0.5) { await skip(page, 500); high = Math.max(high, (await at()).y); } p = await at(); ok('E takes you all the way round', high > 22 && (await ride())?.on === 'wheel', `${high.toFixed(1)} m up`);
  await skip(page, 18000); await page.keyboard.press('Space'); await skip(page, 200); const from = (await at()).y; for (let t = 0; t < 5; t += 0.05) { await skip(page, 50); if ((await at()).down) break; } p = await at(); ok('Space jumps out from high up, and you land well', !(await ride()) && from > 8 && p.down, `from ${from.toFixed(1)} m to ${p.y.toFixed(1)} m`);
  await put(-1.6, -4.5, 0.3); await get(() => { window.beamkeysTest.ctl.walker.body.down = true; }); await skip(page, 100); const c0 = await at(); await skip(page, 1500); p = await at(); ok('the carousel carries you round', Math.hypot(p.x - c0.x, p.z - c0.z) > 1 && Math.abs(Math.hypot(p.x + 4.5, p.z + 4.5) - Math.hypot(c0.x + 4.5, c0.z + 4.5)) < 0.1);

  // Up the lighthouse on foot.
  const T = [-40, -58], ring = (a, r) => [T[0] + Math.sin(a) * r, T[1] + Math.cos(a) * r]; await put(...ring(0.75, 3.05)); await skip(page, 100); let ok1 = true; for (let i = 0; i < 28 && ok1; i++) { const [x, z] = ring(1.2 + i * 0.285, 3.05), q0 = i; ok1 = (await go(x, z, (q) => Math.hypot(q.x - x, q.z - z) < 0.45 && q.y > (q0 / 28) * 13.8 - 0.2, 2500)) >= 0 || (await at()).rung >= 0; } p = await at(); ok('you can climb the lighthouse', p.y > 12.5, `${p.y.toFixed(1)} m`);
  await go(...ring(1.2 + 27 * 0.285 + 0.6, 3.05), (q) => q.rung >= 0, 2000); await skip(page, 600); p = await at(); ok('at the top the show starts on every island', p.rung >= 0 && p.voices.some((v) => v.startsWith('town')), p.voices.join());
  await skip(page, 20000); p = await at(); ok('and it ends by itself', p.rung < 0 && !p.voices.some((v) => v.startsWith('town')));
  const all = await get(() => { const t = window.beamkeysTest.ctl.walker.toys; return t.ground.lanterns.map((l) => [l.x, l.z, l.y]); }); for (const [x, z, y] of all) { await put(x, z, y - 1.6); await skip(page, 60); } p = await at(); ok('all the lanterns can be lit', p.lit.every(Boolean), `${p.lit.filter(Boolean).length} of ${p.lit.length}`);
  await put(...ring(1.2 + 27 * 0.285 + 0.6, 3.05), 13.8); await skip(page, 400); await skip(page, 20000); p = await at(); ok('with all of them the show puts them out again', p.lit.every((v) => !v));
  await put(-6, 6); await skip(page, 100); await page.keyboard.down('KeyT'); await skip(page, 100); ok('a letter plays the lights on foot', (await at()).voices.includes('liveKeyT')); await page.keyboard.up('KeyT'); await skip(page, 100); ok('and lets go', !(await at()).voices.includes('liveKeyT'));
  const doors = await get(() => window.beamkeysTest.doors); await put(-19.36, 3.07, 4.3); await skip(page, 30); p = await at(); ok('a door does not catch you in the air above it', p.stage === 'town');
  for (const d of doors.town.filter((d) => d.to !== 'street')) { const n = (d.n * Math.PI) / 180; await put(d.x + Math.sin(n) * 3, d.z + Math.cos(n) * 3); await go(d.x, d.z, (q) => q.stage === d.to, 4000); await arrived(page, d.to).catch(() => {}); const there = (await at()).stage === d.to;
    const b = doors[d.to].find((q) => q.to === 'street'); await get((x, z) => { const w = window.beamkeysTest.ctl.walker; w.x = x; w.z = z; }, b.x, b.z); await skip(page, 50); await arrived(page, 'town').catch(() => {}); ok(`door to ${d.to}, and back to this town`, there && (await at()).stage === 'town'); }
  await put(0, 28); await go(0, 31.4, (q) => q.stage === 'street', 4000); await arrived(page, 'street').catch(() => {}); ok('the old street is still there', (await at()).stage === 'street');
  ok('no audio was created', (await get(() => window.audioMade)) === 0); ok('no console errors', !errors.length, [...new Set(errors)].join(' | ').slice(0, 500));
} finally { await browser.close(); await new Promise((r) => server.httpServer.close(r)); }
console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
