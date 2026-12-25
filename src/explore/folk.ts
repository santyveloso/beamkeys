/** People with somewhere to go. They walk by the same rules as you: the same floors, the same walls. Pure, so it can be tested without a browser. */
import { hash } from '../core/math';
import { floorAt, slide, STEP, type Bounds, type Obstacle } from './walk';

const { PI, hypot, sin, cos, min, max, floor, abs, atan2 } = Math, TAU = PI * 2;
/** Somewhere to stand for a while, and what to look at from there. */
export interface Stop { x: number; z: number; face?: [number, number]; /** People wait their turn here, one behind the other, in this direction. */ line?: [number, number] }
export interface Stroll {
  count: number;
  /** A place everybody can walk to. The way about is found from here. */
  start: [number, number];
  bounds: Bounds;
  stops: Stop[];
  /** Bare ground, and where it is too wild or too wet to walk. */
  land?(x: number, z: number): number;
  shut?(x: number, z: number): boolean;
}
export interface Stroller {
  x: number; y: number; z: number; yaw: number; v: number;
  /** Radians of the stride, and how far it swings. */
  phase: number; amount: number;
  /** The head turned to one side, radians. */
  look: number;
  readonly pace: number; readonly seed: number; readonly height: number;
  goal: number; wait: number;
  /** Who they came with, and on which side they walk. */
  readonly mate: Stroller | null; readonly side: number;
  friend: Stroller | null; stuck: number; /** Waiting their turn. */ queued: boolean;
}
/** How close two bodies come. */
const ROOM = 0.72, /** Metres between two people in a line, and how many wait at most. */ SPACE = 0.88, LINE = 4, CELL = 0.8, LEG = 0.86;
/** Metres covered by two steps, so that a foot on the ground stays where it is. */
export const cycle = (amount: number) => 4 * LEG * sin(0.46 * max(0.12, amount));
/** The same place in the stride with the leg moving evenly while it carries: feet do not slide. */
export function even(phase: number) {
  const t = (((phase / TAU) % 1) + 1) % 1, tri = t < 0.25 ? 4 * t : t < 0.75 ? 2 - 4 * t : 4 * t - 4, a = Math.asin(max(-1, min(1, 0.86 * tri + 0.14 * sin(phase))));
  return t < 0.25 || t >= 0.75 ? a : PI - a;
}
const wrap = (a: number) => a - TAU * Math.round(a / TAU);

