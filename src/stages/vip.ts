/**
 * Stairs to the stage, and the rope that closes them. The spot is found from the stage itself: the free place
 * closest to the middle, so it also works after you move things around in the editor. Pure and testable.
 */
import type { Item } from '../core/types';
import type { Obstacle } from '../explore/walk';
import type { Venue } from './index';

/** Rectangle on the floor: x0, z0, x1, z1. */
export type Rect = [number, number, number, number];
export interface Flight { x: number; z: number; /** Direction you face when you come down, unit vector. */ dx: number; dz: number; run: number; from: number; to: number; steps: number }
export interface Access { flights: Flight[]; /** Everywhere you can stand once you are up. */ pads: Rect[]; gate: { x: number; z: number } }

export const WIDTH = 1.7;
const RISE = 0.21, TREAD = 0.36, CLIMB = 0.55;
const top = (d: Item) => d.p[1] + d.s[1] / 2;
const rect = (d: Item): Rect => [d.p[0] - d.s[0] / 2, d.p[2] - d.s[2] / 2, d.p[0] + d.s[0] / 2, d.p[2] + d.s[2] / 2];
const meet = (a: Rect, b: Rect, m = 0) => a[0] < b[2] + m && b[0] < a[2] + m && a[1] < b[3] + m && b[1] < a[3] + m;
export const inside = (r: Rect, x: number, z: number) => x > r[0] && x < r[2] && z > r[1] && z < r[3];

/** Floor under a flight, plus `more` metres beyond its foot. */
export function under(f: Flight, more = 0): Rect {
  const ex = f.x + f.dx * (f.run + more), ez = f.z + f.dz * (f.run + more), w = WIDTH / 2, sx = Math.abs(f.dz) * w, sz = Math.abs(f.dx) * w;
  return [Math.min(f.x, ex) - sx, Math.min(f.z, ez) - sz, Math.max(f.x, ex) + sx, Math.max(f.z, ez) + sz];
}
/** Half the space an item takes on the floor. */
function half(i: Item): [number, number] {
  switch (i.kind) {
    case 'speaker': return i.content === 'sub' ? [0.7, 0.6] : [0.8, 0.8];
    case 'booth': return [2.3 * i.s[0], 0.7];
    case 'screen': case 'wall': case 'deck': return [i.s[0] / 2, Math.max(0.15, i.s[2] / 2)];
    case 'truss': return [0.4, 0.4];
    default: return [0.25, 0.25];
  }
}
const flight = (x: number, z: number, dx: number, dz: number, from: number, to: number, run = 0): Flight => { const steps = Math.ceil((to - from) / RISE); return { x, z, dx, dz, from, to, steps, run: Math.max(run, steps * TREAD) }; };

