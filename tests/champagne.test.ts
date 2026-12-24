import { expect, it } from 'vitest';
import { petal, petalGap } from '../src/stages/champagne';
const LENGTHS = [16.6, 17.6, 18.8, 20, 18.8, 17.6, 16.6];

it('neighbouring petals meet along their frames without overlapping', () => {
  for (let k = 0; k < 6; k++) expect(Math.abs(petalGap(k))).toBeLessThan(0.03);
  // Edge to edge, from the heart to past the middle: only the two frames lie between the films, at the same depth.
  for (let k = 0; k < 6; k++) for (let r = 3; r <= 11; r += 1) {
    const at = (i: number, v: number) => petal(i, (r - 2) / LENGTHS[i], v), d = at(k, 1).distanceTo(at(k + 1, -1));
    expect(d).toBeGreaterThan(0.15); expect(d).toBeLessThan(0.87);
  }
});
it('the flower is symmetric and stays above the deck', () => {
  for (let k = 0; k < 7; k++) for (let s = 0; s <= 1; s += 0.1) { const a = petal(k, s, 1), b = petal(6 - k, s, -1); expect(a.x + b.x).toBeCloseTo(0); expect(Math.min(a.y, petal(k, s, -1).y)).toBeGreaterThan(2.9); }
});
it('the petals curl towards the audience, more and more up to the tip', () => {
  const out = (k: number, s: number) => { const p = petal(k, s, 0); return p.y * Math.sin(0.26) + p.z * Math.cos(0.26); };
  for (let k = 0; k < 7; k++) { expect(out(k, 1) - out(k, 0)).toBeGreaterThan(6); expect(out(k, 1) - out(k, 0.75)).toBeGreaterThan(out(k, 0.75) - out(k, 0.5)); }
});
