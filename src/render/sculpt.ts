/** Smooth surfaces from a distance field (surface nets), with ambient shade and hidden light baked into the vertices. */
import * as THREE from 'three';

/** Distance to the nearest surface, positive in the air. */
export type Field = (x: number, y: number, z: number) => number;
/** A hidden lamp. Channel 0 is the main colour of the place, 1 the second one, 2 daylight. */
export interface Hidden { x: number; y: number; z: number; channel: 0 | 1 | 2; power: number; reach: number }

export function sculpt(field: Field, lo: [number, number, number], hi: [number, number, number], cell: number, look: { c: [number, number, number]; rough: number }, lamps: readonly Hidden[]): THREE.BufferGeometry {
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1;
  const f = new Float32Array(nx * ny * nz), at = (x: number, y: number, z: number) => (z * ny + y) * nx + x;
  for (let z = 0, i = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) f[i] = field(lo[0] + x * cell, lo[1] + y * cell, lo[2] + z * cell);
  const id = new Int32Array(f.length).fill(-1), pos: number[] = [], idx: number[] = [];
  const corner = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1], edges: [number, number][] = [];
  for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) edges.push([a, a | b]);
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const o = at(x, y, z);
    let mask = 0;
    for (let k = 0; k < 8; k++) if (f[o + corner[k]] < 0) mask |= 1 << k;
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of edges) {
      const u = f[o + corner[a]], v = f[o + corner[b]];
      if (u < 0 === v < 0) continue;
      const t = u / (u - v), d = a ^ b;
      sx += (a & 1) + (d === 1 ? t : 0); sy += ((a >> 1) & 1) + (d === 2 ? t : 0); sz += (a >> 2) + (d === 4 ? t : 0); n++;
    }
    id[o] = pos.length / 3;
    pos.push(lo[0] + (x + sx / n) * cell, lo[1] + (y + sy / n) * cell, lo[2] + (z + sz / n) * cell);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const s = f[at(x, y, z)] < 0;
    if (s !== f[at(x + 1, y, z)] < 0) quad(id[at(x, y - 1, z - 1)], id[at(x, y, z - 1)], id[at(x, y, z)], id[at(x, y - 1, z)], !s);
    if (s !== f[at(x, y + 1, z)] < 0) quad(id[at(x - 1, y, z - 1)], id[at(x - 1, y, z)], id[at(x, y, z)], id[at(x, y, z - 1)], !s);
    if (s !== f[at(x, y, z + 1)] < 0) quad(id[at(x - 1, y - 1, z)], id[at(x, y - 1, z)], id[at(x, y, z)], id[at(x - 1, y, z)], !s);
  }
  const n = pos.length / 3, normal = new Float32Array(n * 3), albedo = new Float32Array(n * 3), surface = new Float32Array(n * 3), glow = new Float32Array(n * 3), e = 0.06;
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], d = field(x, y, z);
    let gx = field(x + e, y, z) - d, gy = field(x, y + e, z) - d, gz = field(x, y, z + e) - d;
    const l = Math.hypot(gx, gy, gz) || 1;
    gx /= l; gy /= l; gz /= l;
    normal.set([gx, gy, gz], i * 3);
    albedo.set(look.c, i * 3);
    // How open the place is: deep folds stay dark.
    let open = 0;
    for (const s of [0.5, 1.2, 2.6]) open += Math.min(1, Math.max(0, field(x + gx * s, y + gy * s, z + gz * s) / s)) / 3;
    surface.set([look.rough, 0, 0.25 + 0.75 * open], i * 3);
    for (const q of lamps) {
      let lx = q.x - x, ly = q.y - y, lz = q.z - z;
      const r = Math.hypot(lx, ly, lz);
      if (r > q.reach) continue;
      lx /= r; ly /= r; lz /= r;
      const nl = lx * gx + ly * gy + lz * gz;
      if (nl <= 0) continue;
      let clear = 1;
      for (let k = 1; k <= 7 && clear > 0; k++) { const t = 0.25 + (r - 0.5) * (k / 8); clear = Math.min(clear, field(x + lx * t, y + ly * t, z + lz * t) / (0.09 * t) + 0.35); }
      if (clear > 0) glow[i * 3 + q.channel] += (q.power * nl * Math.min(1, clear) * (1 - r / q.reach) ** 2) / (r * r + 5);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, a] of [['position', new Float32Array(pos)], ['normal', normal], ['aAlbedo', albedo], ['aSurface', surface], ['aGlow', glow]] as const) g.setAttribute(name, new THREE.BufferAttribute(a, 3));
  g.setIndex(idx);
  return g;
}
