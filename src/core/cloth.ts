/**
 * Cloth as points joined by threads. Each step: gravity and wind push the points, then every thread pulls
 * its two ends back to its own length (position based dynamics). No renderer in here, so it can be tested.
 */
export type V3 = [number, number, number];
export interface Sheet {
  cols: number;
  rows: number;
  /** Shape at rest; row 0 is the top. */
  at(c: number, r: number): V3;
  /** Held by a rope, a winch or a pole. */
  pinned(c: number, r: number): boolean;
  /** Extra cloth between two points: 1.04 sags and folds, 1 is drum-tight. */
  slack?: number;
  /** Heavier cloth answers the wind less. */
  weight?: number;
}
const DRAG = 1.5, GRAVITY = 9.81, PASSES = 4;

/** Wind in metres a second: a steady breeze, gusts that travel across the field, and small eddies. */
export function windAt(x: number, y: number, z: number, t: number, strength: number, out: V3): V3 {
  const front = x * 0.045 + z * 0.02 - t * 0.55, gust = 0.5 + 0.5 * Math.sin(front) * Math.sin(front * 0.37 + 1.7), g = gust * gust;
  const k = strength * (0.35 + 1.5 * g) * (0.75 + 0.03 * Math.min(y, 16));
  out[0] = k * (1.7 + 0.8 * Math.sin(z * 0.31 + t * 1.3)); out[1] = k * 0.75 * Math.sin(x * 0.37 - t * 1.7 + z * 0.23); out[2] = k * (0.9 + 1.2 * Math.sin(x * 0.27 - t * 1.1 + y * 0.4));
  return out;
}

export class Cloth {
  readonly count: number;
  readonly pos: Float32Array;
  private vel: Float32Array;
  private old: Float32Array;
  private fixed: Uint8Array;
  readonly start: number[] = [];
  private across: Float32Array[] = [];
  private down: Float32Array[] = [];
  private w: V3 = [0, 0, 0];

  constructor(readonly sheets: readonly Sheet[]) {
    let n = 0;
    for (const s of sheets) { this.start.push(n); n += s.cols * s.rows; }
    this.count = n;
    this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3); this.old = new Float32Array(n * 3); this.fixed = new Uint8Array(n);
    sheets.forEach((s, k) => {
      const o = this.start[k], id = (c: number, r: number) => o + r * s.cols + c, dist = (a: number, b: number) => Math.hypot(this.pos[a * 3] - this.pos[b * 3], this.pos[a * 3 + 1] - this.pos[b * 3 + 1], this.pos[a * 3 + 2] - this.pos[b * 3 + 2]);
      for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) { this.pos.set(s.at(c, r), id(c, r) * 3); this.fixed[id(c, r)] = s.pinned(c, r) ? 1 : 0; }
      const h = new Float32Array(s.cols * s.rows), v = new Float32Array(s.cols * s.rows), slack = s.slack ?? 1;
      for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) { if (c + 1 < s.cols) h[r * s.cols + c] = dist(id(c, r), id(c + 1, r)) * slack; if (r + 1 < s.rows) v[r * s.cols + c] = dist(id(c, r), id(c, r + 1)) * (s.slack && s.slack < 1.03 ? s.slack : 1); }
      this.across.push(h); this.down.push(v);
    });
    this.old.set(this.pos);
  }

  /** Moves a held point, for example by its winch. */
  hold(sheet: number, c: number, r: number, x: number, y: number, z: number) { const i = (this.start[sheet] + r * this.sheets[sheet].cols + c) * 3; this.pos[i] = x; this.pos[i + 1] = y; this.pos[i + 2] = z; }

  step(dt: number, time: number, strength: number) {
    const { pos: p, vel: v, old, fixed, w } = this, keep = Math.exp(-dt * 0.5);
    this.sheets.forEach((s, k) => {
      const o = this.start[k], C = s.cols, R = s.rows, light = DRAG / (s.weight ?? 1);
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
        const i = o + r * C + c, a = i * 3;
        old[a] = p[a]; old[a + 1] = p[a + 1]; old[a + 2] = p[a + 2];
        if (fixed[i]) continue;
        // Cloth only feels the wind that hits it square on: the part along its normal.
        const l = (c ? i - 1 : i) * 3, q = (c + 1 < C ? i + 1 : i) * 3, u = (r ? i - C : i) * 3, d = (r + 1 < R ? i + C : i) * 3;
        const ax = p[q] - p[l], ay = p[q + 1] - p[l + 1], az = p[q + 2] - p[l + 2], bx = p[d] - p[u], by = p[d + 1] - p[u + 1], bz = p[d + 2] - p[u + 2];
        let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const m = Math.hypot(nx, ny, nz) || 1; nx /= m; ny /= m; nz /= m;
        windAt(p[a], p[a + 1], p[a + 2], time, strength, w);
        const rx = w[0] - v[a], ry = w[1] - v[a + 1], rz = w[2] - v[a + 2], f = (rx * nx + ry * ny + rz * nz) * light * dt;
        v[a] = (v[a] + nx * f + rx * 0.12 * dt) * keep; v[a + 1] = (v[a + 1] + ny * f - GRAVITY * dt) * keep; v[a + 2] = (v[a + 2] + nz * f + rz * 0.12 * dt) * keep;
        p[a] += v[a] * dt; p[a + 1] += v[a + 1] * dt; p[a + 2] += v[a + 2] * dt;
      }
      const H = this.across[k], V = this.down[k];
      for (let pass = 0; pass < PASSES; pass++) for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
        const j = r * C + c, i = o + j;
        if (r + 1 < R) this.thread(i, i + C, V[j], 1);
        // Along the hem the cloth may bunch up freely but never stretch.
        if (c + 1 < C) this.thread(i, i + 1, H[j], 0.25);
      }
      for (let i = o; i < o + C * R; i++) if (!fixed[i]) { const a = i * 3, k2 = 1 / dt; for (let e = 0; e < 3; e++) { const nv = (p[a + e] - old[a + e]) * k2; v[a + e] = Math.max(-14, Math.min(14, nv)); } }
    });
  }
  private thread(i: number, j: number, rest: number, push: number) {
    const p = this.pos, a = i * 3, b = j * 3, fi = this.fixed[i], fj = this.fixed[j];
    if (fi && fj) return;
    const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], d = Math.sqrt(x * x + y * y + z * z) || 1e-6;
    let k = (d - rest) / d; if (k < 0) k *= push;
    const s = fi || fj ? k : k * 0.5;
    if (!fi) { p[a] += x * s; p[a + 1] += y * s; p[a + 2] += z * s; }
    if (!fj) { p[b] -= x * s; p[b + 1] -= y * s; p[b + 2] -= z * s; }
  }
}
