import type { Offer } from './explore/toys';
import { create } from 'zustand';
import { TapTempo, type Quantize } from './core/clock';
import { DROP_KEY, PLAY_KEYS, defaultKeyMap } from './core/keymap';
import type { Pose } from './core/flown';
import type { Item, KeyBinding, ShowDoc, StageId, Take } from './core/types';
import type { Lang } from './i18n';
import { loadLocal, newDoc, saveLocal } from './persist';
import { hasPass, loadSettings, saveSettings, type Settings } from './settings';
import { HOUSE, VENUES, type CameraId } from './stages';

export interface UiState {
  doc: ShowDoc;
  mode: 'walk' | 'play' | 'edit';
  intro: 'orbit' | 'dive' | 'done';
  tab: 'keys' | 'stage';
  lang: Lang;
  camera: CameraId;
  keyboard: boolean;
  sound: boolean;
  metronome: boolean;
  quantize: Quantize;
  fullStrobe: boolean;
  recording: boolean;
  opening: boolean;
  settings: Settings;
  /** The Escape menu and the world map. Only one is open at a time. */
  menu: boolean;
  map: boolean;
  /** Black while a door is being crossed. */
  fade: boolean;
  /** The light desk is close enough to sit down at. */
  nearDesk: boolean;
  /** Something else in reach while walking. */
  near: 'pass' | 'rope' | Offer | null;
  /** You carry the VIP pass. */
  pass: boolean;
  /** Shown once, after the first key press, until two keys have been held together. */
  mixHint: boolean;
  /** Mirrors of show state that the UI draws. */
  ambience: number;
  speed: number;
  intensity: number;
  /** How the hanging body of this stage is asked to hang. */
  flown: Pose;
  /** Parts of this stage's show that are switched off (`Venue.layers`). */
  layersOff: string[];
  editKey: string;
  selection: string[];
  symmetry: boolean;
  snap: boolean;
  gizmo: 'move' | 'rotate';
  notice: string | null;
  past: ShowDoc[];
  future: ShowDoc[];
}
const lang = ((): Lang => { try { return localStorage.getItem('beamkeys.lang') === 'pt' ? 'pt' : 'en'; } catch { return 'en'; } })();

const testing = typeof location !== 'undefined' && new URLSearchParams(location.search).has('test');
/** Fresh visitors land in the Festival Isles on foot; test runs start at the festival light desk. */
function loadInitial(): ShowDoc {
  const d = loadLocal();
  if (testing) return !d ? newDoc('festival') : VENUES[d.stage.id].place ? { ...d, stage: VENUES.festival.build() } : d;
  return !d ? newDoc('town') : d;
}
const initialDoc = loadInitial();
const initialWalk = !testing && !!VENUES[initialDoc.stage.id].place;

export const useUi = create<UiState>(() => ({
  doc: initialDoc, settings: loadSettings(), menu: false, map: false, fade: false, nearDesk: false, near: null, pass: hasPass(), mode: initialWalk ? 'walk' : 'play', intro: initialWalk ? 'orbit' : 'done', tab: 'keys', lang, camera: 'crowd', keyboard: true, sound: false, metronome: false, quantize: 'off', fullStrobe: false, recording: false, opening: !initialWalk, mixHint: false,
  ambience: HOUSE[initialDoc.stage.id], speed: 1, intensity: 1, flown: 'auto', layersOff: [], editKey: 'KeyQ', selection: [], symmetry: true, snap: true, gizmo: 'move', notice: null, past: [], future: [],
}));
export const ui = useUi.getState;
export const setUi = useUi.setState;
export function setSettings(p: Partial<Settings>) { const settings = { ...ui().settings, ...p }; saveSettings(settings); setUi({ settings }); }

let lastEdit = { label: '', at: 0 };
/**
 * Every change to the document goes through here: it adds one undo step and is saved. Changes with the
 * same label within a second (dragging a slider) count as one step.
 */
