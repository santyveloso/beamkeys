// What each part of the frame costs: same scene, one part switched off at a time.
import { createServer } from 'vite';
import { UNCAPPED, launch } from './browser.mjs';
const [stage = 'arena', w = '2560', h = '1440'] = process.argv.slice(2);
const server = await createServer({ server: { port: 5193, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const browser = await launch(UNCAPPED);
try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:5193/lab.html?stage=${stage}&w=${w}&h=${h}`);
  await page.waitForFunction('window.lab', { timeout: 60000 });
  console.log(JSON.stringify(await page.evaluate(async () => {
    const { lab } = window, e = lab.show.engine;
    lab.keys(['KeyQ', 'KeyY', 'KeyD', 'KeyX', 'KeyC', 'KeyV']); lab.run(3); lab.finish();
    const frame = () => { const t = performance.now(); lab.show.frame(1 / 60); lab.finish(); return performance.now() - t; };
    const low = (x) => x.sort((p, q) => p - q)[Math.floor(x.length * 0.2)], out = { all: 0 }, seen = [];
    // On and off alternate every few frames, so whatever else the computer is doing hits both equally.
    const no = async (name, off, on) => { const A = [], B = []; for (let k = 0; k < 14; k++) { for (let i = 0; i < 8; i++) { const v = frame(); if (i > 1) A.push(v); } off(); for (let i = 0; i < 8; i++) { const v = frame(); if (i > 1) B.push(v); } on(); await new Promise((r) => setTimeout(r)); } seen.push(...A); out[name] = +(low(A) - low(B)).toFixed(2); };
    const stub = (o, k) => { const f = o[k]; return [() => { o[k] = () => {}; }, () => { o[k] = f; }]; };
    await no('reflection', ...stub(e, 'renderReflection'));
    await no('shadows', ...stub(e, 'renderShadows'));
    await no('beams', () => { e.beams.visible = false; }, () => { e.beams.visible = true; });
    await no('puffs', () => { e.volumeScene.visible = false; e.volumeScene.children[1].layers.set(5); e.volumeScene.visible = true; }, () => { e.volumeScene.children[1].layers.set(0); });
    await no('crowd', () => { e.crowd.group.visible = false; }, () => { e.crowd.group.visible = true; });
    await no('world', () => { e.world.root.visible = false; e.world.casters.visible = false; }, () => { e.world.root.visible = true; e.world.casters.visible = true; });
    await no('sprites', () => { e.sprites.visible = false; }, () => { e.sprites.visible = true; });
    await no('halfResolution', () => e.setSize(1280, 720, 1, 1e9), () => e.setSize(2560, 1440, 1, 1e9));
    await no('depthResolve', () => { e.hdr.resolveDepthBuffer = false; }, () => { e.hdr.resolveDepthBuffer = true; }); const s = e.hdr.samples; await no('pointLights', () => { e.collect = e.particles.collectLights; e.particles.collectLights = () => {}; }, () => { e.particles.collectLights = e.collect; }); await no('msaa', () => { e.hdr.samples = 0; e.hdr.dispose(); }, () => { e.hdr.samples = s; e.hdr.dispose(); });
    out.all = +low(seen).toFixed(2); return out;
  })));
} finally { await browser.close(); await server.close(); }
