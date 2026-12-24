/**
 * Light that comes back from walls and floor. Every beam that lands turns its landing spot into a small lamp of the wall's
 * colour, and a coarse grid of points in the room adds all of them up, with the direction they come from. Surfaces read the grid.
 */
import * as THREE from 'three';

const NX = 9, NY = 5, NZ = 20, CELLS = NX * NY * NZ;
export interface Source { x: number; y: number; z: number; nx: number; ny: number; nz: number; r: number; g: number; b: number }

const _f32 = new Float32Array(1);
const _u32 = new Uint32Array(_f32.buffer);
/** Fast float32 to IEEE float16 (flushes subnormals to 0 and clamps overflow). */
function f16(v: number): number {
  _f32[0] = v;
  const x = _u32[0], sign = (x >>> 16) & 0x8000, exp = ((x >>> 23) & 0xff) - 112;
  if (exp <= 0) return sign;
  if (exp >= 31) return sign | 0x7bff;
  return sign | (exp << 10) | ((x >>> 13) & 0x3ff);
}

export class Bounce {
  /** R, G, B grids stacked along Y (3 bands of NY slices): one texture and one upload per frame. */
  readonly texture: THREE.Data3DTexture;
  readonly min = new THREE.Vector3();
  readonly size = new THREE.Vector3(1, 1, 1);
  private sum = new Float32Array(CELLS * 12);
  private data: Uint16Array;
  private px = new Float32Array(NX);
  private py = new Float32Array(NY);
  private pz = new Float32Array(NZ);
  private turn = 0;
  private sources = new Float32Array(9 * 256);
  private count = 0;

  constructor() {
    this.data = new Uint16Array(CELLS * 3 * 4);
    const t = new THREE.Data3DTexture(this.data, NX, NY * 3, NZ);
    t.type = THREE.HalfFloatType;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    this.texture = t;
  }

  setBounds(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    this.min.set(x0, y0, z0);
    this.size.set(x1 - x0, y1 - y0, z1 - z0);
    for (let x = 0; x < NX; x++) this.px[x] = x0 + ((x1 - x0) * (x + 0.5)) / NX;
    for (let y = 0; y < NY; y++) this.py[y] = y0 + ((y1 - y0) * (y + 0.5)) / NY;
    for (let z = 0; z < NZ; z++) this.pz[z] = z0 + ((z1 - z0) * (z + 0.5)) / NZ;
    this.sum.fill(0);
    this.data.fill(0);
    this.texture.needsUpdate = true;
    this.turn = 0;
  }
  begin() { this.count = 0; }
  /** A patch that sends light out around its normal; a zero normal sends it everywhere. */
  add(x: number, y: number, z: number, nx: number, ny: number, nz: number, r: number, g: number, b: number) {
    if (this.count >= 256 || r + g + b <= 1e-4) return;
    const s = this.sources, o = this.count++ * 9;
    s[o] = x; s[o + 1] = y; s[o + 2] = z; s[o + 3] = nx; s[o + 4] = ny; s[o + 5] = nz; s[o + 6] = r; s[o + 7] = g; s[o + 8] = b;
  }

  /** Half of the grid per frame, blended over a few frames: cheaper, and light that bounces is soft in time as well. */
  update(dt: number) {
    const { sources: s, sum, data, px: pX, py: pY, pz: pZ, count } = this;
    const k = 1 - Math.exp(-dt * 2 * 22), half = (this.turn ^= 1), n9 = count * 9;
    const bandStride = NY * NX * 4, zStride = NY * 3 * NX * 4;
    for (let z = half; z < NZ; z += 2) {
      const pz = pZ[z], zTex = z * zStride, zCell = z * NY * NX;
      for (let y = 0; y < NY; y++) {
        const py = pY[y], yTex = zTex + y * NX * 4, yCell = zCell + y * NX;
        for (let x = 0; x < NX; x++) {
          const px = pX[x];
          let r0 = 0, r1 = 0, r2 = 0, r3 = 0, g0 = 0, g1 = 0, g2 = 0, g3 = 0, b0 = 0, b1 = 0, b2 = 0, b3 = 0;
          for (let o = 0; o < n9; o += 9) {
            const dx = s[o] - px, dy = s[o + 1] - py, dz = s[o + 2] - pz;
            const d2 = dx * dx + dy * dy + dz * dz + 0.6, invD = 1 / Math.sqrt(d2);
            const nx = s[o + 3], ny = s[o + 4], nz = s[o + 5];
            let w: number;
            if (nx === 0 && ny === 0 && nz === 0) w = 0.25 / d2;
            else { const dot = -(dx * nx + dy * ny + dz * nz) * invD; w = ((dot > 0 ? dot : 0) * 0.95 + 0.05) / d2; }
            const a = w * invD, ax = dx * a, ay = dy * a, az = dz * a;
            const er = s[o + 6], eg = s[o + 7], eb = s[o + 8];
            r0 += ax * er; r1 += ay * er; r2 += az * er; r3 += w * er;
            g0 += ax * eg; g1 += ay * eg; g2 += az * eg; g3 += w * eg;
            b0 += ax * eb; b1 += ay * eb; b2 += az * eb; b3 += w * eb;
          }
          const q = (yCell + x) * 12, tR = yTex + x * 4, tG = tR + bandStride, tB = tG + bandStride;
          data[tR] = f16((sum[q] += (r0 - sum[q]) * k));
          data[tR + 1] = f16((sum[q + 1] += (r1 - sum[q + 1]) * k));
          data[tR + 2] = f16((sum[q + 2] += (r2 - sum[q + 2]) * k));
          data[tR + 3] = f16((sum[q + 3] += (r3 - sum[q + 3]) * k));
          data[tG] = f16((sum[q + 4] += (g0 - sum[q + 4]) * k));
          data[tG + 1] = f16((sum[q + 5] += (g1 - sum[q + 5]) * k));
          data[tG + 2] = f16((sum[q + 6] += (g2 - sum[q + 6]) * k));
          data[tG + 3] = f16((sum[q + 7] += (g3 - sum[q + 7]) * k));
          data[tB] = f16((sum[q + 8] += (b0 - sum[q + 8]) * k));
          data[tB + 1] = f16((sum[q + 9] += (b1 - sum[q + 9]) * k));
          data[tB + 2] = f16((sum[q + 10] += (b2 - sum[q + 10]) * k));
          data[tB + 3] = f16((sum[q + 11] += (b3 - sum[q + 11]) * k));
        }
      }
    }
    this.texture.needsUpdate = true;
  }
}
