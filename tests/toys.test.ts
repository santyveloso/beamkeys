import { describe, expect, it } from 'vitest';
import { body, showLength, Toys, type Body, type Playground } from '../src/explore/toys';
import type { Obstacle } from '../src/explore/walk';

const box = (x: number, z: number, hx: number, hz: number, bottom: number, top: number): Obstacle => ({ x, z, hx, hz, sin: 0, cos: 1, bottom, top });
const ground: Playground = {
  jets: [{ x: 0, z: 0, r: 1, kick: 14 }], cloths: [{ x: 20, z: 0, hx: 2, hz: 2, y: 2, kick: 12 }],
  lanterns: [{ x: -10, y: 1.5, z: 0 }, { x: -10, y: 1.5, z: 10 }], bell: { x: 0, y: 1.2, z: -20 },
};
const roof = box(6, 0, 2, 4, 0, 3), solid = [roof, box(20, 0, 2, 2, 1.92, 2)], bounds: [number, number, number, number] = [-40, -40, 40, 40];
/** Moves for `s` seconds and tells how high it went. */
const run = (t: Toys, b: Body, s: number, wx = 0, wz = 0, fps = 60, until = (_: Body) => false) => { let top = b.y; for (let i = 0; i < s * fps && !until(b); i++) { t.move(b, solid, bounds as never, wx, wz, 1 / fps); t.update(b, 1 / fps); top = Math.max(top, b.y); } return top; };

describe('jumping and being thrown', () => {
  it('goes as high at 20 frames a second as at 120', () => {
    const tops = [20, 60, 120].map((fps) => { const t = new Toys(ground), b = body(-20, 20); t.jump(); return run(t, b, 2, 0, 0, fps); });
    for (const top of tops) expect(Math.abs(top - tops[2])).toBeLessThan(0.15);
    expect(tops[2]).toBeGreaterThan(1.1);
  });
  it('jumps once for each press, and not from the middle of the air', () => {
    const t = new Toys(ground), b = body(-20, 20); t.jump(); run(t, b, 0.4); const vy = b.vy; t.jump(); run(t, b, 1 / 60); expect(b.vy).toBeLessThan(vy); run(t, b, 3); expect(b.down).toBe(true); expect(b.y).toBe(0);
  });
  it('is thrown by a jet, and can steer onto a roof', () => {
    const t = new Toys(ground), b = body(); expect(run(t, b, 0.7)).toBeGreaterThan(5); expect(t.mark).not.toBeNull(); run(t, b, 4, 3.5, 0, 60, (q) => q.down); expect(b.y).toBe(3); expect(t.mark).toBeNull();
  });
  it('bounces on a cloth, again and again', () => {
    const t = new Toys(ground), b = body(20, 0); let n = 0; t.on = (w) => { if (w === 'cloth') n++; }; Object.assign(b, { y: 5, down: false }); expect(run(t, b, 6)).toBeGreaterThan(7); expect(n).toBeGreaterThan(1);
  });
  it('falls off the edge of a roof and cannot walk through the wall below', () => {
    const t = new Toys(ground), b = body(6, 0); b.y = 3; run(t, b, 3, 0, 3.5); expect(b.y).toBe(0); expect(b.z).toBeGreaterThan(4); run(t, b, 3, 0, -3.5); expect(b.z).toBeGreaterThan(4);
  });
});

describe('lanterns and the bell', () => {
  const ring = (t: Toys, b: Body) => { Object.assign(b, { x: 0, z: -20 }); t.update(b, 1 / 60); };
  it('lights each lantern once', () => {
    const t = new Toys(ground), seen: string[] = []; t.on = (w) => seen.push(w); t.update(body(-10, 0), 0.1); t.update(body(-10, 0), 0.1); expect(seen).toEqual(['lantern']); expect(t.count).toBe(1); t.update(body(-10, 10), 0.1); expect(seen).toEqual(['lantern', 'lantern', 'all']);
  });
  it('rings once, lets go of every key it pressed, and waits for you to step away', () => {
    const t = new Toys(ground), b = body(), held = new Set<string>(); let bells = 0; t.on = (w) => { if (w === 'bell') bells++; }; t.play = (c, down) => { if (down) held.add(c); else held.delete(c); };
    ring(t, b); expect(t.rung).toBeGreaterThanOrEqual(0); expect(held.size).toBeGreaterThan(0);
    for (let i = 0; i < (showLength(0) + 5) * 60; i++) t.update(b, 1 / 60);
    expect(t.rung).toBe(-1); expect(held.size).toBe(0); expect(bells).toBe(1);
    Object.assign(b, { z: 0 }); t.update(b, 1 / 60); ring(t, b); expect(bells).toBe(2);
  });
  it('puts the lanterns out after a show with all of them', () => {
    const t = new Toys(ground), b = body(); t.lit.fill(0); ring(t, b); for (let i = 0; i < 12 * 60; i++) t.update(b, 1 / 60); expect(t.count).toBe(0);
  });
  it('lets go of the lights when you leave in the middle', () => {
    const t = new Toys(ground), b = body(), held = new Set<string>(); t.play = (c, down) => { if (down) held.add(c); else held.delete(c); }; ring(t, b); t.hush(); expect(held.size).toBe(0); expect(t.rung).toBe(-1);
  });
});

