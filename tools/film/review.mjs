import { pipeline } from 'node:stream/promises';
import { createServer } from 'node:http';
import { readFile, open, writeFile, rename, unlink } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const [name, flag, value, ...extra] = process.argv.slice(2);
const port = Number(value ?? 4195);
if (!name || !/^[\w-]+$/.test(name) || extra.length ||
    (flag !== undefined && (flag !== '--port' || !/^\d+$/.test(value))) ||
    !Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('Uso: node tools/film/review.mjs teaser [--port 4195]');
  process.exit(1);
}

const root = fileURLToPath(new URL('../../', import.meta.url));
const dir = resolve(root, '.tmp/film', name);
const manifest = resolve(dir, name + '-shots.json');
const notes = resolve(dir, 'notes.json');
const page = new URL('./review.html', import.meta.url);
const limit = 200_000;
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const valid = data => object(data) && Object.entries(data).every(([key, n]) =>
  object(n) && Number.isFinite(n.beat) && key === String(n.beat) &&
  Number.isInteger(n.i) && n.i >= 0 && typeof n.id === 'string' &&
  ['', 'fica', 'muda'].includes(n.verdict) && typeof n.note === 'string' &&
  Number.isFinite(n.at) && n.at >= 0);

async function save(req, res) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
    return res.writeHead(415).end();
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size >= limit) return res.writeHead(413).end();
    chunks.push(chunk);
  }
  let data;
  try {
    data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    return res.writeHead(400).end();
  }
  if (!valid(data)) return res.writeHead(400).end();
  const tmp = notes + '.' + randomUUID();
  try {
    await writeFile(tmp, JSON.stringify(data), { flag: 'wx' });
    await rename(tmp, notes);
  } finally {
    await unlink(tmp).catch(() => {});
  }
  res.writeHead(204).end();
}

async function video(req, res) {
  const { file } = JSON.parse(await readFile(manifest, 'utf8'));
  const path = resolve(root, file);
  if (!path.startsWith(dir + sep) || !path.endsWith('.mp4')) return res.writeHead(403).end();
  const handle = await open(path);
  try {
    const { size } = await handle.stat();
    const range = req.headers.range;
    let start = 0, end = size - 1;
    res.setHeader('Accept-Ranges', 'bytes');
    if (range !== undefined) {
      const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
      if (match) {
        start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
        if (match[1] && match[2]) end = Math.min(end, Number(match[2]));
      }
      if (!match || start > end)
        return res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end();
      res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
      res.statusCode = 206;
    }
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Length', end - start + 1);
    if (req.method === 'HEAD' || !size || res.destroyed) return res.end();
    await pipeline(handle.createReadStream({ start, end }), res);
  } finally {
    await handle.close();
  }
}

createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(req.headers.host ?? ''))
    return res.writeHead(403).end();
  try {
    if (req.method === 'POST' && req.url === '/notes') return await save(req, res);
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
    if (req.url === '/video') return await video(req, res);
    if (req.url === '/') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.end(await readFile(page));
    }
    if (req.url !== '/notes' && req.url !== '/shots.json') return res.writeHead(404).end();
    res.setHeader('Content-Type', 'application/json');
    res.end(await readFile(req.url === '/notes' ? notes : manifest));
  } catch (err) {
    if (err.code === 'ENOENT' && req.url === '/notes' && req.method !== 'POST') return res.end('{}');
    if (res.destroyed || res.headersSent) return;
    console.error(err.message);
    res.writeHead(err.code === 'ENOENT' ? 404 : 500).end();
  }
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`));