export function accessOf(venue: Venue, items: readonly Item[]): Access | null {
  const main = items.find((i) => i.kind === 'deck' && i.group === 'deck');
  if (!main || top(main) <= CLIMB) return null;
  const up = top(main), level = items.filter((i) => i.kind === 'deck' && Math.abs(top(i) - up) < 0.1 && i.p[1] - i.s[1] / 2 < 0.6), decks = [main];
  for (let n = 0; n < decks.length; n++) for (const d of level) if (!decks.includes(d) && meet(rect(decks[n]), rect(d), 0.1)) decks.push(d);
  const r = venue.room, walk: Rect = venue.walk ?? (r ? [-r.half, r.back, r.half, r.front] : venue.bounds), fences = items.filter((i) => i.kind === 'barrier' && i.p[1] < 0.5);
  let best: Flight | null = null, score = -1e9;
  for (const d of decks) {
    const [x0, z0, x1, z1] = rect(d), spots: Flight[] = [];
    for (let x = 0; x <= d.s[0] / 2 - WIDTH / 2; x += 0.25) for (const s of x ? [1, -1] : [1]) {
      // Long enough to come down in front of the crowd barrier, where you are allowed to walk.
      let foot = Math.max(z1, venue.foot ?? walk[1] + 0.9);
      for (const b of fences) if (Math.abs(b.p[0] - s * x) < b.s[0] / 2 + 0.6 && b.p[2] > z1 - 0.2 && b.p[2] < z1 + 7) foot = Math.max(foot, b.p[2] + 0.9);
      spots.push(flight(d.p[0] + s * x, z1, 0, 1, 0, up, foot - z1));
    }
    for (let z = z0 + WIDTH / 2; z <= z1 - WIDTH / 2; z += 0.25) for (const s of [1, -1]) spots.push(flight(s > 0 ? x1 : x0, z, s, 0, 0, up));
    for (const f of spots) {
      const need = under(f, 1.2), land = under({ ...f, x: f.x - f.dx * 0.9, z: f.z - f.dz * 0.9, run: 0.9 });
      if (need[0] < walk[0] || need[2] > walk[2] || need[3] > walk[3] || (f.dx !== 0 && need[1] < walk[1])) continue;
      if (decks.some((o) => o !== d && meet(under(f), rect(o)))) continue;
      let hits = 0;
      for (const i of items) {
        if (decks.includes(i) || i.kind === 'barrier' || i.p[1] > up + 2.2) continue;
        const [hx, hz] = half(i), big = i.kind === 'speaker' || i.kind === 'booth' || i.kind === 'screen' || i.kind === 'wall' || i.kind === 'deck', q: Rect = [i.p[0] - hx, i.p[2] - hz, i.p[0] + hx, i.p[2] + hz];
        if (i.kind === 'screen' && i.p[1] - i.s[1] / 2 > up + 2) continue;
        if (meet(need, q) || meet(land, q)) hits += big ? 100 : 6;
      }
      for (const o of venue.solid ?? []) { const turned = Math.abs(o.sin) > 0.01, m = Math.max(o.hx, o.hz), mx = (turned ? m : o.hx) + 0.2, mz = (turned ? m : o.hz) + 0.2; if (o.top > 0.6 && meet(need, [o.x - mx, o.z - mz, o.x + mx, o.z + mz])) hits += 100; }
      const s = -hits - Math.hypot(f.x, 0) * 0.4 - (f.dx ? 3 : 0) + f.z * 0.05;
      if (s > score) { score = s; best = f; }
    }
  }
  if (!best || score < -90) return null;
  const flights = [best], pads = decks.map(rect);
  // A riser on the deck gets a few steps of its own.
  for (const d of items) if (d.kind === 'deck' && !decks.includes(d) && d.p[1] - d.s[1] / 2 < up + 0.1 && top(d) > up + CLIMB && top(d) < up + 2.5 && meet(rect(d), rect(main))) {
    flights.push(flight(rect(d)[2], d.p[2], 1, 0, up, top(d)));
    pads.push(rect(d));
  }
  pads.push(...flights.map((f) => under(f, f.from ? 0.2 : 0.9)).map(([a, b, c, d], i): Rect => (flights[i].dz ? [a + 0.3, b - 0.4, c - 0.3, d] : [a - 0.4, b + 0.3, c + 0.4, d - 0.3])));
  return { flights, pads, gate: { x: best.x + best.dx * (best.run + 0.25), z: best.z + best.dz * (best.run + 0.25) } };
}
/** Every step is a low box you can climb, and the handrails keep you from cutting in from the side. */
export function stepsOf(a: Access): Obstacle[] {
  return a.flights.flatMap((f) => [...[-1, 1].map((s): Obstacle => { const m = (f.run + 0.3) / 2, w = WIDTH / 2; return { x: f.x + f.dx * m + f.dz * s * w, z: f.z + f.dz * m + f.dx * s * w, hx: f.dx ? m : 0.03, hz: f.dz ? m : 0.03, sin: 0, cos: 1, bottom: f.from, top: f.to + 1 }; }), ...Array.from({ length: f.steps }, (_, i) => {
    const t = f.run / f.steps, m = (i + 0.5) * t, h = f.to - ((f.to - f.from) * i) / f.steps;
    return { x: f.x + f.dx * m, z: f.z + f.dz * m, hx: f.dx ? t / 2 + 0.01 : WIDTH / 2, hz: f.dz ? t / 2 + 0.01 : WIDTH / 2, sin: 0, cos: 1, bottom: f.from, top: h - 0.02 };
  })]);
}
/** The rope across the foot of the stairs. */
export function ropeOf({ flights: [f], gate }: Access): Obstacle { return { x: gate.x, z: gate.z, hx: f.dx ? 0.08 : WIDTH / 2 + 0.2, hz: f.dz ? 0.08 : WIDTH / 2 + 0.2, sin: 0, cos: 1, bottom: 0, top: 1.15 }; }
/** Leaves a gap in the crowd barrier where the stairs come down. */
export function openBarriers(items: readonly Item[], a: Access | null): readonly Item[] {
  if (!a || !a.flights[0].dz) return items;
  const f = a.flights[0], g0 = f.x - WIDTH / 2 - 0.15, g1 = f.x + WIDTH / 2 + 0.15;
  return items.flatMap((i) => {
    const x0 = i.p[0] - i.s[0] / 2, x1 = i.p[0] + i.s[0] / 2;
    if (i.kind !== 'barrier' || i.p[1] > 0.5 || i.r[1] || i.p[2] < f.z || i.p[2] > f.z + f.run + 0.6 || x1 < g0 || x0 > g1) return [i];
    return ([[x0, g0], [g1, x1]] as const).filter(([p, q]) => q - p > 0.4).map(([p, q], n): Item => ({ ...i, id: `${i.id}/${n}`, p: [(p + q) / 2, i.p[1], i.p[2]], s: [q - p, i.s[1], i.s[2]] }));
  });
}
