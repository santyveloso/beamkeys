/** Baked seamless 2D tiling textures for relief materials (brick, worn concrete, timber), built once at start-up. */
import * as THREE from 'three';

export interface ReliefMaps {
  brickColor: THREE.DataTexture;
  brickNorm: THREE.DataTexture;
  slab: THREE.DataTexture;
  board: THREE.DataTexture;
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

function tex2D(data: Uint8Array, size: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export function createReliefMaps(noise: THREE.Data3DTexture): ReliefMaps {
  // Brick: 8 x 24 courses = 2.096 m x 2.112 m
  const BN = 512, bMask = BN - 1, bH = new Float32Array(BN * BN);
  const bCol = new Uint8Array(BN * BN * 4), bNorm = new Uint8Array(BN * BN * 4);
  const n8a = makeNoise(8, 1), n16a = makeNoise(16, 2), n32a = makeNoise(32, 3), n64a = makeNoise(64, 4);
  const n4b = makeNoise(4, 5), n8b = makeNoise(8, 6), n16b = makeNoise(16, 7), n32b = makeNoise(32, 8);
  const bGrit = new Uint8Array(BN * BN);
  for (let y = 0; y < BN; y++) {
    const by = (y + 0.5) / BN, qy = by * 24, row = qy | 0, fy = (qy - row - 0.5) * 0.088;
    const shift = (row & 1) * 0.5 + 0.06 * Math.sin(row * 7.3);
    for (let x = 0; x < BN; x++) {
      const bx = (x + 0.5) / BN, qx = bx * 8 + shift, ix = Math.floor(qx), col = ((ix % 8) + 8) % 8;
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
      const idx = y * BN + x;
      bH[idx] = face * smooth(0, 0.007, edge) * (1 - mortar) + 0.0015 * grit * mortar;
      bGrit[idx] = (grit * 255) | 0;
      const one = fract(Math.sin(col * 39.3 + row * 11.1) * 24634.6), two = fract(one * 91.7);
      let cr = 0.27 + (0.36 - 0.27) * one, cg = 0.085 + (0.15 - 0.085) * one, cb = 0.048 + (0.085 - 0.048) * one;
      if (two >= 0.88) { cr = 0.13; cg = 0.055; cb = 0.046; }
      if (one >= 0.95) { cr = 0.36; cg = 0.19; cb = 0.12; }
      const varC = 0.75 + 0.5 * (n16b(bx + 0.4, by + 0.2) * 0.6 + n32b(bx, by) * 0.4);
      const mg = 0.6 + 0.5 * grit, o = idx * 4;
      const ar = cr * varC * (1 - mortar) + 0.27 * mg * mortar;
      const ag = cg * varC * (1 - mortar) + 0.235 * mg * mortar;
      const ab = cb * varC * (1 - mortar) + 0.2 * mg * mortar;
      bCol[o] = (Math.sqrt(clamp01(ar)) * 255) | 0;
      bCol[o + 1] = (Math.sqrt(clamp01(ag)) * 255) | 0;
      bCol[o + 2] = (Math.sqrt(clamp01(ab)) * 255) | 0;
      bCol[o + 3] = (mortar * 255) | 0;
    }
  }
  const bInvDu = BN / (2 * 2.096), bInvDv = BN / (2 * 2.112);
  for (let y = 0; y < BN; y++) {
    const ym = ((y - 1) & bMask) * BN, yp = ((y + 1) & bMask) * BN, y0 = y * BN;
    for (let x = 0; x < BN; x++) {
      const dhdu = (bH[y0 + ((x + 1) & bMask)] - bH[y0 + ((x - 1) & bMask)]) * bInvDu;
      const dhdv = (bH[yp + x] - bH[ym + x]) * bInvDv;
      const o = (y0 + x) * 4;
      bNorm[o] = (clamp01(0.5 + dhdu * 0.25) * 255) | 0;
      bNorm[o + 1] = (clamp01(0.5 + dhdv * 0.25) * 255) | 0;
      bNorm[o + 2] = bGrit[y0 + x];
      bNorm[o + 3] = 255;
    }
  }

  // Worn concrete slab: 6.4 m x 6.4 m
  const SN = 512, sMask = SN - 1, sH = new Float32Array(SN * SN), sData = new Uint8Array(SN * SN * 4);
  const s2 = makeNoise(2, 11), s4 = makeNoise(4, 12), s8 = makeNoise(8, 13), s16 = makeNoise(16, 14), s32 = makeNoise(32, 15), s64 = makeNoise(64, 16);
  const s8b = makeNoise(8, 17), s16b = makeNoise(16, 18);
  for (let y = 0; y < SN; y++) {
    const v = (y + 0.5) / SN, y0 = y * SN;
    for (let x = 0; x < SN; x++) {
      const u = (x + 0.5) / SN;
      const c1 = s2(u, v) * 0.6 + s4(u, v) * 0.4, c2 = s8(u, v) * 0.6 + s16(u, v) * 0.4;
      const crack = 1 - smooth(0, 0.035, Math.abs(c1 - 0.5 + 0.06 * (c2 - 0.5)));
      const low = s8b(u, v) * 0.55 + s16b(u, v) * 0.3 + s32(u, v) * 0.15;
      const grit = s32(u + 0.23, v + 0.41) * 0.5 + s64(u, v) * 0.5;
      const idx = y0 + x, o = idx * 4;
      sH[idx] = grit * 0.0016 + low * 0.007 - crack * 0.006;
      sData[o + 2] = (clamp01(low) * 255) | 0;
      sData[o + 3] = (clamp01(grit) * 255) | 0;
    }
  }
  const sInvD = SN / (2 * 6.4);
  for (let y = 0; y < SN; y++) {
    const ym = ((y - 1) & sMask) * SN, yp = ((y + 1) & sMask) * SN, y0 = y * SN;
    for (let x = 0; x < SN; x++) {
      const dhdu = (sH[y0 + ((x + 1) & sMask)] - sH[y0 + ((x - 1) & sMask)]) * sInvD;
      const dhdv = (sH[yp + x] - sH[ym + x]) * sInvD;
      const o = (y0 + x) * 4;
      sData[o] = (clamp01(0.5 + dhdu) * 255) | 0;
      sData[o + 1] = (clamp01(0.5 + dhdv) * 255) | 0;
    }
  }

  // Timber boards: 16 boards x 0.14 m = 2.24 m x 2.24 m
  const TN = 256, tMask = TN - 1, tH = new Float32Array(TN * TN), tData = new Uint8Array(TN * TN * 4);
  const t8 = makeNoise(8, 20), t16 = makeNoise(16, 21), t32 = makeNoise(32, 22);
  for (let y = 0; y < TN; y++) {
    const v = (y + 0.5) / TN, q = v * 16, id = q | 0, f = Math.abs(q - id - 0.5);
    const gap = smooth(0.468, 0.488, f), y0 = y * TN;
    for (let x = 0; x < TN; x++) {
      const u = (x + 0.5) / TN;
      const grain = t8(u + id * 0.37, v * 4 + id * 0.13) * 0.45 + t16(u * 2 + id * 0.37, v * 8 + id * 0.13) * 0.35 + t32(u * 4, v * 16) * 0.2;
      const idx = y0 + x, o = idx * 4;
      tH[idx] = (grain - 0.5) * 0.0022 - f * f * 0.006 - gap * 0.006;
      tData[o + 2] = (clamp01(grain) * 255) | 0;
      tData[o + 3] = (gap * 255) | 0;
    }
  }
  const tInvD = TN / (2 * 2.24);
  for (let y = 0; y < TN; y++) {
    const ym = ((y - 1) & tMask) * TN, yp = ((y + 1) & tMask) * TN, y0 = y * TN;
    for (let x = 0; x < TN; x++) {
      const dhdu = (tH[y0 + ((x + 1) & tMask)] - tH[y0 + ((x - 1) & tMask)]) * tInvD;
      const dhdv = (tH[yp + x] - tH[ym + x]) * tInvD;
      const o = (y0 + x) * 4;
      tData[o] = (clamp01(0.5 + dhdu * 0.5) * 255) | 0;
      tData[o + 1] = (clamp01(0.5 + dhdv * 0.5) * 255) | 0;
    }
  }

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

  return { brickColor: tex2D(bCol, BN), brickNorm: tex2D(bNorm, BN), slab: tex2D(sData, SN), board: tex2D(tData, TN), macro };
}
