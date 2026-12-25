import { describe, expect, it } from 'vitest';
import { cycle, even, Folk, Ground } from '../src/explore/folk';
import { obstaclesOf, slide } from '../src/explore/walk';
import { itemBox } from '../src/render/collide';
import { VENUES } from '../src/stages';

const v = VENUES.town, solid = obstaclesOf(v.build().items, itemBox, v.solid), ground = new Ground(v.stroll!, solid);
describe('people on a walk in the isles', () => {
  it('reach every stop on foot', () => {
    const lost = v.stroll!.stops.map((s, i) => [i, s.x, s.z, ground.way(i)[ground.cell(...v.stroll!.start)]]).filter((r) => r[3] > 1e8);
    expect(lost).toEqual([]);
  });
  it('get about for five minutes without walking into walls, water or each other for long', () => {
    const folk = new Folk(ground), from = folk.people.map((p) => [p.x, p.z]), far = folk.people.map(() => 0); let wall = 0, close = 0, n = 0;
    expect(folk.people.length).toBe(v.stroll!.count);
    for (let t = 0; t < 300 * 30; t++) {
      folk.update(1 / 30, null);
      if (t % 30) continue;
      folk.people.forEach((p, i) => { n++; far[i] = Math.max(far[i], Math.hypot(p.x - from[i][0], p.z - from[i][1])); expect(ground.walkable(p.x, p.z)).toBe(true); const [x, z] = slide(solid, p.x, p.z, p.y, v.stroll!.bounds); if (Math.hypot(x - p.x, z - p.z) > 0.2) wall++; if (folk.people.some((o) => o !== p && Math.hypot(o.x - p.x, o.z - p.z) < 0.42)) close++; });
    }
    console.log({ wall: wall / n, close: close / n });
    expect(wall / n).toBeLessThan(0.01); expect(close / n).toBeLessThan(0.02); expect(far.filter((d) => d < 6).length).toBeLessThan(4);
  }, 60000);
  it('step aside for the visitor and look at them', () => {
    const folk = new Folk(ground), p = folk.people.find((q) => !q.mate)!; let least = 9, looked = 0;
    for (let t = 0; t < 40 * 30; t++) { const you = { x: 0, y: 0, z: 18 }; folk.update(1 / 30, you); for (const q of folk.people) { const d = Math.hypot(q.x, q.z - 18); if (d < 5) looked = Math.max(looked, Math.abs(q.look)); if (t > 60 && q.v > 0.3) least = Math.min(least, d); } }
    expect(p).toBeTruthy(); expect(least).toBeGreaterThan(0.45); expect(looked).toBeGreaterThan(0.4);
  });
  it('plant their feet', () => { for (let i = 0; i < 40; i++) { const a = even((i / 40) * Math.PI * 2); expect(Number.isFinite(a)).toBe(true); } expect(cycle(1)).toBeGreaterThan(1.3); expect(cycle(1)).toBeLessThan(1.7); });
});
