/**
 * One take of the game in one command, filmed frame by frame, always muted and out of sight. Run it through film.mjs.
 *
 *   node tools/film.mjs festival crowd --keys C                 stage, angle, keys
 *   node tools/film.mjs cogumelo                                a saved take (tools/takes.json); any option below changes it
 *   node tools/film.mjs festival side --keys "V@1-3 C@2" --secs 5 --sound
 *   node tools/film.mjs town "wide => drone" --hour 19 --zoom 1-1.6
 *   node tools/film.mjs chama --before main                     before (that commit) and after (the files as they are), side by side
 *   node tools/film.mjs list                                    saved takes and stages
 *
 * Angle: crowd (or publico), drone, side (lado), close (perto), wide (longe), stage (palco); a view of tools/views.json; or anywhere,
 * in the words of cam.mjs: "dj right 6 up 5 > crowd". `a => b` moves from one to the other.
 * Keys: letter@down-up in seconds of the game, also SPACE and DARK. "C" alone is a tap after one second. A time below zero is before the take.
 * --secs 4   length of the video   --fps 60   --slow 4   four times slower   --zoom 2 or 1-2   --blur 4   pictures blended into each one
 * --sound    the game's own sound   --hour 21   --amb 3   --size 1280x720   --out .tmp/x.mp4   --save name   keeps the take for next time
 *
 * The full guide, with recipes and what to do when something goes wrong: docs/CAMERA.md.
 * It prints two lines and leaves a sheet of nine small pictures next to the video. Look at the sheet, not at frames.
 */
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { launch } from './browser.mjs';

const TOOLS = dirname(fileURLToPath(import.meta.url)), ROOT = dirname(TOOLS), TAKES = join(TOOLS, 'takes.json'), saved = JSON.parse(readFileSync(TAKES, 'utf8')), views = JSON.parse(readFileSync(join(TOOLS, 'views.json'), 'utf8'));
const fail = (m) => { console.error(m); process.exit(1); };
const FLAGS = ['sound'], NUMBERS = ['secs', 'fps', 'slow', 'blur', 'hour', 'amb', 'bpm'], TEXT = ['keys', 'zoom', 'size', 'out', 'save', 'before', 'view'];
const words = [], opt = {}, argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) { words.push(argv[i]); continue; }
  const k = argv[i].slice(2); if (FLAGS.includes(k)) { opt[k] = true; continue; }
  const v = argv[++i]; if (v === undefined || !(NUMBERS.includes(k) || TEXT.includes(k))) fail(`I do not know --${k}, or it needs a value. The options are at the top of tools/take.mjs.`);
  opt[k] = NUMBERS.includes(k) ? Number(v) : v; if (Number.isNaN(opt[k])) fail(`--${k} needs a number, not "${v}".`);
}
const stages = [...readFileSync(join(ROOT, 'src/stages/index.ts'), 'utf8').matchAll(/from '\.\/(\w+)'/g)].map((m) => m[1]).filter((s) => existsSync(join(ROOT, 'src/stages', s + '.ts')) && new RegExp(`id: '${s}'`).test(readFileSync(join(ROOT, 'src/stages', s + '.ts'), 'utf8')));
if (words[0] === 'list') { for (const [n, t] of Object.entries(saved)) console.log(`${n}: ${t.about ?? `${t.stage}, ${t.view}`}`); console.log('stages:', stages.join(' ')); process.exit(0); }
const old = saved[words[0]]; if (!old && !stages.includes(words[0])) fail(`No take or stage called "${words[0]}". Takes: ${Object.keys(saved).join(', ')}. Stages: ${stages.join(', ')}.`);
const { save, before, out: file, ...changes } = opt, { about, ...base } = old ?? { stage: words[0] }, t = { view: 'crowd', keys: '', ...base, ...(words[1] ? { view: words[1] } : {}), ...changes };
if (save && (stages.includes(save) || !/^[\w-]+$/.test(save) || save === 'list')) fail(`"${save}" cannot be the name of a take.`);

