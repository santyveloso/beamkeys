/**
 * Films a take shot by shot. Every shot is kept in a file of its own and only drawn again when something in it changed.
 *
 *   node tools/film/film.mjs teaser                a quick draft, put together and checked
 *   node tools/film/film.mjs teaser --final        full quality: a ProRes master and a light copy
 *   node tools/film/film.mjs teaser --plan         what would be drawn, without drawing
 *   node tools/film/film.mjs teaser --sheet        one picture of every shot, on one page
 *   node tools/film/film.mjs teaser --at 9,45      single pictures at those beats, full quality
 *
 * Options: --size 3840x1608  --n 256 (most exposures a picture may get)  --only 4,7 (shots, from 0)  --out folder/
 */
import { spawn, spawnSync } from 'node:child_process'; import { createHash } from 'node:crypto'; import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs'; import { join, resolve } from 'node:path';
import { check } from './check.mjs';
const args = process.argv.slice(2), opt = {}; for (let i = args.length - 1; i >= 0; i--) if (args[i].startsWith('--')) { const v = args[i + 1]; if (v === undefined || v.startsWith('--')) { opt[args[i].slice(2)] = true; args.splice(i, 1); } else { opt[args[i].slice(2)] = v; args.splice(i, 2); } }
const name = args[0], { default: take } = await import(`../takes/${name}.mjs`), full = opt.final || opt.at, fps = 24;
const [W, H] = (opt.size ?? (full ? '1920x804' : '960x402')).split('x').map(Number), most = +(opt.n ?? (full ? 256 : 10)), shutter = take.shutter ?? 0.5, total = Math.round((take.beats * 60 * fps) / take.bpm);
const home = `.tmp/film/${name}/`, out = opt.out ?? home; mkdirSync(home, { recursive: true }); mkdirSync(out, { recursive: true });
const frameOf = (b) => Math.ceil((b * 60 * fps) / take.bpm - 1e-6), beatOf = (f) => (f * take.bpm) / 60 / fps;
const shots = take.shots.map((x, i) => ({ i, a: frameOf(x.from), z: i + 1 < take.shots.length ? frameOf(take.shots[i + 1].from) : total, beat: x.from, name: x.name ?? '' }));

// What a shot is made of: the engine, the film as a whole, and everything that moves while the shot is on. Read before the page snaps its cuts.
const sources = createHash('sha256'), walk = (d) => { for (const f of readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const p = join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(ts|js|glsl|html)$/.test(f.name)) sources.update(p).update(readFileSync(p)); else sources.update(p + statSync(p).size); } };
walk('src'); sources.update(readFileSync('lab.html')).update(readFileSync('tools/oner-page.js')); const engine = sources.digest('hex');
const ramp = (keys, b) => { let i = 0; while (i < keys.length && keys[i][0] <= b) i++; if (!i) return keys[0][1]; if (i === keys.length) return keys[i - 1][1]; const [p, q] = [keys[i - 1], keys[i]]; return p[1] + ((q[1] - p[1]) * (b - p[0])) / (q[0] - p[0]); };
const { shots: list, lamps, faders, palette, beats, out: _, sound, ...whole } = take, short = (x) => JSON.stringify(x, (k, v) => (typeof v === 'number' ? +v.toFixed(7) : typeof v === 'function' ? String(v) : v));
for (const s of shots) {
  const x = list[s.i], h = createHash('sha256').update(engine).update(short([whole, W, H, most, s.a, s.z, { ...x, lamps: 0, name: 0 }])), light = x.lamps ?? lamps;
  for (let f = s.a; f < s.z; f++) { const b = beatOf(f + 0.25); h.update(short([Object.values(faders).map((k) => ramp(k, b)), palette.filter(([at]) => at <= b || at === 0).at(-1)[1]])); if (light) for (const r of ['front', 'rear', 'topFront', 'topRear']) for (let k = 0; k < 22; k++) h.update(short(light(r, (k + 0.5) / 22, b))); }
  s.file = `${home}${h.digest('hex').slice(0, 16)}-${W}.mov`; s.kept = existsSync(s.file);
}
const only = opt.only ? String(opt.only).split(',').map(Number) : null, todo = shots.filter((s) => !s.kept && (!only || only.includes(s.i)));
console.log(`${shots.length} shots, ${total} pictures; to draw: ${todo.length} shots, ${todo.reduce((n, s) => n + s.z - s.a, 0)} pictures${todo.length && todo.length < shots.length ? ' (' + todo.map((s) => s.i).join(',') + ')' : ''}`);
if (opt.plan) process.exit(0);

