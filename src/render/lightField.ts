import * as THREE from 'three';
import { CELL_TEXELS, GRID, MAX_LIGHTS, SLABS } from './glsl';

export const SLAB_HEIGHT = 3.6;
const PER_CELL = CELL_TEXELS * 4;

/** Every spotlight in one texture, plus a 3D grid telling each pixel which of them can reach it. */
export class LightField {
  readonly data = new Float32Array(MAX_LIGHTS * 16);
  readonly texture = new THREE.DataTexture(this.data, 4, MAX_LIGHTS, THREE.RGBAFormat, THREE.FloatType);
  private cells = new Uint8Array(GRID * GRID * SLABS * PER_CELL).fill(255);
  private fill = new Uint8Array(GRID * GRID * SLABS);
  private prevFill = new Uint8Array(GRID * GRID * SLABS);
  readonly grid = new THREE.DataTexture(this.cells, GRID * CELL_TEXELS, GRID * SLABS, THREE.RGBAFormat, THREE.UnsignedByteType);
  readonly bounds = new THREE.Vector4(-60, -40, GRID / 120, GRID / 120);
  /** Lights that did not fit in a full cell last frame (shown by the performance test). */
  overflow = 0;

  setBounds(minX: number, minZ: number, maxX: number, maxZ: number) {
    this.bounds.set(minX, minZ, GRID / (maxX - minX), GRID / (maxZ - minZ));
  }

  /** `k` is the tangent of the half angle and `z0` the distance from the cone's tip to the lens. */
  set(i: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, k: number, z0: number, len: number, r: number, g: number, b: number, soft: number, gobo: number, angle: number, shadow: number) {
    const d = this.data, o = i * 16;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = k;
    d[o + 4] = dx; d[o + 5] = dy; d[o + 6] = dz; d[o + 7] = len;
    d[o + 8] = r; d[o + 9] = g; d[o + 10] = b; d[o + 11] = z0;
    d[o + 12] = soft; d[o + 13] = gobo; d[o + 14] = angle; d[o + 15] = shadow;
  }

  build(count: number) {
    this.data.fill(0, count * 16);
    const prev = this.prevFill, fill = this.fill, cells = this.cells;
    prev.set(fill);
    fill.fill(0);
    this.overflow = 0;
    const d = this.data, bx = this.bounds.x, by = this.bounds.y, bz = this.bounds.z, bw = this.bounds.w, ch = 1 / bw;
    for (let i = 0; i < count; i++) {
      const o = i * 16;
      if (Math.max(d[o + 8], d[o + 9], d[o + 10]) < 0.5) continue;
      const len = d[o + 7], x0 = d[o], y0 = d[o + 1], z0 = d[o + 2], k = d[o + 3], zTip = d[o + 11];
      const dx = d[o + 4] * len, dy = d[o + 5] * len, dz = d[o + 6] * len, R = (len + zTip) * k;
      for (let s = 0; s < SLABS; s++) {
        // Part of the beam inside this height slab, widened by the beam's own radius.
        const lo = s === 0 ? -1e3 : s * SLAB_HEIGHT, hi = s === SLABS - 1 ? 1e3 : (s + 1) * SLAB_HEIGHT;
        let ta = 0, tb = 1;
        if (Math.abs(dy) > 1e-4) {
          const a = (lo - R - y0) / dy, b = (hi + R - y0) / dy;
          ta = Math.max(0, a < b ? a : b);
          tb = Math.min(1, a > b ? a : b);
        } else if (y0 < lo - R || y0 > hi + R) continue;
        if (ta >= tb) continue;
        // Second pass with the radius the beam really has here: tighter cells, fewer lights per pixel.
        const r = (tb * len + zTip) * k;
        if (Math.abs(dy) > 1e-4) {
          const a = (lo - r - y0) / dy, b = (hi + r - y0) / dy;
          ta = Math.max(ta, a < b ? a : b);
          tb = Math.min(tb, a > b ? a : b);
          if (ta >= tb) continue;
        }
        const za = z0 + dz * ta, zb = z0 + dz * tb, zMin = za < zb ? za : zb, zMax = za > zb ? za : zb;
        const j0 = Math.max(0, Math.floor((zMin - r - by) * bw)), j1 = Math.min(GRID - 1, Math.floor((zMax + r - by) * bw));
        const slabBase = s * GRID;
        for (let j = j0; j <= j1; j++) {
          let ua = ta, ub = tb;
          if (Math.abs(dz) > 1e-4) {
            const zl = by + j * ch - r, zh = zl + ch + 2 * r, a = (zl - z0) / dz, b = (zh - z0) / dz;
            ua = Math.max(ta, a < b ? a : b);
            ub = Math.min(tb, a > b ? a : b);
            if (ua > ub) continue;
          }
          const xa = x0 + dx * ua, xb = x0 + dx * ub, xMin = xa < xb ? xa : xb, xMax = xa > xb ? xa : xb, rr = (ub * len + zTip) * k;
          const i0 = Math.max(0, Math.floor((xMin - rr - bx) * bz)), i1 = Math.min(GRID - 1, Math.floor((xMax + rr - bx) * bz));
          const rowBase = (slabBase + j) * GRID;
          for (let c = i0; c <= i1; c++) {
            const cell = rowBase + c, n = fill[cell];
            if (n >= PER_CELL) { this.overflow++; continue; }
            cells[cell * PER_CELL + n] = i;
            fill[cell] = n + 1;
          }
        }
      }
    }
    // Write a single 255 end-of-list sentinel only where a cell's list shortened or ended.
    for (let cell = 0, total = GRID * GRID * SLABS; cell < total; cell++) {
      const n = fill[cell];
      if (n < PER_CELL && (n > 0 || prev[cell] > 0)) cells[cell * PER_CELL + n] = 255;
    }
    this.texture.needsUpdate = true;
    this.grid.needsUpdate = true;
  }
}
