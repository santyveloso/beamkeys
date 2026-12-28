/** What the player prefers on this computer. Kept apart from the show, so an exported show never carries it. */
import { TIMES, type TimeOfDay } from './core/daytime';
export type Graphics = 'low' | 'medium' | 'high';
export type Resolution = 'auto' | '720' | '1080' | '1440' | '2160';
export interface Settings {
  /** Runs by itself, or stays at one hour. */
  time: TimeOfDay;
  /** 0..1 */
  volume: number;
  resolution: Resolution;
  graphics: Graphics;
  /** 1 = the crowd each venue was designed with. */
  crowd: number;
  /** 1 = the smoke each venue was designed with. */
  smoke: number;
  /** How far the head turns for the same movement of the mouse. */
  look: number;
}
export const DEFAULTS: Settings = { time: 'auto', volume: 0.5, resolution: 'auto', graphics: 'medium', crowd: 1, smoke: 1, look: 1 };
const KEY = 'beamkeys.settings.v1';
const between = (v: unknown, lo: number, hi: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);
const one = <T extends string>(v: unknown, of: readonly T[], or: T) => (of.includes(v as T) ? (v as T) : or);

/** Anything can be in storage: every value is checked before it reaches the graphics chip. */
export function cleanSettings(raw: unknown): Settings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    volume: between(s.volume, 0, 1, DEFAULTS.volume), crowd: between(s.crowd, 0, 1.5, DEFAULTS.crowd), smoke: between(s.smoke, 0.25, 2, DEFAULTS.smoke), look: between(s.look, 0.3, 2.5, DEFAULTS.look),
    time: one(s.time, TIMES, DEFAULTS.time), resolution: one(s.resolution, ['auto', '720', '1080', '1440', '2160'], DEFAULTS.resolution), graphics: one(s.graphics, ['low', 'medium', 'high'], DEFAULTS.graphics),
  };
}
export function loadSettings(): Settings { try { return cleanSettings(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return { ...DEFAULTS }; } }
export function saveSettings(s: Settings) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } }
const PASS = 'beamkeys.pass';
export function hasPass(): boolean { try { return localStorage.getItem(PASS) === '1'; } catch { return false; } }
export function savePass() { try { localStorage.setItem(PASS, '1'); } catch { /* private mode */ } }
/** Pixels to draw. "auto" starts at 1440p and moves by itself. */
export const pixelsFor = (r: Resolution) => { const h = r === 'auto' ? 1440 : Number(r); return Math.round((h * h * 16) / 9); };
