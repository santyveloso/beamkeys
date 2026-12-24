import { expect, it } from 'vitest';
import { petal, petalGap } from '../src/stages/champagne';

it('the petals never touch: there is air between every pair of rims', () => {
  for (let k = 0; k < 6; k++) { expect(petalGap(k)).toBeGreaterThan(0.12); expect(petalGap(k)).toBeLessThan(1.2); }
});
it('the flower is symmetric and stays above the deck', () => {
  for (let k = 0; k < 7; k++) for (let s = 0; s <= 1; s += 0.1) { const a = petal(k, s, 1), b = petal(6 - k, s, -1); expect(a.x + b.x).toBeCloseTo(0); expect(Math.min(a.y, petal(k, s, -1).y)).toBeGreaterThan(2.9); }
});
it('the petals curl towards the audience, more and more up to the tip', () => {
  const out = (k: number, s: number) => { const p = petal(k, s, 0); return p.y * Math.sin(0.26) + p.z * Math.cos(0.26); };
  for (let k = 0; k < 7; k++) { expect(out(k, 1) - out(k, 0)).toBeGreaterThan(6); expect(out(k, 1) - out(k, 0.75)).toBeGreaterThan(out(k, 0.75) - out(k, 0.5)); }
});
