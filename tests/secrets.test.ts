import { describe, expect, it } from 'vitest';
import { STAGE_IDS, VENUES } from '../src/stages';
import { CALLS, SITES, gapTo } from '../src/secrets/bando';
import { PIERCED, PIECES } from '../src/atlas/atlas';
import { SPOTS } from '../src/atlas/land';
import { ALL_KEYS, HOLES, KEY_OF, LETTERS, TOP, WORLD_KEYS, cellAt } from '../src/secrets/board';
import { phrase, slipOf, type Stroke } from '../src/secrets/nobody';

describe('board', () => {
  it('covers the world once, with every place on its own piece', () => {
    const area = WORLD_KEYS.reduce((n, [a, b, c, d]) => n + (b - a) * (d - c), 0); expect(area).toBe((TOP[1] - TOP[0]) * (TOP[3] - TOP[2]));
    for (let x = TOP[0] + 0.5; x < TOP[1]; x += 1) for (let z = TOP[2] + 0.5; z < TOP[3]; z += 1) expect(WORLD_KEYS.filter(([a, b, c, d]) => x > a && x < b && z > c && z < d).length).toBe(1);
    STAGE_IDS.forEach((id, i) => expect(cellAt(SPOTS[id].x, SPOTS[id].z)[0]).toBe(i));
  });
  it('gives every letter a place and every place a letter', () => { const k = new Set(LETTERS.map((c) => KEY_OF[c])); expect(k.size).toBe(STAGE_IDS.length); expect(Math.max(...Object.values(KEY_OF))).toBeLessThan(ALL_KEYS.length); expect(ALL_KEYS.length).toBeLessThanOrEqual(PIECES); });
  it('has one hole for each thing there is to find', () => { expect(HOLES.length).toBe(PIERCED); expect(new Set(HOLES.map((o) => `${o.x},${o.y}`)).size).toBe(PIERCED); });
});
describe('seven by seven', () => {
  it('leaves everybody room: no lot sits on the crowd or past the edge of the walk', () => { const [x0, z0, x1, z1] = VENUES.bando.walk!; for (const [x, z, a, b] of SITES) { expect(x - a > 80 || z - b > 145).toBe(true); expect(x).toBeGreaterThan(x0); expect(x).toBeLessThan(x1); expect(z).toBeGreaterThan(z0); expect(z).toBeLessThan(z1); } CALLS.forEach((n, i) => expect(n).toBe(7 ** i)); });
  it('knows how far you are from the edge of a lot', () => { expect(gapTo(3, 100, 92)).toBeLessThan(0); expect(gapTo(3, 100, 134)).toBeCloseTo(10); expect(gapTo(0, 1.5, 152.2)).toBeCloseTo(3); });
});
describe('habits', () => {
  const s = (code: string, gap = 0.5, hold = 0.4): Stroke => ({ code, gap, hold });
  it('comes back to what is played most', () => { const p = phrase([...'ABCDEFG'].map((c) => s(`Key${c}`)).concat(Array.from({ length: 24 }, (_, i) => s(['KeyQ', 'KeyT', 'KeyD', 'KeyT'][i % 4])))); expect(new Set(p.map((x) => x.code))).toEqual(new Set(['KeyQ', 'KeyT', 'KeyD'])); });
  it('knows a slip from a tap', () => { expect(slipOf(s('KeyR', 1, 0.08), s('KeyT', 0.2, 1))).toEqual(['KeyR', 'KeyT']); expect(slipOf(s('KeyQ', 1, 0.08), s('KeyL', 0.2, 1))).toBeNull(); expect(slipOf(s('KeyR', 1, 0.5), s('KeyT', 0.2, 1))).toBeNull(); });
});
