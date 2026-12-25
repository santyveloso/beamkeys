/** Saving: one JSON document in the browser, and the same document as a file. Media files live in IndexedDB. */
import { ANIM_BY_ID } from './core/animations';
import { defaultKeyMap } from './core/keymap';
import { FIXTURE_KINDS, SFX_KINDS, type Item, type KeyMap, type Layer, type ShowDoc, type Stage, type Take } from './core/types';
import { STAGE_IDS, TRIAL, VENUES } from './stages';
import type { StageId } from './core/types';

const KEY = 'beamkeys.show.v1';
const KINDS = new Set<string>([...FIXTURE_KINDS, ...SFX_KINDS, 'truss', 'screen', 'deck', 'speaker', 'barrier', 'booth', 'leg', 'wall']);

export const newDoc = (id: StageId = 'festival'): ShowDoc => ({ version: 1, stage: VENUES[id].build(), keys: defaultKeyMap(), takes: [], bpm: 126 });

const num = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
const obj = (v: unknown): Record<string, unknown> | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const hex = (v: unknown) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : null);
const vec = (v: unknown, lo: number, hi: number): [number, number, number] | null => {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const n = v.map((x) => num(x, lo, hi));
  return n.includes(null) ? null : (n as [number, number, number]);
};

function readLayer(v: unknown): Layer | null {
  const o = obj(v);
  if (!o || typeof o.anim !== 'string' || !ANIM_BY_ID.has(o.anim)) return null;
  return { anim: o.anim, groups: Array.isArray(o.groups) ? o.groups.filter((g): g is string => typeof g === 'string').slice(0, 40) : [], speed: num(o.speed, 0.1, 8) ?? 1, size: num(o.size, 0.1, 4) ?? 1, color: hex(o.color), attack: num(o.attack, 0, 10) ?? 0.1, release: num(o.release, 0, 10) ?? 0.5 };
}
function readItem(v: unknown, used: Set<string>): Item | null {
  const o = obj(v);
  if (!o || typeof o.kind !== 'string' || !KINDS.has(o.kind) || typeof o.id !== 'string' || used.has(o.id)) return null;
  const p = vec(o.p, -400, 400), r = vec(o.r, -3600, 3600), s = vec(o.s, 0, 200);
  if (!p || !r || !s) return null;
  used.add(o.id);
  const it: Item = { id: o.id, kind: o.kind as Item['kind'], p, r, s, group: typeof o.group === 'string' ? o.group : o.kind };
  if (Array.isArray(o.aim)) { const a = num(o.aim[0], -3600, 3600), b = num(o.aim[1], -90, 90); if (a !== null && b !== null) it.aim = [a, b]; }
  if (typeof o.content === 'string') it.content = o.content;
  const c = hex(o.color);
  if (c) it.color = c;
  return it;
}

/** A copy saved before the built-in layout moved would leave its parts hanging in the air: the original pieces take their new places, copies made of them move along, and kinds of piece it never had are added. */
function catchUp(id: StageId, items: Item[], rev: number): Stage {
  const now = VENUES[id].build();
  if ((now.rev ?? 0) <= rev) return { id, items, ...(now.rev ? { rev: now.rev } : {}) };
  const own = new Map(now.items.map((i) => [i.id, i])), hung = VENUES[id].hung, was = items.find((i) => i.group === hung?.groups[0]), is = was && own.get(was.id), by = was && is ? is.p.map((v, k) => v - was.p[k]) : [0, 0, 0];
  const known = new Set(items.map((i) => i.group)), added = now.items.filter((i) => !known.has(i.group));
  return { id, rev: now.rev, items: [...items.map((i) => {
    const o = own.get(i.id);
    if (o && o.kind === i.kind) return { ...i, p: o.p, r: o.r, s: o.s, ...(o.aim ? { aim: o.aim } : {}) };
    return hung?.groups.includes(i.group) ? { ...i, p: i.p.map((v, k) => v + by[k]) as Item['p'] } : i;
  }), ...added] };
}

/** Accepts only what the app understands, so a damaged or edited file can never break it. */
export function parseDoc(raw: unknown): ShowDoc | null {
  const o = obj(raw), st = obj(o?.stage);
  if (!o || o.version !== 1 || !st || ![...STAGE_IDS, ...TRIAL].includes(st.id as StageId) || !Array.isArray(st.items)) return null;
  const used = new Set<string>(), items = st.items.slice(0, 1500).map((i) => readItem(i, used)).filter((i): i is Item => i !== null);
  const keys: KeyMap = defaultKeyMap(), ks = obj(o.keys);
  if (ks) for (const code of Object.keys(keys)) { const b = obj(ks[code]); if (b && Array.isArray(b.layers)) keys[code] = { layers: b.layers.slice(0, 8).map(readLayer).filter((l): l is Layer => l !== null) }; }
  const takes: Take[] = [];
  if (Array.isArray(o.takes)) for (const t of o.takes.slice(0, 16)) {
    const q = obj(t), length = num(q?.length, 1, 512);
    if (!q || typeof q.id !== 'string' || length === null || !Array.isArray(q.events)) continue;
    const events = q.events.slice(0, 4000).map(obj).filter((e) => e && typeof e.code === 'string' && typeof e.down === 'boolean' && num(e.at, 0, length) !== null).map((e) => ({ at: e!.at as number, code: e!.code as string, down: e!.down as boolean }));
    takes.push({ id: q.id, name: typeof q.name === 'string' ? q.name.slice(0, 40) : 'Loop', length, events, muted: q.muted === true });
  }
  return { version: 1, stage: catchUp(st.id as StageId, items, num(st.rev, 0, 999) ?? 0), keys, takes, bpm: num(o.bpm, 60, 200) ?? 126 };
}

export function loadLocal(): ShowDoc | null {
  try { const s = localStorage.getItem(KEY); return s ? parseDoc(JSON.parse(s)) : null; } catch { return null; }
}
export function saveLocal(doc: ShowDoc): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(doc)); return true; } catch { return false; }
}

// ---- Media ----
function db(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open('beamkeys', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('media');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
const request = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export const putMedia = async (key: string, b: Blob) => { await request((await db()).transaction('media', 'readwrite').objectStore('media').put(b, key)); };
export const getMedia = async (key: string) => (await request((await db()).transaction('media').objectStore('media').get(key))) as Blob | undefined;

const toDataUrl = (b: Blob) => new Promise<string>((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result as string); f.onerror = () => no(f.error); f.readAsDataURL(b); });
const mediaKeys = (d: ShowDoc) => [...new Set(d.stage.items.map((i) => i.content).filter((c): c is string => !!c?.startsWith('media:')))];

/** The exported file carries the pictures and videos too, so it opens on another computer. */
export async function exportFile(doc: ShowDoc): Promise<Blob> {
  const media: Record<string, string> = {};
  for (const k of mediaKeys(doc)) { const b = await getMedia(k); if (b) media[k] = await toDataUrl(b); }
  return new Blob([JSON.stringify({ app: 'beamkeys', ...doc, media })], { type: 'application/json' });
}
export async function importFile(file: Blob): Promise<ShowDoc | null> {
  try {
    const raw: unknown = JSON.parse(await file.text()), doc = parseDoc(raw), media = obj(obj(raw)?.media);
    if (doc && media) for (const k of mediaKeys(doc)) { const u = media[k]; if (typeof u === 'string' && /^data:(image|video)\//.test(u)) await putMedia(k, await (await fetch(u)).blob()); }
    return doc;
  } catch { return null; }
}
