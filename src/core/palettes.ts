import { hexToLinear } from './math';
import type { RGB } from './types';

/** An ambience sets the colours of the whole rig and what the screens show. */
export interface Ambience {
  id: string;
  en: string;
  pt: string;
  colors: string[];
  /** Index of the visual in the screen shader. */
  visual: number;
}

export const AMBIENCES: Ambience[] = [
  { id: 'ice', en: 'Ice', pt: 'Gelo', colors: ['#dff4ff', '#7fd4ff', '#2f8bff'], visual: 0 },
  { id: 'fire', en: 'Fire', pt: 'Fogo', colors: ['#ff8a2a', '#ff3b0a', '#ffc46b'], visual: 1 },
  { id: 'neon', en: 'Neon', pt: 'Néon', colors: ['#ff2fa8', '#22d6ff', '#7a3cff'], visual: 2 },
  { id: 'gold', en: 'Gold', pt: 'Dourado', colors: ['#ffd9a0', '#ffb347', '#fff1d8'], visual: 3 },
  { id: 'rainbow', en: 'Rainbow', pt: 'Arco-íris', colors: ['#ff2a2a', '#ffb01f', '#3dff52', '#1fc8ff', '#5a3bff', '#ff35c8'], visual: 4 },
  { id: 'ocean', en: 'Ocean', pt: 'Oceano', colors: ['#0fd6c0', '#1277ff', '#5fffe0'], visual: 5 },
  { id: 'acid', en: 'Acid', pt: 'Ácido', colors: ['#5cff2a', '#d8ff3a', '#12d66a'], visual: 6 },
  { id: 'red', en: 'Red', pt: 'Vermelho', colors: ['#ff1420', '#ff3a30', '#b8000f'], visual: 7 },
  { id: 'violet', en: 'Violet', pt: 'Violeta', colors: ['#8d3cff', '#d06bff', '#3a2bff'], visual: 8 },
  { id: 'white', en: 'White', pt: 'Branco', colors: ['#ffffff', '#ffe9cf', '#dfe9ff'], visual: 9 },
];

const linear = AMBIENCES.map((a) => a.colors.map(hexToLinear));
/** Smoothly sampled palette colour; `x` wraps at 1. */
export function paletteColor(ambience: number, x: number, out: RGB): RGB {
  const pal = linear[ambience];
  const f = (x - Math.floor(x)) * pal.length;
  const i = Math.floor(f) % pal.length;
  const a = pal[i], b = pal[(i + 1) % pal.length], t = f - Math.floor(f), k = t * t * (3 - 2 * t);
  for (let c = 0; c < 3; c++) out[c] = a[c] + (b[c] - a[c]) * k;
  return out;
}