const run = (a) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a], { stdio: ['ignore', 'inherit', 'inherit'] }); if (r.status) throw Error('ffmpeg failed'); };
const raw = ['-f', 'rawvideo', '-pix_fmt', 'rgb48le', '-s', `${W}x${H}`, '-r', String(fps), '-i', '-'], bt709 = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'], matrix = 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int';
let near = null;
if (todo.length || opt.at || opt.sheet) {
  const { createServer } = await import('vite'), { launch } = await import('../browser.mjs'), { WebSocketServer } = await import('ws'); let sink = null;
  // Pictures come out of the page as plain numbers, sixteen bits a colour, over a line of their own. Each is answered once it has been taken, so they never pile up.
  const line = new WebSocketServer({ port: 0, host: '127.0.0.1', maxPayload: 2 ** 28, perMessageDeflate: false }); await new Promise((r) => line.on('listening', r));
  line.on('connection', (c) => c.on('message', async (d) => { if (!sink.write(d)) await new Promise((r) => sink.once('drain', r)); c.send('ok'); }));
  const server = await createServer({ cacheDir: process.cwd() + '/.tmp/vite-film', server: { port: Number(process.env.PORT ?? 5190), host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' }); await server.listen();
  const browser = await launch(['--hide-scrollbars']);
  try {
    const page = await browser.newPage(); await page.setViewport({ width: 800, height: 450 }); page.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 900))); page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) console.log(m.text().slice(0, 1500)); });
    await page.goto(`http://127.0.0.1:${server.config.server.port}/lab.html?stage=${take.stage}&w=${W}&h=${H}`); await page.waitForFunction('window.lab', { timeout: 60000 });
    await page.evaluate(async (name) => { const [{ setup }, { defaultLayer }, { HANGS }] = await Promise.all([import('/tools/oner-page.js'), import('/src/core/keymap.ts'), import('/src/core/flown.ts')]), { default: take } = await import(`/tools/takes/${name}.mjs`); window.lab.layer = defaultLayer; window.lab.left = HANGS.left.slice(0, 3); window.take = setup(take); }, name); await page.evaluate((port) => new Promise((ok, no) => { const l = (window.line = new WebSocket(`ws://127.0.0.1:${port}`)); l.owed = 0; l.onopen = ok; l.onerror = no; l.onmessage = () => { l.owed--; l.wake?.(); }; }), line.address().port);
    near = await page.evaluate((beats) => { const all = []; for (let b = 0; b <= beats; b += 0.125) all.push({ b, ...window.take.room(b) }); return all; }, take.beats); writeFileSync(home + 'near.json', JSON.stringify(near));
    const draw = (a, z) => page.evaluate(async (a, z, fps, most, open) => {
      const l = window.line, until = async (n) => { while (l.owed > n) await new Promise((r) => { l.wake = r; }); }; let sum = 0;
      for (let i = a; i < z; i++) { const n = window.take.need(i, fps, open, most); sum += n; l.send(window.take.picture(i, fps, n, open)); l.owed++; await until(1); } await until(0); return sum;
    }, a, z, fps, most, shutter);
    // Half a second runs unseen before every shot, so that a shot drawn alone is the shot drawn in line.
    const settle = (f) => page.evaluate((a, z, fps) => window.take.settle(a, z, fps), Math.max(0, f - 12), f, fps);
    const began = Date.now(); let done = 0, exposures = 0; const all = todo.reduce((n, s) => n + s.z - s.a, 0);
    if (opt.at || opt.sheet) {
      const at = opt.at ? String(opt.at).split(',').map((b) => frameOf(+b)) : shots.map((s) => Math.floor(s.a + (s.z - s.a) * 0.6)), files = [];
      for (const [k, f] of at.entries()) { const file = `${out}still-${String(k).padStart(2, '0')}.png`; const ff = spawn('ffmpeg', ['-v', 'error', '-y', ...raw, '-frames:v', '1', '-pix_fmt', 'rgb24', file], { stdio: ['pipe', 'inherit', 'inherit'] }); sink = ff.stdin; await settle(f); await draw(f, f + 1); ff.stdin.end(); await new Promise((r) => ff.on('close', r)); files.push(file); }
      if (opt.sheet) {
        const tab = await browser.newPage(); await tab.setViewport({ width: 1920, height: 1080 });
        await tab.setContent(`<style>body{margin:0;background:#111;color:#ddd;font:500 22px system-ui;padding:16px;display:grid;grid-template-columns:repeat(4,1fr);gap:16px}img{width:100%;display:block}figcaption{padding:8px 2px}figure{margin:0}</style>` + files.map((p, k) => `<figure><img src="data:image/png;base64,${readFileSync(p).toString('base64')}"><figcaption>${shots[k].i} ${shots[k].name || 'beat ' + shots[k].beat}</figcaption></figure>`).join(''));
        await tab.screenshot({ path: `${out}sheet.jpg`, type: 'jpeg', quality: 88, fullPage: true }); console.log(`${out}sheet.jpg`);
      }
    } else for (const s of todo) {
      const part = s.file.replace('.mov', '.part.mov'), ff = spawn('ffmpeg', ['-v', 'error', '-y', ...raw, '-vf', matrix, '-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuv444p10le', ...bt709, part], { stdio: ['pipe', 'inherit', 'inherit'] }); sink = ff.stdin; await settle(s.a);
      exposures += await draw(s.a, s.z); done += s.z - s.a;
      ff.stdin.end(); if (await new Promise((r) => ff.on('close', r))) throw Error('ffmpeg failed'); renameSync(part, s.file); s.kept = true; const t = (Date.now() - began) / 1000; console.log(`shot ${s.i} · ${done} of ${all} pictures · ${t.toFixed(0)} s, about ${((t / done) * (all - done)).toFixed(0)} s left · ${(exposures / done).toFixed(0)} exposures a picture`);
    }
  } finally { await browser.close(); line.close(); await server.close(); }
}
if (!opt.at && !opt.sheet && !only) {
  // Put together. `take.out`: { lead: black pictures first, sound: file, fade: [second, seconds] }.
  const o = take.out ?? {}, lead = o.lead ?? 0, joined = `${home}joined-${W}.mov`, items = `${home}joined.txt`; writeFileSync(items, shots.map((s) => `file '${resolve(s.file)}'`).join('\n')); run(['-f', 'concat', '-safe', '0', '-i', items, '-c', 'copy', joined]);
  const look = [lead && `tpad=start=${lead}:start_mode=add:color=black`, o.fade && `fade=t=out:st=${o.fade[0]}:d=${o.fade[1]}`].filter(Boolean).join(',') || 'null', audio = o.sound && existsSync(o.sound) ? ['-i', o.sound] : [], light = (file, q) => run(['-i', joined, ...audio, '-vf', look, '-c:v', 'libx264', ...q, '-pix_fmt', 'yuv420p', ...bt709, ...(audio.length ? ['-c:a', 'aac', '-b:a', '256k', '-shortest'] : []), '-movflags', '+faststart', file]);
  const file = `${out}${full ? name : name + '-draft'}.mp4`; light(file, full ? ['-preset', 'fast', '-crf', '18', '-maxrate', '5200k', '-bufsize', '10400k'] : ['-preset', 'veryfast', '-crf', '23']);
  if (full) run(['-i', joined, ...audio, '-vf', look, '-c:v', 'prores_ks', '-profile:v', '3', '-pix_fmt', 'yuv422p10le', ...bt709, ...(audio.length ? ['-c:a', 'pcm_s16le', '-shortest'] : []), `${out}${name}-master.mov`]);
  await check(file, { fps, lead, bpm: take.bpm, shots, near: near ?? JSON.parse(readFileSync(home + 'near.json')) }); writeFileSync(`${out}${name}-shots.json`, JSON.stringify({ name, file, fps, lead, bpm: take.bpm, shots: shots.map(({ i, a, z, beat, name, file }) => ({ i, a, z, beat, name, id: file.split('/').at(-1).split('-')[0] })) })); console.log(file);
}
