import { expect, it } from 'vitest';
import { petal, petalGap } from '../src/stages/champagne';

it('the petals never touch: there is air between every pair of rims', () => {
  for (let k = 0; k < 6; k++) { expect(petalGap(k)).toBeGreaterThan(0.12); expect(petalGap(k)).toBeLessThan(1.2); }
});
it('the flower is symmetric and stays above the deck', () => {
  for (let k = 0; k < 7; k++) for (let s = 0; s <= 1; s += 0.1) { const a = petal(k, s, 1), b = petal(6 - k, s, -1); expect(a.x + b.x).toBeCloseTo(0); expect(Math.min(a.y, petal(k, s, -1).y)).toBeGreaterThan(2.9); }
});