export function edit(label: string, change: (d: ShowDoc) => ShowDoc) {
  const s = ui(), doc = change(s.doc), now = performance.now(), merge = label === lastEdit.label && now - lastEdit.at < 1000 && s.past.length > 0;
  // Still the same gesture, even if this step of it moved nothing.
  if (doc === s.doc) { if (label === lastEdit.label) lastEdit.at = now; return; }
  lastEdit = { label, at: now };
  setUi({ doc, past: merge ? s.past : [...s.past.slice(-79), s.doc], future: [] });
}
export const endGesture = () => { lastEdit = { label: '', at: 0 }; };
const keep = (sel: string[], d: ShowDoc) => { const ids = new Set(d.stage.items.map((i) => i.id)); return sel.filter((i) => ids.has(i)); };
export function undo() { const s = ui(), doc = s.past.at(-1); if (doc) { endGesture(); setUi({ doc, past: s.past.slice(0, -1), future: [s.doc, ...s.future], selection: keep(s.selection, doc) }); } }
export function redo() { const s = ui(), doc = s.future[0]; if (doc) { endGesture(); setUi({ doc, past: [...s.past, s.doc], future: s.future.slice(1), selection: keep(s.selection, doc) }); } }

/** With snapping on, most steps of a drag give the position the item already has: those are no change at all. */
const same = (a: Item[], b: Item[]) => a.length === b.length && a.every((x, i) => x === b[i] || JSON.stringify(x) === JSON.stringify(b[i]));
export const setItems = (label: string, f: (items: Item[]) => Item[]) => edit(label, (d) => { const items = f(d.stage.items); return same(items, d.stage.items) ? d : { ...d, stage: { ...d.stage, items } }; });
export const setBinding = (label: string, code: string, f: (b: KeyBinding) => KeyBinding) => edit(label, (d) => ({ ...d, keys: { ...d.keys, [code]: f(d.keys[code] ?? { layers: [] }) } }));
export const swapKeys = (a: string, b: string) => { if (a !== b && PLAY_KEYS.includes(a) && PLAY_KEYS.includes(b)) edit(`swap ${a}${b}`, (d) => ({ ...d, keys: { ...d.keys, [a]: d.keys[b], [b]: d.keys[a] } })); };
export const resetKeys = () => edit('reset keys', (d) => ({ ...d, keys: defaultKeyMap() }));
export const setBpm = (bpm: number) => edit('bpm', (d) => ({ ...d, bpm: Math.round(Math.min(200, Math.max(60, bpm))) }));
export const addTake = (t: Take) => edit(`take ${t.id}`, (d) => ({ ...d, takes: [...d.takes, t] }));
export const setTakes = (label: string, f: (t: Take[]) => Take[]) => edit(label, (d) => ({ ...d, takes: f(d.takes) }));
/** Each venue's own edits survive switching to another venue and back during a session. */
const visited = new Map<StageId, ShowDoc['stage']>();
export function goVenue(id: StageId) { const d = ui().doc; if (id === d.stage.id) return; visited.set(d.stage.id, d.stage); setUi({ selection: [] }); edit(`venue ${id}`, (x) => ({ ...x, stage: visited.get(id) ?? VENUES[id].build() })); }
/** Walking through a door is not an edit: it adds no undo step, and undo never pulls you back through one. */
export function walkTo(id: StageId) { const s = ui(), d = s.doc; visited.set(d.stage.id, d.stage); setUi({ selection: [], past: [], future: [], doc: { ...d, stage: visited.get(id) ?? VENUES[id].build() } }); }
export const resetStage = () => { setUi({ selection: [] }); edit('reset stage', (d) => ({ ...d, stage: VENUES[d.stage.id].build() })); };
const tapper = new TapTempo();
/** Uses the time of the press itself, so a busy computer does not bend the tempo. */
export const tap = (at: number) => { const b = tapper.tap(at / 1000); if (b) setBpm(b); };
export const isPlayable = (code: string) => PLAY_KEYS.includes(code) || code === DROP_KEY;

let timer = 0;
export function startAutosave(onFail: () => void) {
  useUi.subscribe((s, p) => { if (s.doc !== p.doc) { clearTimeout(timer); timer = window.setTimeout(() => { if (!saveLocal(ui().doc)) onFail(); }, 400); } if (s.lang !== p.lang) try { localStorage.setItem('beamkeys.lang', s.lang); } catch { /* private mode */ } });
  addEventListener('pagehide', () => saveLocal(ui().doc));
}
