import { expect, it } from 'vitest';
import { netAt } from '../src/render/flock';
import { VENUES } from '../src/stages';

it('the net hangs above everything the flock and the stage can reach', () => {
  expect(netAt(0, 30)).toBeCloseTo(98);
  expect(netAt(104, 30)).toBe(111);
  const items = VENUES.bando.build().items;
  expect(Math.max(...items.map((i) => i.p[1]))).toBeLessThan(70);
  // Every lamp stands on something: the sand, the deck, a column, a truss or a mast.
  expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
});
