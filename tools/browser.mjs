// Muted, invisible Chrome with the real GPU. Used by every test script.
/** Only for measurements: draws as fast as it can, which takes the whole graphics chip. */
export const UNCAPPED = ['--disable-gpu-vsync', '--disable-frame-rate-limit'];
import puppeteer from 'puppeteer-core';
export const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export function launch(extra = []) {
  return puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 600000,
    args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--no-first-run', ...extra] });
}
