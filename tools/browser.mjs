// Muted, invisible Chrome with the real GPU. Used by every test script.
/** Only for measurements: draws as fast as it can, which takes the whole graphics chip. */
export const UNCAPPED = ['--disable-gpu-vsync', '--disable-frame-rate-limit'];
import { basename } from 'node:path';
import puppeteer from 'puppeteer-core';
import { turn } from './turn.mjs';
// Before the script builds or opens a port. The tools that measure get the computer to themselves.
await turn(/^(perf|fps|ab|ablation|bench)\b/.test(basename(process.argv[1] ?? '')));
export const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export function launch(extra = []) {
  return puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 600000,
    args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--no-first-run', ...extra] });
}
/** Travels as the app does. The place only changes inside the app's own frames, so a few of those have to run; stops if it did not arrive. */
export async function arrive(page, id, walk = false) {
  await page.evaluate((id, walk) => { const { ctl } = window.beamkeysTest; cancelAnimationFrame(ctl.raf); if (walk) ctl.explore(); if (ctl.show.doc.stage.id !== id) ctl.visit(id); }, id, walk);
  await new Promise((r) => setTimeout(r, 700));
  const at = await page.evaluate(async () => { const { ctl } = window.beamkeysTest; let t = performance.now(); const go = () => { for (let i = 0; i < 40; i++) { cancelAnimationFrame(ctl.raf); ctl.frame((t += 1000 / 60)); cancelAnimationFrame(ctl.raf); } }; go(); await ctl.show.secrets?.ready; await new Promise((r) => setTimeout(r, 100)); go(); return ctl.show.engine.venue.id; });
  if (at !== id) throw Error(`wanted ${id}, still in ${at}`);
}