const NAMES = { publico: 'crowd', 'público': 'crowd', lado: 'side', perto: 'close', longe: 'wide', palco: 'stage' }, READY = ['crowd', 'wide', 'drone', 'stage', 'side', 'close'];
const view = (v) => { v = v.trim(); v = NAMES[v] ?? v; const s = views[t.stage]?.[v] ?? v; if (!READY.includes(s) && !s.includes('>')) fail(`No angle called "${v}". There are: ${READY.join(', ')}${views[t.stage] ? ', ' + Object.keys(views[t.stage]).join(', ') : ''}, or words like "dj up 3 > crowd".`); return s; };
const keys = t.keys.split(/[\s,]+/).filter(Boolean).map((k) => { const m = /^([A-Z]|SPACE|DARK)(?:@(-?[\d.]+)(?:-([\d.]+))?)?$/i.exec(k); if (!m) fail(`I do not understand the key "${k}". Write C, C@2 or C@2-3.5.`); const on = Number(m[2] ?? 1); return [on, m[3] === undefined ? on + 0.12 : Number(m[3]), m[1].toUpperCase()]; });
const slow = t.slow ?? 1, fps = t.fps ?? 60, secs = t.secs ?? 4, from = t.from ?? 0, [w, h] = (t.size ?? '1280x720').split('x').map(Number), zoom = String(t.zoom ?? 1).split('-').map(Number);
const okay = { slow: slow >= 0.25, fps: fps >= 1 && fps <= 120, secs: secs > 0 && secs <= 120, size: w >= 160 && h >= 90 && w % 2 === 0 && h % 2 === 0, zoom: zoom.length < 3 && zoom.every((z) => z > 0) };
for (const k in okay) if (!okay[k]) fail(`--${k} "${t[k]}" cannot be filmed.`);
const o = { ...t, views: t.view.split('=>').map(view), keys: keys.map(([a, b, k]) => [a - from, b - from, k]), slow, fps, zoom: [zoom[0], zoom[1] ?? zoom[0]], blur: Math.max(1, Math.round(t.blur ?? (fps < 48 ? 4 : 2))), frames: Math.round(secs * fps) };
o.fine = !!o.only || (slow >= 2 && keys.some((k) => k[2] === 'C' || k[2] === 'SPACE'));
for (const [on, , k] of o.keys) if (on >= secs / slow) console.log(`note: ${k} goes down at ${(on + from).toFixed(2)}s, but the take shows only ${(secs / slow).toFixed(2)}s of the game`);
const out = resolve(file ?? join(ROOT, '.tmp', `film-${words[0]}${before ? '-before-after' : ''}.mp4`)), stem = out.replace(/\.\w+$/, ''); mkdirSync(dirname(out), { recursive: true });
const run = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a], { stdio: ['ignore', 'ignore', 'inherit'] }), began = Date.now();