describe('water, boats, the wheel and the carousel', () => {
  // Dry land for x < 0, deep sea beyond, and a low bridge across it.
  const sea: Playground = { jets: [], cloths: [], lanterns: [], bell: { x: 0, y: 90, z: 0 }, sea: -1, land: (x) => (x < 0 ? 0 : Math.max(-6, -x * 1.5)), boats: [{ x: 10, z: 0, yaw: -Math.PI / 2 }], wheel: { x: -20, z: 0, y: 14, r: 11, seats: 12 }, carousel: { x: -20, z: 20, r: 4, y: 0 } };
  const pier = box(30, 0, 0.5, 40, -1, 0.2), go = (t: Toys, b: Body, s: number, wx = 0, wz = 0, side = 0, ahead = 0) => { for (let i = 0; i < s * 60; i++) { t.move(b, [pier], bounds as never, wx, wz, 1 / 60, side, ahead); t.update(b, 1 / 60); } };
  it('swims where it is deep, slower than walking, and jumps out of the water', () => {
    const t = new Toys(sea), b = body(-2, 10); go(t, b, 3, 3); expect(b.wet).toBe(true); expect(b.y).toBeCloseTo(-2.25); const x = b.x; go(t, b, 1, 3); expect(b.x - x).toBeLessThan(2.2);
    t.jump(); let top = -9; for (let i = 0; i < 60; i++) { go(t, b, 1 / 60); top = Math.max(top, b.y); } expect(top).toBeGreaterThan(-0.6); go(t, b, 8, -3); expect(b.wet).toBe(false); expect(b.y).toBe(0);
  });
  it('makes one splash when you fall in', () => { const t = new Toys(sea), b = body(8, 10), seen: string[] = []; t.on = (w) => seen.push(w); Object.assign(b, { y: 9, down: false }); go(t, b, 3); expect(seen).toEqual(['splash']); });
  it('steers a boat, which stops at a low bridge and at the shore', () => {
    const t = new Toys(sea), b = body(8.5, 0); b.y = -2.25; expect(t.offer(b)).toBe('boat'); expect(t.use(b, [pier])).toBe(true); go(t, b, 1, 0, 0, 0, 1); expect(t.boats[0].v).toBeGreaterThan(5); expect(b.x).toBeGreaterThan(11); go(t, b, 5, 0, 0, 0, 1); expect(t.boats[0].x).toBeLessThan(29.5);
    go(t, b, 12, 0, 0, 0, -1); expect(t.boats[0].x).toBeGreaterThan(0); const yaw = t.boats[0].yaw; go(t, b, 1, 0, 0, 1, 1); expect(t.boats[0].yaw).toBeLessThan(yaw); t.use(b, [pier]); expect(t.ride).toBeNull();
  });
  it('gives the same boat at 20 and at 120 frames a second', () => { const end = [20, 120].map((f) => { const t = new Toys(sea), b = body(9, 0); t.use(b, []); for (let i = 0; i < f; i++) t.move(b, [], bounds as never, 0, 0, 1 / f, 0.5, 1); return t.boats[0]; }); expect(Math.hypot(end[0].x - end[1].x, end[0].z - end[1].z)).toBeLessThan(0.2); });
  it('takes you round on the wheel, and out at the bottom or with a jump', () => {
    const t = new Toys(sea), b = body(-20, 2); expect(t.offer(b)).toBe('wheel'); t.use(b, []); let top = 0; for (let i = 0; i < 44; i++) { go(t, b, 1); top = Math.max(top, b.y); } expect(top).toBeGreaterThan(22); expect(b.y).toBeLessThan(3); go(t, b, 22); expect(t.offer(b)).toBe('high'); t.use(b, []); expect(t.ride).not.toBeNull(); t.jump(); go(t, b, 5); expect(t.ride).toBeNull(); expect(b.y).toBe(0);
  });
  it('turns you with the carousel', () => { const t = new Toys(sea), b = body(-17, 20); go(t, b, 1); expect(Math.hypot(b.x + 20, b.z - 20)).toBeCloseTo(3); expect(b.z).not.toBeCloseTo(20); });
});
