/** Baked seamless 2D tiling relief maps packed into one DataArrayTexture (512x512x11), built once at start-up. */
import * as THREE from 'three';

export interface ReliefMaps {
  /** Layers: 0 brickColor, 1 brickNorm, 2 slab, 3 board, 4 scuff, 5 plaster, 6 ground, 7 asphalt, 8 rock, 9 weave, 10 salt, 11 ashlar. */
  array: THREE.DataArrayTexture;
  macro: THREE.DataTexture;
}

const fract = (x: number) => x - Math.floor(x);
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Periodic 2D value noise on a power-of-two lattice. */
function makeNoise(period: number, seed: number) {
  const mask = period - 1, v = new Float32Array(period * period);
  let s = seed * 7919 + 1;
  for (let i = 0; i < v.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    v[i] = ((s >>> 8) & 0xffff) / 0xffff;
  }
  return (u: number, w: number) => {
    const fx = (u - Math.floor(u)) * period, fy = (w - Math.floor(w)) * period;
    const x0 = fx | 0, y0 = fy | 0, x1 = (x0 + 1) & mask, y1 = (y0 + 1) & mask;
    let tx = fx - x0, ty = fy - y0;
    tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const r0 = y0 * period, r1 = y1 * period;
    const a = v[r0 + x0] + (v[r0 + x1] - v[r0 + x0]) * tx;
    const b = v[r1 + x0] + (v[r1 + x1] - v[r1 + x0]) * tx;
    return a + (b - a) * ty;
  };
}

