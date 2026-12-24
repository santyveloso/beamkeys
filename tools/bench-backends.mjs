import { createServer } from 'vite';
import { UNCAPPED, launch } from './browser.mjs';
const server = await createServer({ server: { port: 5199, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const browser = await launch(UNCAPPED);
try {
  for (const b of ['glsl', 'tsl-webgl', 'webgpu', 'glsl', 'tsl-webgl', 'webgpu']) {
    const page = await browser.newPage();
    await page.setViewport({ width: 2560, height: 1440 });
    page.on('pageerror', (e) => console.log('pageerror', e.message));
    page.on('console', (m) => ['error', 'warn'].includes(m.type()) && console.log(b, m.text().slice(0, 500)));
    await page.goto(`http://127.0.0.1:5199/prototipos/bench.html?b=${b}`);
    await page.waitForFunction('window.__result', { timeout: 120000 });
    console.log(JSON.stringify(await page.evaluate('window.__result')));
    await page.screenshot({ path: `.tmp/proto-${b}.png` });
    await page.close();
  }
} finally { await browser.close(); await server.close(); }