/** Where one can walk, on a grid, and the way to every stop. */
export class Ground {
  readonly w: number; readonly h: number; readonly y: Float32Array; private cost: Float32Array; private ways: (Float32Array | undefined)[] = [];
  readonly open: number[] = [];
  constructor(readonly plan: Stroll, solid: readonly Obstacle[], standing: readonly [number, number][] = []) {
    const [x0, z0, x1, z1] = plan.bounds, w = (this.w = Math.ceil((x1 - x0) / CELL)), h = (this.h = Math.ceil((z1 - z0) / CELL)), y = (this.y = new Float32Array(w * h).fill(NaN));
    const B = 6, near = new Map<number, Obstacle[]>(), key = (x: number, z: number) => floor(x / B) * 4096 + floor(z / B);
    for (const o of solid) { const r = hypot(o.hx, o.hz) + 0.5; for (let i = floor((o.x - r) / B); i <= floor((o.x + r) / B); i++) for (let j = floor((o.z - r) / B); j <= floor((o.z + r) / B); j++) { const k = i * 4096 + j, l = near.get(k); if (l) l.push(o); else near.set(k, [o]); } }
    const first = this.cell(...plan.start), list = [first]; if (first < 0) { this.cost = new Float32Array(0); return; } y[first] = floorAt(near.get(key(...plan.start)) ?? [], ...plan.start, 0.3, plan.land?.(...plan.start) ?? 0);
    // Spread out from the start, one step at a time, as feet would.
    for (let q = 0; q < list.length; q++) for (const [n] of this.around(list[q], true)) {
      if (!Number.isNaN(y[n])) continue;
      const [x, z] = this.at(n), from = y[list[q]], bare = plan.land?.(x, z) ?? 0, l = near.get(key(x, z)) ?? [], f = floorAt(l, x, z, from, bare);
      if (abs(f - from) > STEP * 0.75 || plan.shut?.(x, z)) continue;
      const [sx, sz] = slide(l, x, z, f, plan.bounds); if (abs(sx - x) + abs(sz - z) > 0.05) continue;
      y[n] = f; list.push(n);
    }
    this.open = list; const c = (this.cost = new Float32Array(w * h).fill(1));
    // Nobody hugs a wall or walks through a conversation if there is room.
    for (const i of list) { let free = 0; for (const [n] of this.around(i, true)) if (!Number.isNaN(y[n])) free++; c[i] += (8 - free) * 0.22; }
    for (const [x, z] of standing) { const i = this.cell(x, z); if (i >= 0) { c[i] += 3; for (const [n] of this.around(i, true)) c[n] += 1.2; } }
  }
  cell(x: number, z: number) { const i = floor((x - this.plan.bounds[0]) / CELL), j = floor((z - this.plan.bounds[1]) / CELL); return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i; }
  at(i: number): [number, number] { return [this.plan.bounds[0] + ((i % this.w) + 0.5) * CELL, this.plan.bounds[1] + (floor(i / this.w) + 0.5) * CELL]; }
  walkable(x: number, z: number) { const i = this.cell(x, z); return i >= 0 && !Number.isNaN(this.y[i]); }
  private *around(i: number, wild = false): Generator<[number, number]> {
    const x = i % this.w, z = floor(i / this.w);
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      if ((!a && !b) || x + a < 0 || z + b < 0 || x + a >= this.w || z + b >= this.h) continue; const n = i + a + b * this.w;
      if (!wild && (Number.isNaN(this.y[n]) || abs(this.y[n] - this.y[i]) > STEP || (a && b && (Number.isNaN(this.y[i + a]) || Number.isNaN(this.y[i + b * this.w]))))) continue;
      yield [n, a && b ? 1.414 : 1];
    }
  }
  /** Steps left to a stop from everywhere. Worked out the first time somebody wants to go there. */
  way(stop: number): Float32Array {
    const old = this.ways[stop]; if (old) return old;
    const d = (this.ways[stop] = new Float32Array(this.w * this.h).fill(1e9)), s = this.plan.stops[stop], from = this.nearest(s.x, s.z); if (from < 0) return d;
    // Dial's queue: costs are small, so buckets of a fifth of a step are enough.
    const b: number[][] = [[from]]; d[from] = 0;
    for (let k = 0; k < b.length; k++) for (const i of b[k] ?? []) { if (floor(d[i] * 5) < k) continue; for (const [n, l] of this.around(i)) { const e = d[i] + l * this.cost[n]; if (e < d[n] - 1e-4) { d[n] = e; (b[floor(e * 5)] ??= []).push(n); } } }
    return d;
  }
  nearest(x: number, z: number) { const i = this.cell(x, z); if (i >= 0 && !Number.isNaN(this.y[i])) return i; let best = -1, m = 9; for (const o of this.open) { const [a, c] = this.at(o), d = hypot(a - x, c - z); if (d < m) { m = d; best = o; } } return best; }
  /** The way on from here: a few cells ahead, so that corners are cut like people cut them. */
  ahead(way: Float32Array, x: number, z: number): [number, number] | null {
    let i = this.cell(x, z); if (i < 0 || Number.isNaN(this.y[i])) return null; let sx = 0, sz = 0, m = 0;
    for (let k = 0; k < 4; k++) { let next = i; for (const [n] of this.around(i)) if (way[n] < way[next]) next = n; if (next === i) break; i = next; const p = this.at(i); sx += p[0]; sz += p[1]; m++; }
    return m ? [sx / m - x, sz / m - z] : null;
  }
  height(x: number, z: number) {
    const u = (x - this.plan.bounds[0]) / CELL - 0.5, v = (z - this.plan.bounds[1]) / CELL - 0.5, i = floor(u), j = floor(v); let s = 0, t = 0;
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const y = this.y[(j + b) * this.w + i + a], k = (a ? u - i : 1 - u + i) * (b ? v - j : 1 - v + j); if (y === y && k > 0) { s += y * k; t += k; } }
    return t ? s / t : 0;
  }
}