export function createReliefMaps(noise: THREE.Data3DTexture): ReliefMaps {
  const N = 512, mask = N - 1, LAYERS = 12, stride = N * N * 4;
  const atlas = new Uint8Array(stride * LAYERS);
  const H = new Float32Array(N * N);
  const layer = (k: number) => atlas.subarray(k * stride, (k + 1) * stride);

  const bakeSlopes = (dst: Uint8Array, invDu: number, invDv: number, scale: number) => {
    for (let y = 0; y < N; y++) {
      const ym = ((y - 1) & mask) * N, yp = ((y + 1) & mask) * N, y0 = y * N;
      for (let x = 0; x < N; x++) {
        const dhdu = (H[y0 + ((x + 1) & mask)] - H[y0 + ((x - 1) & mask)]) * invDu;
        const dhdv = (H[yp + x] - H[ym + x]) * invDv;
        const o = (y0 + x) * 4;
        dst[o] = (clamp01(0.5 + dhdu * scale) * 255) | 0;
        dst[o + 1] = (clamp01(0.5 + dhdv * scale) * 255) | 0;
      }
    }
  };

  // Layer 0 & 1 — Brick: 8 x 24 courses = 2.096 m x 2.112 m
  const bCol = layer(0), bNorm = layer(1);
  const n8a = makeNoise(8, 1), n16a = makeNoise(16, 2), n32a = makeNoise(32, 3), n64a = makeNoise(64, 4);
  const n4b = makeNoise(4, 5), n8b = makeNoise(8, 6), n16b = makeNoise(16, 7), n32b = makeNoise(32, 8);
  for (let y = 0; y < N; y++) {
    const by = (y + 0.5) / N, qy = by * 24, row = qy | 0, fy = (qy - row - 0.5) * 0.088, y0 = y * N;
    const shift = (row & 1) * 0.5 + 0.06 * Math.sin(row * 7.3);
    for (let x = 0; x < N; x++) {
      const bx = (x + 0.5) / N, qx = bx * 8 + shift, ix = Math.floor(qx), col = ((ix % 8) + 8) % 8;
      const fx = (qx - ix - 0.5) * 0.262;
      const r1 = fract(Math.sin(col * 12.99 + row * 78.23) * 43758.5), r2 = fract(r1 * 57.31);
      const rough = n8a(bx, by) * 0.55 + n16a(bx, by) * 0.3 + n32a(bx, by) * 0.15;
      const grit = n32a(bx + 0.17, by + 0.31) * 0.5 + n64a(bx, by) * 0.5;
      const chipN = n4b(bx, by) * 0.4 + n8b(bx, by) * 0.4 + n16b(bx, by) * 0.2;
      const ex = 0.1245 - Math.abs(fx) - (rough - 0.45) * 0.011;
      const ey = 0.0385 - Math.abs(fy) - (rough - 0.45) * 0.011;
      const edge = ex < ey ? ex : ey, mortar = 1 - smooth(-0.0015, 0.003, edge);
      const chip = smooth(0.6, 0.72, chipN) * 0.004;
      const face = 0.011 + 0.006 * (r1 - 0.5) + (fx * (r2 - 0.5) + fy * (r1 - 0.5)) * 0.045 + (rough - 0.5) * 0.004 + (grit - 0.5) * 0.0018 - chip;
      const idx = y0 + x, o = idx * 4;
      H[idx] = face * smooth(0, 0.007, edge) * (1 - mortar) + 0.0015 * grit * mortar;
      bNorm[o + 2] = (grit * 255) | 0;
      bNorm[o + 3] = 255;
      const one = fract(Math.sin(col * 39.3 + row * 11.1) * 24634.6), two = fract(one * 91.7);
      let cr = 0.27 + (0.36 - 0.27) * one, cg = 0.085 + (0.15 - 0.085) * one, cb = 0.048 + (0.085 - 0.048) * one;
      if (two >= 0.88) { cr = 0.13; cg = 0.055; cb = 0.046; }
      if (one >= 0.95) { cr = 0.36; cg = 0.19; cb = 0.12; }
      const varC = 0.75 + 0.5 * (n16b(bx + 0.4, by + 0.2) * 0.6 + n32b(bx, by) * 0.4);
      const mg = 0.6 + 0.5 * grit;
      const ar = cr * varC * (1 - mortar) + 0.27 * mg * mortar;
      const ag = cg * varC * (1 - mortar) + 0.235 * mg * mortar;
      const ab = cb * varC * (1 - mortar) + 0.2 * mg * mortar;
      bCol[o] = (Math.sqrt(clamp01(ar)) * 255) | 0;
      bCol[o + 1] = (Math.sqrt(clamp01(ag)) * 255) | 0;
      bCol[o + 2] = (Math.sqrt(clamp01(ab)) * 255) | 0;
      bCol[o + 3] = (mortar * 255) | 0;
    }
  }
  bakeSlopes(bNorm, N / (2 * 2.096), N / (2 * 2.112), 0.25);

  // Layer 2 — Worn concrete slab: 6.4 m x 6.4 m
  const sData = layer(2);
  const s2 = makeNoise(2, 11), s4 = makeNoise(4, 12), s8 = makeNoise(8, 13), s16 = makeNoise(16, 14), s32 = makeNoise(32, 15), s64 = makeNoise(64, 16);
  const s8b = makeNoise(8, 17), s16b = makeNoise(16, 18);
  for (let y = 0; y < N; y++) {
    const v = (y + 0.5) / N, y0 = y * N;
    for (let x = 0; x < N; x++) {
      const u = (x + 0.5) / N;
      const c1 = s2(u, v) * 0.6 + s4(u, v) * 0.4, c2 = s8(u, v) * 0.6 + s16(u, v) * 0.4;
      const crack = 1 - smooth(0, 0.035, Math.abs(c1 - 0.5 + 0.06 * (c2 - 0.5)));
      const low = s8b(u, v) * 0.55 + s16b(u, v) * 0.3 + s32(u, v) * 0.15;
      const grit = s32(u + 0.23, v + 0.41) * 0.5 + s64(u, v) * 0.5;
      const idx = y0 + x, o = idx * 4;
      H[idx] = grit * 0.0016 + low * 0.007 - crack * 0.006;
      sData[o + 2] = (clamp01(low) * 255) | 0;
      sData[o + 3] = (clamp01(grit) * 255) | 0;
    }
  }
  bakeSlopes(sData, N / (2 * 6.4), N / (2 * 6.4), 1.0);

  // Layer 3 — Timber boards: 16 boards x 0.14 m = 2.24 m x 2.24 m
  const tData = layer(3);
  const t8 = makeNoise(8, 20), t16 = makeNoise(16, 21), t32 = makeNoise(32, 22);
  for (let y = 0; y < N; y++) {
    const v = (y + 0.5) / N, q = v * 16, id = q | 0, f = Math.abs(q - id - 0.5);
    const gap = smooth(0.468, 0.488, f), y0 = y * N;
    for (let x = 0; x < N; x++) {
      const u = (x + 0.5) / N;
      const grain = t8(u + id * 0.37, v * 4 + id * 0.13) * 0.45 + t16(u * 2 + id * 0.37, v * 8 + id * 0.13) * 0.35 + t32(u * 4, v * 16) * 0.2;
      const idx = y0 + x, o = idx * 4;
      H[idx] = (grain - 0.5) * 0.0022 - f * f * 0.006 - gap * 0.006;
      tData[o + 2] = (clamp01(grain) * 255) | 0;
      tData[o + 3] = (gap * 255) | 0;
    }
  }
  bakeSlopes(tData, N / (2 * 2.24), N / (2 * 2.24), 0.5);

  // Layer 4 — Scuffed stage black / speaker tolex: 0.45 m x 0.45 m
  const kData = layer(4);
  const k8 = makeNoise(8, 33), k16 = makeNoise(16, 30), k32 = makeNoise(32, 31), k64 = makeNoise(64, 32);
  for (let y = 0; y < N; y++) {
    const v = (y + 0.5) / N, y0 = y * N;
    for (let x = 0; x < N; x++) {
      const u = (x + 0.5) / N;
      const pebble = k64(u, v) * 0.6 + k32(u + 0.13, v + 0.27) * 0.4;
      const scuff = smooth(0.54, 0.74, k8(u * 2, v) * 0.5 + k16(u * 2, v * 0.5) * 0.5);
      const scratch = smooth(0.76, 0.86, k32(u * 4, v * 0.5) * 0.6 + k64(u, v * 2) * 0.4);
      const idx = y0 + x, o = idx * 4;
      H[idx] = (pebble - 0.5) * 0.0022 * (1 - 0.45 * scuff) - scratch * 0.0008;
      kData[o + 2] = (clamp01(pebble) * 255) | 0;
      kData[o + 3] = (clamp01(Math.max(scuff, scratch * 0.9)) * 255) | 0;
    }
  }
  bakeSlopes(kData, N / (2 * 0.45), N / (2 * 0.45), 0.85);

  // Layer 5 — Architectural concrete / plaster / clay: 3.2 m x 3.2 m
  const pData = layer(5);
  const p4 = makeNoise(4, 40), p8 = makeNoise(8, 41), p16 = makeNoise(16, 42), p32 = makeNoise(32, 43), p64 = makeNoise(64, 44);
  for (let y = 0; y < N; y++) {
    const v = (y + 0.5) / N, y0 = y * N;
    for (let x = 0; x < N; x++) {
      const u = (x + 0.5) / N;
      const mottle = p4(u, v) * 0.5 + p8(u, v) * 0.35 + p16(u, v) * 0.15;
      const fine = p32(u, v) * 0.55 + p64(u, v) * 0.45;
      const pit = smooth(0.72, 0.84, p64(u + 0.31, v + 0.19)) * 0.004;
      const idx = y0 + x, o = idx * 4;
      H[idx] = (mottle - 0.5) * 0.0075 + (fine - 0.5) * 0.003 - pit;
      pData[o + 2] = (clamp01(fine) * 255) | 0;
      pData[o + 3] = (clamp01(mottle) * 255) | 0;
    }
  }
  bakeSlopes(pData, N / (2 * 3.2), N / (2 * 3.2), 1.3);

  // Layer 6 — Grass tufts, trodden earth clods & small pebbles: 1.2 m x 1.2 m
  const gData = layer(6);
  const g8 = makeNoise(8, 51), g16 = makeNoise(16, 52), g32 = makeNoise(32, 53), g64 = makeNoise(64, 54), g128 = makeNoise(128, 55);
  // Pre-scatter 56 small rounded pebbles periodically across the 1.2 m tile.
  const PN = 56, px = new Float32Array(PN), py = new Float32Array(PN), pr = new Float32Array(PN);
  let ps = 44721;
  for (let i = 0; i < PN; i++) {
    ps = (Math.imul(ps, 1664525) + 1013904223) | 0; px[i] = ((ps >>> 8) & 0xffff) / 0xffff;
    ps = (Math.imul(ps, 1664525) + 1013904223) | 0; py[i] = ((ps >>> 8) & 0xffff) / 0xffff;
    ps = (Math.imul(ps, 1664525) + 1013904223) | 0; pr[i] = 0.009 + 0.016 * ((((ps >>> 8) & 0xffff) / 0xffff) ** 1.6);
  }
  for (let y = 0; y < N; y++) {
    const v = (y + 0.5) / N, y0 = y * N;
    for (let x = 0; x < N; x++) {
      const u = (x + 0.5) / N;
      const clod = g8(u, v) * 0.4 + g16(u, v) * 0.35 + g32(u, v) * 0.25;
      // Anisotropic grass blades: stretched in two directions to form crisp tufts.
      const b1 = g64(u * 2.0, v * 0.5 + 0.13) * 0.5 + g128(u * 2.0, v * 0.5) * 0.5;
      const b2 = g64(u * 0.5 + 0.37, v * 2.0) * 0.5 + g128(u * 0.5, v * 2.0) * 0.5;
      const tuft = smooth(0.32, 0.72, Math.max(b1, b2) * 0.7 + g32(u, v) * 0.3);
      let peb = 0;
      for (let i = 0; i < PN; i++) {
        let dx = u - px[i]; if (dx > 0.5) dx -= 1; else if (dx < -0.5) dx += 1;
        let dy = v - py[i]; if (dy > 0.5) dy -= 1; else if (dy < -0.5) dy += 1;
        const r = pr[i], d2 = dx * dx + dy * dy;
        if (d2 < r * r) { const h = Math.sqrt(1 - d2 / (r * r)); if (h > peb) peb = h; }
      }
      const idx = y0 + x, o = idx * 4;
      H[idx] = (clod - 0.5) * 0.008 + tuft * 0.009 + peb * 0.014;
      gData[o + 2] = (clamp01(peb > 0.05 ? 0.65 + 0.35 * peb : tuft * 0.72 + clod * 0.28) * 255) | 0;
      gData[o + 3] = (clamp01(peb > 0.05 ? 0.75 + 0.25 * peb : clod * 0.65) * 255) | 0;
    }
  }
  bakeSlopes(gData, N / (2 * 1.2), N / (2 * 1.2), 0.35);

  // Layer 7 — Asphalt / city road: 3.0 m x 3.0 m
  const aData = layer(7);
  const a4 = makeNoise(4, 60), a8 = makeNoise(8, 61), a32 = makeNoise(32, 62), a64 = makeNoise(64, 63), a128 = makeNoise(128, 64);
  for (let y = 0; y < N; y++) {
    const v = (y + 0.5) / N, y0 = y * N;
    for (let x = 0; x < N; x++) {
      const u = (x + 0.5) / N;
      const agg = a64(u, v) * 0.45 + a128(u, v) * 0.55;
      const c1 = a4(u, v) * 0.6 + a8(u, v) * 0.4;
      const crack = 1 - smooth(0, 0.022, Math.abs(c1 - 0.5 + 0.05 * (a32(u, v) - 0.5)));
      const idx = y0 + x, o = idx * 4;
      H[idx] = (agg - 0.5) * 0.0038 + (a8(u + 0.3, v + 0.1) - 0.5) * 0.0045 - crack * 0.005;
      aData[o + 2] = (clamp01(agg) * 255) | 0;
      aData[o + 3] = (clamp01(crack) * 255) | 0;
    }
  }
  bakeSlopes(aData, N / (2 * 3.0), N / (2 * 3.0), 0.75);

  // Layer 8 — Stratified sandstone / carved stone: 4.0 m x 4.0 m
  const rData = layer(8);
  const r4 = makeNoise(4, 70), r8 = makeNoise(8, 71), r16 = makeNoise(16, 72), r32 = makeNoise(32, 73), r64 = makeNoise(64, 74);
  for (let y = 0; y < N; y++) {
    const v = (y + 0.5) / N, y0 = y * N;
    for (let x = 0; x < N; x++) {
      const u = (x + 0.5) / N;
      const warp = (r4(u, v) - 0.5) * 0.18 + (r8(u, v) - 0.5) * 0.07;
      const sy = v + warp;
      const strata = 0.5 + 0.3 * Math.sin(sy * Math.PI * 12) + 0.2 * Math.sin(sy * Math.PI * 26 + 1.3);
      const grain = r32(u, v) * 0.5 + r64(u, v) * 0.5;
      const ledge = r16(u, sy * 2) * 0.6 + strata * 0.4;
      const crevice = 1 - smooth(0.16, 0.34, ledge);
      const idx = y0 + x, o = idx * 4;
      H[idx] = ledge * 0.018 + (grain - 0.5) * 0.004 - crevice * 0.012;
      rData[o + 2] = (clamp01(strata * 0.65 + grain * 0.35) * 255) | 0;
      rData[o + 3] = (clamp01(1 - crevice * 0.55) * 255) | 0;
    }
  }
  bakeSlopes(rData, N / (2 * 4.0), N / (2 * 4.0), 0.4);

  // Layer 9 — Woven cane / perforated acoustic speaker grille: 0.32 m x 0.32 m
  const wData = layer(9);
  const w16 = makeNoise(16, 80);
  for (let y = 0; y < N; y++) {
    const v = (y + 0.5) / N, qy = v * 16, fy = fract(qy) - 0.5, iy = qy | 0, y0 = y * N;
    for (let x = 0; x < N; x++) {
      const u = (x + 0.5) / N, qx = u * 16, fx = fract(qx) - 0.5, ix = qx | 0;
      const over = ((ix + iy) & 1) === 0;
      const a = over ? Math.abs(fy) : Math.abs(fx), b = over ? Math.abs(fx) : Math.abs(fy);
      const strand = (1 - smooth(0.24, 0.44, a)) * (0.6 + 0.4 * Math.cos(b * Math.PI));
      const hole = smooth(0.26, 0.44, Math.min(Math.abs(fx), Math.abs(fy)));
      const idx = y0 + x, o = idx * 4;
      H[idx] = strand * 0.0034 - hole * 0.003;
      wData[o + 2] = (clamp01(0.5 + 0.45 * strand + 0.08 * (w16(u, v) - 0.5)) * 255) | 0;
      wData[o + 3] = (clamp01(1 - hole * 0.82) * 255) | 0;
    }
  }
  bakeSlopes(wData, N / (2 * 0.32), N / (2 * 0.32), 0.55);

  // Layer 10 — Salt crust / polygonal ridges & fractured ice: 3.6 m x 3.6 m (periodic Voronoi, 6x6 cells)
  const lData = layer(10);
  const VC = 6, vx = new Float32Array(VC * VC), vy = new Float32Array(VC * VC);
  let vs = 918273;
  for (let i = 0; i < VC * VC; i++) {
    vs = (Math.imul(vs, 1664525) + 1013904223) | 0; vx[i] = 0.15 + 0.7 * (((vs >>> 8) & 0xffff) / 0xffff);
    vs = (Math.imul(vs, 1664525) + 1013904223) | 0; vy[i] = 0.15 + 0.7 * (((vs >>> 8) & 0xffff) / 0xffff);
  }
  const l32 = makeNoise(32, 90), l64 = makeNoise(64, 91);
  for (let y = 0; y < N; y++) {
    const v = (y + 0.5) / N, gy = v * VC, cy = gy | 0, y0 = y * N;
    for (let x = 0; x < N; x++) {
      const u = (x + 0.5) / N, gx = u * VC, cx = gx | 0;
      let d1 = 9, d2 = 9;
      for (let oy = -1; oy <= 1; oy++) {
        const ny = (cy + oy + VC) % VC, row = ny * VC;
        for (let ox = -1; ox <= 1; ox++) {
          const nx = (cx + ox + VC) % VC, k = row + nx;
          const dx = (cx + ox + vx[k]) - gx, dy = (cy + oy + vy[k]) - gy, dd = dx * dx + dy * dy;
          if (dd < d1) { d2 = d1; d1 = dd; } else if (dd < d2) d2 = dd;
        }
      }
      const edge = Math.sqrt(d2) - Math.sqrt(d1);
      const ridge = 1 - smooth(0.02, 0.12, edge);
      const crystal = l32(u, v) * 0.45 + l64(u, v) * 0.55;
      const idx = y0 + x, o = idx * 4;
      H[idx] = ridge * 0.008 + (crystal - 0.5) * 0.0022;
      lData[o + 2] = (clamp01(ridge) * 255) | 0;
      lData[o + 3] = (clamp01(crystal) * 255) | 0;
    }
  }
  bakeSlopes(lData, N / (2 * 3.6), N / (2 * 3.6), 0.6);

  // Layer 11 — Cut ashlar stone blocks with recessed joints & chiseled grain: 2.4 m x 2.4 m (4 x 8 courses)
  const hData = layer(11);
  const h16 = makeNoise(16, 100), h32 = makeNoise(32, 101), h64 = makeNoise(64, 102), h128 = makeNoise(128, 103);
  for (let y = 0; y < N; y++) {
    const v = (y + 0.5) / N, qy = v * 8, row = qy | 0, fy = (qy - row - 0.5) * 0.30, y0 = y * N;
    const shift = (row & 1) * 0.5 + 0.08 * Math.sin(row * 5.7);
    for (let x = 0; x < N; x++) {
      const u = (x + 0.5) / N, qx = u * 4 + shift, ix = Math.floor(qx), col = ((ix % 4) + 4) % 4;
      const fx = (qx - ix - 0.5) * 0.60;
      const r1 = fract(Math.sin(col * 23.17 + row * 61.73) * 31942.7), r2 = fract(r1 * 43.91);
      const grain = h32(u, v) * 0.35 + h64(u, v) * 0.4 + h128(u, v) * 0.25;
      const rough = h16(u, v) * 0.6 + h32(u + 0.2, v + 0.4) * 0.4;
      const ex = 0.292 - Math.abs(fx) - (rough - 0.5) * 0.008;
      const ey = 0.142 - Math.abs(fy) - (rough - 0.5) * 0.008;
      const edge = ex < ey ? ex : ey, joint = 1 - smooth(-0.002, 0.006, edge);
      const bevel = smooth(0, 0.018, edge);
      const face = 0.012 + 0.004 * (r1 - 0.5) + (fx * (r2 - 0.5) + fy * (r1 - 0.5)) * 0.018 + (grain - 0.5) * 0.0032;
      const idx = y0 + x, o = idx * 4;
      H[idx] = face * bevel * (1 - joint) + 0.001 * grain * joint;
      hData[o + 2] = (clamp01((0.78 + 0.42 * r1) * (0.72 + 0.56 * grain)) * 255) | 0;
      hData[o + 3] = (clamp01(1 - joint * 0.74) * 255) | 0;
    }
  }
  bakeSlopes(hData, N / (2 * 2.4), N / (2 * 2.4), 0.42);

  const array = new THREE.DataArrayTexture(atlas, N, N, LAYERS);
  array.format = THREE.RGBAFormat;
  array.type = THREE.UnsignedByteType;
  array.wrapS = array.wrapT = THREE.RepeatWrapping;
  array.minFilter = THREE.LinearMipmapLinearFilter;
  array.magFilter = THREE.LinearFilter;
  array.generateMipmaps = true;
  array.anisotropy = 4;
  array.needsUpdate = true;

  // 2D slices of the shared 3D noise volume (z = 0.9 salt, 0.1 macro puddles, 0.3 damp, 0.7 stain).
  const img = noise.image as { data: Uint8Array; width: number; height: number; depth: number };
  const MN = img.width, mData = new Uint8Array(MN * MN * 4), nSrc = img.data, slice = MN * MN * 4;
  const sampleZ = (zNorm: number, ch: number) => {
    const fz = zNorm * MN - 0.5, z0 = ((Math.floor(fz) % MN) + MN) % MN, z1 = (z0 + 1) % MN, t = fz - Math.floor(fz);
    const base0 = z0 * slice, base1 = z1 * slice;
    for (let i = 0; i < MN * MN; i++) {
      const o = i * 4;
      mData[o + ch] = (nSrc[base0 + o] + (nSrc[base1 + o] - nSrc[base0 + o]) * t + 0.5) | 0;
    }
  };
  sampleZ(0.9, 0);
  sampleZ(0.1, 1);
  sampleZ(0.3, 2);
  sampleZ(0.7, 3);
  const macro = new THREE.DataTexture(mData, MN, MN, THREE.RGBAFormat, THREE.UnsignedByteType);
  macro.wrapS = macro.wrapT = THREE.RepeatWrapping;
  macro.minFilter = macro.magFilter = THREE.LinearFilter;
  macro.needsUpdate = true;

  return { array, macro };
}