/** The files of another commit, in a folder of their own, kept for the next comparison. */
function at(ref) {
  let sha; try { sha = execFileSync('git', ['rev-parse', '--verify', '--short=12', `${ref}^{commit}`], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { fail(`No commit called "${ref}".`); }
  const dir = join(ROOT, '.tmp', 'before-' + sha); if (existsSync(dir)) return dir;
  const half = `${dir}.${process.pid}`; mkdirSync(half, { recursive: true });
  const tar = execFileSync('git', ['archive', sha, 'src', 'public', 'lab.html', 'package.json', 'tsconfig.json', ...(existsSync(join(ROOT, 'vite.config.ts')) ? ['vite.config.ts'] : [])], { cwd: ROOT, maxBuffer: 2 ** 30 });
  execFileSync('tar', ['-x', '-C', half], { input: tar }); symlinkSync(join(ROOT, 'node_modules'), join(half, 'node_modules')); renameSync(half, dir); return dir;
}
/** Films the take with the game in `root`. */
async function shoot(browser, root, to, label, sound) {
  const server = await createServer({ root, cacheDir: join(root, '.tmp/vite-film'), server: { port: 5240, host: '127.0.0.1', hmr: false, watch: null, fs: { strict: false } }, logLevel: 'error' }); await server.listen();
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'fast', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', to], { stdio: ['pipe', 'inherit', 'inherit'] }), closed = once(ff, 'close'); ff.stdin.on('error', () => {});
  try {
    const page = await browser.newPage(), seen = new Set(); await page.setViewport({ width: 800, height: 450 });
    page.on('pageerror', (x) => console.log('pageerror', x.message.slice(0, 600))); page.on('console', (m) => { const s = m.text(); if (m.type() === 'error' && !s.includes('404') && !seen.has(s)) { seen.add(s); console.log('error', s.slice(0, 600)); } });
    // The same dice every time, so two takes differ only in what was changed.
    await page.evaluateOnNewDocument(() => { let s = 1; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; });
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/lab.html?stage=${t.stage}&w=${w}&h=${h}`); await page.waitForFunction('window.lab', { timeout: 60000 });
    for (const f of ['aim.js', 'take-page.js']) await page.addScriptTag({ path: join(TOOLS, f) });
    await page.evaluate((o) => window.take.ready(o), { ...o, label, sound });
    for (let i = 0; i < o.frames; i += 12) for (const d of await page.evaluate((i, j) => window.take.shoot(i, j), i, Math.min(o.frames, i + 12))) if (!ff.stdin.write(Buffer.from(d, 'base64'))) await once(ff.stdin, 'drain');
    const s = sound ? await page.evaluate(() => window.take.sound()) : null; await page.close(); return s;
  } finally { ff.stdin.end(); const [bad] = await closed; await server.close(); if (bad) throw new Error('ffmpeg could not write the video'); }
}

const browser = await launch(['--hide-scrollbars']);
try {
  const parts = [`${stem}.part-a.mp4`, `${stem}.part-b.mp4`, `${stem}.part.pcm`], sound = !!t.sound; let s;
  if (before) { const then = at(before); await shoot(browser, then, parts[0], `Antes`, false); s = await shoot(browser, ROOT, parts[1], 'Depois', sound); } else s = await shoot(browser, ROOT, parts[0], '', sound);
  if (s) writeFileSync(parts[2], Buffer.from(s.pcm, 'base64'));
  // Slow motion slows the sound with the picture, and so it gets deeper, like a tape.
  const hear = s ? ['-f', 's16le', '-ar', String(Math.round(48000 / slow)), '-ac', '2', '-i', parts[2]] : [], voice = s ? ['-ar', '48000', '-c:a', 'aac', '-b:a', '192k'] : ['-an'];
  if (before) run('-i', parts[0], '-i', parts[1], ...hear, '-filter_complex', '[0:v][1:v]hstack[v]', '-map', '[v]', ...(s ? ['-map', '2:a'] : []), '-c:v', 'libx264', '-preset', 'fast', '-crf', '17', '-pix_fmt', 'yuv420p', ...voice, '-movflags', '+faststart', out);
  else run('-i', parts[0], ...hear, '-c:v', 'copy', ...voice, '-movflags', '+faststart', out);
  for (const f of parts) if (existsSync(f)) execFileSync('unlink', [f]);
  const n = before ? 6 : 9; run('-i', out, '-vf', `select='lt(mod(n*${n},${o.frames}),${n})',scale=${before ? 640 : 320}:-2,tile=${before ? '2x3' : '3x3'}`, '-frames:v', '1', '-fps_mode', 'passthrough', '-q:v', '3', `${stem}.jpg`);
  if (save) { const keep = { ...(save === words[0] && about ? { about } : {}), ...t }; writeFileSync(TAKES, '{\n' + Object.entries({ ...saved, [save]: keep }).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n}\n'); }
  console.log(`${out}  ${secs}s ${fps}fps ${before ? w * 2 : w}x${h}${slow === 1 ? '' : ` slow ${slow}x`}${s ? `  sound: ${s.heard} shots, peak ${s.peak}` : ''}  (${((Date.now() - began) / 1000).toFixed(0)}s to film)`);
  console.log(`${stem}.jpg  ${n} pictures, one every ${(secs / n).toFixed(2)}s`);
} finally { await browser.close(); }
