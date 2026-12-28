/** The shape under the world: one key per place, one with nothing on it, and the plain keys around them. Pure numbers. */
import { PLAY_KEYS, AMBIENCE_KEYS, DROP_KEY, BLACKOUT_KEY, KEY_ROWS } from '../core/keymap';
import type { StageId } from '../core/types';
import { BARE, STAGE_IDS } from '../stages';
import { SPOTS } from '../atlas/land';

export type Rect = [x0: number, x1: number, z0: number, z1: number];
export const TOP: Rect = [-96, 96, -66, 66];
/** Keys of a keyboard come in odd sizes, so every place gets one that fits it. Together they cover the whole world. */
export const PLACE_KEYS: Record<StageId, Rect> = {
  bando: [-96, -65, -66, -32], helix: [-65, -28, -66, -32], festival: [-28, 20, -66, -32], dam: [20, 54, -66, -32], paperbark: [54, 96, -66, -17],
  shards: [-96, -28, -32, 1], club: [-28, 3, -32, -12], arena: [3, 35, -32, -12], loops: [35, 54, -32, 11],
  warehouse: [-28, -10, -12, 9], street: [-10, 10, -12, 22], lattice: [10, 35, -12, 11], wicker: [54, 96, -17, 11],
  lagoon: [-96, -67, 1, 30], eightball: [-67, -28, 1, 30], cafe: [-28, -10, 9, 22], monolith: [10, 66, 11, 22], wave: [66, 96, 11, 32],
  champagne: [-96, -46, 30, 66], well: [-46, -28, 30, 66], cellar: [-28, -14, 22, 66], salt: [-14, 24, 22, 66], dunes: [24, 66, 22, 66],
  town: [-10, 10, -12, 22], works: [0, 0, 0, 0], // on trial in the same spot as the city, and not counted below
};
export const SPARE: Rect = [66, 96, 32, 66];
const spread = (n: number, x0: number, x1: number, z0: number, z1: number): Rect[] => Array.from({ length: n }, (_, i) => [x0 + ((x1 - x0) * i) / n, x0 + ((x1 - x0) * (i + 1)) / n, z0, z1]);
/** Ten numbers and the long way back above; below, a space bar between small ones. */
const ABOVE = spread(11, -96, 96, -89, -69), BELOW: Rect[] = [...spread(3, -96, -42, 69, 88), [-42, 42, 69, 88], ...spread(3, 42, 96, 69, 88)];
export const WORLD_KEYS: Rect[] = [...STAGE_IDS.map((id) => PLACE_KEYS[id]), SPARE], EXTRA = STAGE_IDS.length;
export const ALL_KEYS: Rect[] = [...WORLD_KEYS, ...ABOVE, ...BELOW];

/** Which piece a point of the world stands on, and how far it is from the edge of that piece. */
export function cellAt(x: number, z: number): [number, number] {
  for (let i = 0; i < WORLD_KEYS.length; i++) { const [a, b, c, d] = WORLD_KEYS[i]; if (x >= a && x < b && z >= c && z < d) return [i, Math.min(x - a, b - x, z - c, d - z)]; }
  const [a, b, c, d] = TOP; return [-1, Math.hypot(Math.max(a - x, x - b, 0), Math.max(c - z, z - d, 0))];
}
/** Every key you can press lands on the place nearest to where your finger is. Each place gets one before any gets two. */
export const KEY_OF: Record<string, number> = (() => {
  const out: Record<string, number> = {}, taken = new Set<number>(), pairs: [number, string, number][] = [];
  KEY_ROWS.forEach((row, r) => row.forEach((code, i) => STAGE_IDS.forEach((id, k) => pairs.push([Math.hypot(-86 + (i + r * 0.45) * 19.5 - SPOTS[id].x, (-44 + r * 42 - SPOTS[id].z) * 1.2), code, k]))));
  pairs.sort((a, b) => a[0] - b[0]);
  for (const once of [true, false]) for (const [, code, k] of pairs) if (!(code in out) && !(once && taken.has(k))) { out[code] = k; taken.add(k); }
  AMBIENCE_KEYS.forEach((code, i) => (out[code] = WORLD_KEYS.length + i)); out[BLACKOUT_KEY] = WORLD_KEYS.length + 10; out[DROP_KEY] = WORLD_KEYS.length + 14;
  return out;
})();
export const LETTERS = PLAY_KEYS;

/** Holes of the pass, in points of the card from its middle: one per place that hides something, two under them, and one a little apart. */
const LINE = STAGE_IDS.filter((id) => !BARE.includes(id)).sort((a, b) => SPOTS[a].z - SPOTS[b].z), A = Math.ceil(LINE.length / 3), B = A + Math.ceil((LINE.length - A) / 2);
export const HOLES: { id: string; x: number; y: number }[] = [
  ...LINE.map((id, i) => { const r = i < A ? 0 : i < B ? 1 : 2, k = i - [0, A, B][r]; return { id: id as string, x: -83 + r * 6 + k * 22, y: 15 - r * 22 }; }),
  { id: 'nobody', x: -39, y: -51 }, { id: 'extra', x: -17, y: -51 }, { id: 'pass', x: 83, y: -29 },
];
