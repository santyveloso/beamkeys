// Fixed heavy scene, measured by GPU-complete time. Usage: node tools/perf.mjs [stage] [w] [h] [cam] [hour] [--crowd-only] [--at=x,y,z,lookx,looky,lookz]
import { createServer } from 'vite';
import { UNCAPPED, launch } from './browser.mjs';
const [stage = 'festival', w = '2560', h = '1440', cam = 'crowd', hour = ''] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const server = await createServer({ server: { port: 5197, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const browser = await launch(UNCAPPED);
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 800)));
  await page.goto(`http://127.0.0.1:5197/lab.html?stage=${stage}&w=${w}&h=${h}&cam=${cam}`);
  await page.waitForFunction('window.lab', { timeout: 60000 });
  console.log(JSON.stringify(await page.evaluate(async ({ crowdOnly, hour, at }) => {
    const { lab } = window, e = lab.show.engine, dt = 1 / 60;
    if (hour) e.hour = +hour;
    if (at) { const c = e.rig.camera; e.rig.manual = true; c.position.set(...at.slice(0, 3)); c.fov = 55; c.lookAt(...at.slice(3)); c.updateProjectionMatrix(); }
    // Six keys: tornado, fan, chase, laser tunnel, flames, CO2.
    lab.keys(['KeyQ', 'KeyY', 'KeyD', 'KeyX', 'KeyC', 'KeyV']);
    lab.run(3); lab.finish();
    const ms = [], cpu = [];
    // Same view and lights, isolate geometry and shading from the rest of the stage.
    const draw = crowdOnly ? () => {
      e.renderer.info.reset(); e.renderer.setRenderTarget(null);
      e.renderer.clear();
      e.renderer.render(e.crowd.group, e.rig.camera);
    } : () => lab.show.frame(dt);
    if (crowdOnly) { draw(); lab.finish(); }
    for (let i = 0; i < 240; i++) {
      const t = performance.now(); draw(); const c = performance.now(); lab.finish();
      ms.push(performance.now() - t); cpu.push(c - t);
      if (i % 30 === 0) await new Promise((r) => setTimeout(r));
    }
    const q = (a, p) => +[...a].sort((x, y) => x - y)[Math.floor(a.length * p)].toFixed(2);
    const gl = e.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info');
    return { crowdOnly, people: e.crowd.count, stage: lab.show.doc.stage.id, size: `${e.width}x${e.height}`, frameP10: q(ms, 0.1), frameMedian: q(ms, 0.5), frameP95: q(ms, 0.95), cpuMedian: q(cpu, 0.5), cpuP95: q(cpu, 0.95), calls: e.renderer.info.render.calls, triangles: e.renderer.info.render.triangles, gpu: gl.getParameter(x.UNMASKED_RENDERER_WEBGL) };
  }, { crowdOnly: process.argv.includes('--crowd-only'), hour, at: process.argv.find((a) => a.startsWith('--at='))?.slice(5).split(',').map(Number) })));
} finally { await browser.close(); await server.close(); }