export class Folk {
  readonly people: Stroller[] = []; /** Who waits at each stop with a line, first in front. */ readonly lines: Stroller[][] = []; private time = 0; private crowd = new Map<number, [number, number][]>();
  constructor(readonly ground: Ground, standing: readonly [number, number][] = []) {
    const { plan, open } = ground; for (const _ of plan.stops) this.lines.push([]); if (!open.length || !plan.stops.length) return;
    for (const p of standing) { const k = floor(p[0] / 2) * 4096 + floor(p[1] / 2), l = this.crowd.get(k); if (l) l.push(p); else this.crowd.set(k, [p]); }
    const close = open.filter((i) => { const p = ground.at(i); return hypot(p[0] - plan.start[0], p[1] - plan.start[1]) < 26; });
    for (let n = 0; this.people.length < plan.count; n++) {
      const from = hash(n, 41) < 0.55 && close.length ? close : open, [x, z] = ground.at(from[floor(hash(n, 42) * from.length)]), pace = 0.98 + 0.42 * hash(n, 43);
      const one = this.add(x, z, n, pace, null, 0); one.goal = this.next(hash(n, 44), hash(n, 53), 0); if (hash(n, 46) < 0.2) one.wait = 3 + 9 * hash(n, 47);
      if (hash(n, 45) < 0.42 && this.people.length < plan.count) { const k = ground.walkable(x + 0.5, z + 0.3) ? 1 : 0.1; one.friend = this.add(x + 0.5 * k, z + 0.3 * k, n + 500, pace, one, hash(n, 48) < 0.5 ? -1 : 1); }
    }
  }
  private add(x: number, z: number, n: number, pace: number, mate: Stroller | null, side: number) {
    const p: Stroller = { x, z, y: this.ground.height(x, z), yaw: hash(n, 49) * TAU, v: 0, phase: hash(n, 50) * TAU, amount: 0, look: 0, pace, seed: hash(n, 51), height: 0.9 + 0.17 * hash(n, 52), goal: 0, wait: 0, mate, side, friend: null, stuck: 0, queued: false };
    this.people.push(p); return p;
  }
  /** Where to go now. Somewhere without a line that is already long; one in three fancies something to eat. */
  private next(r: number, hungry: number, from: number) {
    const { stops } = this.ground.plan, food = stops.flatMap((s, i) => (s.line && i !== from && this.lines[i].length < LINE - 1 ? [i] : [])); if (hungry < 0.34 && food.length) return food[floor(r * food.length)];
    const rest = stops.flatMap((s, i) => (!s.line && i !== from ? [i] : [])); return rest.length ? rest[floor(r * rest.length)] : from;
  }
  /** `you` is where the visitor stands, if they are on foot. */
  update(dt: number, you: { x: number; y: number; z: number } | null) {
    dt = min(dt, 0.1); this.time += dt; if (dt <= 0) return;
    const g = this.ground, stops = g.plan.stops;
    for (const p of this.people) {
      let dx = 0, dz = 0, want = p.pace, face: number | null = null;
      if (p.mate) {
        // Beside their friend where there is room, behind them where there is not.
        const m = p.mate, s = sin(m.yaw), c = cos(m.yaw); let tx = m.x - c * 0.78 * -p.side, tz = m.z + s * 0.78 * -p.side; if (!g.walkable(tx, tz)) { tx = m.x - s * 0.95; tz = m.z - c * 0.95; }
        dx = tx - p.x; dz = tz - p.z; const d = hypot(dx, dz), along = dx * s + dz * c;
        if (m.v < 0.15 && d < 0.55) { want = 0; face = atan2(m.x - p.x, m.z - p.z) - 0.5 * p.side; } else { want = max(0, min(p.pace * 1.5, m.v + along * 1.1 + (d > 1.4 ? 0.6 : 0))); if (d < 0.7) { dx = s * 1.2 + dx * 0.8; dz = c * 1.2 + dz * 0.8; } if (d > 9 && g.walkable(tx, tz)) { p.x = tx; p.z = tz; } }
      } else if (p.queued) {
        const s = stops[p.goal], q = this.lines[p.goal], i = q.indexOf(p), tx = s.x + s.line![0] * SPACE * i, tz = s.z + s.line![1] * SPACE * i; dx = tx - p.x; dz = tz - p.z; const d = hypot(dx, dz);
        want = d < 0.16 ? 0 : min(p.pace, d * 1.5); if (d < 0.4) face = atan2(-s.line![0], -s.line![1]);
        if (i === 0 && d < 0.4 && (p.wait -= dt) <= 0) { q.shift(); p.queued = false; p.wait = 0; p.goal = this.next(hash(floor(this.time * 7), p.seed * 991), 1, p.goal); }
      } else if (p.wait > 0) {
        p.wait -= dt; want = 0; const f = stops[p.goal]?.face; face = f && p.amount < 0.2 ? atan2(f[0] - p.x, f[1] - p.z) : null;
        if (p.wait <= 0) p.goal = this.next(hash(floor(this.time * 7), p.seed * 991), hash(floor(this.time * 5), p.seed * 613), p.goal);
      } else {
        const way = g.way(p.goal), a = g.ahead(way, p.x, p.z), left = way[max(0, g.cell(p.x, p.z))];
        const line = stops[p.goal].line && this.lines[p.goal];
        if (line && left < 3 + line.length) { if (line.length < LINE) { line.push(p); p.queued = true; p.wait = 6 + 6 * hash(floor(this.time), p.seed * 773); } else p.goal = this.next(p.seed, 1, p.goal); }
        else if (!a || left < 1.6 + 2 * p.seed) p.wait = left > 1e8 ? 0.5 : 5 + 15 * hash(floor(this.time), p.seed * 773); else { dx = a[0]; dz = a[1]; }
      }
      const l = hypot(dx, dz) || 1; dx /= l; dz /= l;
      // Everybody keeps a little room, and more in front than behind. Those who meet head on both step to their right.
      const shy = (x: number, z: number, room: number, k: number) => { const ax = p.x - x, az = p.z - z, d = hypot(ax, az); if (d > room || d < 1e-4) return; const f = (k * (room - d)) / room, front = -(ax * dx + az * dz) / d; dx += (ax / d) * f; dz += (az / d) * f; if (front > 0.6) { const ex = -dz, ez = dx; dx += ex * f * 0.9; dz += ez * f * 0.9; } };
      if (want > 0.05) {
        for (const o of this.people) if (o !== p && o !== p.mate && o !== p.friend && !(p.queued && o.queued) && abs(o.x - p.x) < 2 && abs(o.z - p.z) < 2) shy(o.x, o.z, 2, 1.7);
        const i = floor(p.x / 2), j = floor(p.z / 2); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of this.crowd.get((i + a) * 4096 + j + b) ?? []) shy(o[0], o[1], 1.15, 1.6);
        if (you && abs(you.y - p.y) < 2.4) shy(you.x, you.z, 2.1, 2.2);
      }
      const to = want > 0.05 ? atan2(dx, dz) : face ?? p.yaw, off = wrap(to - p.yaw); p.yaw = wrap(p.yaw + max(-3.1 * dt, min(3.1 * dt, off * min(1, dt * 6))));
      const go = want * max(0, 1 - abs(off) / 1.3); p.v += max(-2.6 * dt, min(1.9 * dt, go - p.v)); if (p.v < 0.02 && want < 0.05) p.v = 0;
      // Bodies do not pass through each other, not even at a full stall: whoever is too close shuffles away.
      let ux = 0, uz = 0; for (const o of this.people) if (o !== p && abs(o.x - p.x) < ROOM && abs(o.z - p.z) < ROOM) { const ax = p.x - o.x, az = p.z - o.z, d = hypot(ax, az); if (d < ROOM) { const q = (ROOM - d) * 5 / (d || 1); ux += (ax || p.seed - 0.5) * q; uz += (az || o.seed - 0.5) * q; } }
      { const i = floor(p.x / 2), j = floor(p.z / 2); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of this.crowd.get((i + a) * 4096 + j + b) ?? []) { const ax = p.x - o[0], az = p.z - o[1], d = hypot(ax, az); if (d < ROOM && d > 1e-4) { ux += (ax / d) * (ROOM - d) * 7; uz += (az / d) * (ROOM - d) * 7; } } }
      const nx = p.x + (sin(p.yaw) * p.v + max(-0.9, min(0.9, ux))) * dt, nz = p.z + (cos(p.yaw) * p.v + max(-0.9, min(0.9, uz))) * dt, ox = p.x, oz = p.z;
      if (g.walkable(nx, nz)) { p.x = nx; p.z = nz; } else if (g.walkable(nx, p.z)) p.x = nx; else if (g.walkable(p.x, nz)) p.z = nz;
      // Wedged in a corner: turn round and go somewhere else.
      const went = hypot(p.x - ox, p.z - oz); if (!p.mate && want > 0.05) { p.stuck = went < 0.12 * dt ? p.stuck + dt : 0; if (p.stuck > 2.5) { if (p.queued) { this.lines[p.goal].splice(this.lines[p.goal].indexOf(p), 1); p.queued = false; p.wait = 0; } p.goal = this.next(hash(floor(this.time * 3), p.seed * 347), 1, p.goal); p.stuck = 0; } }
      p.y += (g.height(p.x, p.z) - p.y) * (1 - Math.exp(-dt * 14));
      const real = went / dt; p.amount += (min(1, real / 1.5) - p.amount) * (1 - Math.exp(-dt * 7)); p.phase = (p.phase + (went / p.height / cycle(p.amount)) * TAU) % TAU;
      p.look += (this.glance(p, you) - p.look) * (1 - Math.exp(-dt * 5));
    }
  }
  /** You, if you are close; otherwise the friend they are talking to, or whatever is over there. */
  private glance(p: Stroller, you: { x: number; y: number; z: number } | null) {
    const side = (x: number, z: number) => wrap(atan2(x - p.x, z - p.z) - p.yaw);
    if (you && abs(you.y - p.y) < 2.4) { const d = hypot(you.x - p.x, you.z - p.z), a = side(you.x, you.z); if (d < 5 && abs(a) < 1.5 && sin(this.time * 0.9 + p.seed * 40) > -0.45) return max(-1.05, min(1.05, a)); }
    const o = p.mate ?? p.friend; if (o && sin(this.time * 0.55 + (p.mate ? p.mate.seed : p.seed) * 30 + (p.mate ? 2.4 : 0)) > 0.15) return max(-0.85, min(0.85, side(o.x, o.z)));
    return 0.32 * sin(this.time * 0.31 + p.seed * 50) * max(0, sin(this.time * 0.17 + p.seed * 20));
  }
}
