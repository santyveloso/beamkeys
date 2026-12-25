import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { leavesAt, readPlant } from '../src/render/plants';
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

describe('plants', () => {
  it('gives every leaf close by, fewer far away, and never none', () => {
    expect(leavesAt(26000, 5, 6)).toBe(26000);
    const far = [20, 40, 80, 160, 1000].map((d) => leavesAt(26000, d, 6));
    far.slice(1).forEach((n, i) => expect(n).toBeLessThanOrEqual(far[i]));
    expect(far.at(-1)).toBe(260);
  });
  it('reads all three packed plants whole', () => {
    for (const kind of ['coast', 'canopy', 'bush']) {
      const f = readFileSync(`src/assets/plants/${kind}.bin`), kit = readPlant(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) as ArrayBuffer);
      expect(kit.leafIndex.count).toBe(kit.leaves * 6); expect(kit.wood).toHaveLength(2);
      for (const w of kit.wood) expect(Math.max(...w.index.array)).toBeLessThan(w.attr.position.count);
    }
  });
});
