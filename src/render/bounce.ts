/**
 * Light that comes back from walls and floor. Every beam that lands turns its landing spot into a small lamp of the wall's
 * colour, and a coarse grid of points in the room adds all of them up, with the direction they come from. Surfaces read the grid.
 */
import * as THREE from 'three';

const NX = 9, NY = 5, NZ = 20, CELLS = NX * NY * NZ;
export interface Source { x: number; y: number; z: number; nx: number; ny: number; nz: number; r: number; g: number; b: number }

export class Bounce {
  /** One per colour channel: x, y, z = where the light comes from, w = how much on average. */
  readonly red = grid(); readonly green = grid(); readonly blue = grid();
  readonly min = new THREE.Vector3();
  readonly size = new THREE.Vector3(1, 1, 1);
  private sum = new Float32Array(CELLS * 12);
  private turn = 0;
  private sources = new Float32Array(9 * 256);
  private count = 0;

  setBounds(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) { this.min.set(x0, y0, z0); this.size.set(x1 - x0, y1 - y0, z1 - z0); this.sum.fill(0); this.turn = 0; }
  begin() { this.count = 0; }
  /** A patch that sends light out around its normal; a zero normal sends it everywhere. */
  add(x: number, y: number, z: number, nx: number, ny: number, nz: number, r: number, g: number, b: number) { if (this.count < 256 && r + g + b > 1e-4) this.sources.set([x, y, z, nx, ny, nz, r, g, b], this.count++ * 9); }

  /** Half of the grid per frame, blended over a few frames: cheaper, and light that bounces is soft in time as well. */
  update(dt: number) {
    const { sources: s, sum, min, size } = this, k = 1 - Math.exp(-dt * 2 * 22), half = (this.turn ^= 1), acc = new Float32Array(12);
    for (let z = half; z < NZ; z += 2) for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
      const px = min.x + (size.x * (x + 0.5)) / NX, py = min.y + (size.y * (y + 0.5)) / NY, pz = min.z + (size.z * (z + 0.5)) / NZ;
      acc.fill(0);
      for (let i = 0, o = 0; i < this.count; i++, o += 9) {
        const dx = s[o] - px, dy = s[o + 1] - py, dz = s[o + 2] - pz, d2 = dx * dx + dy * dy + dz * dz + 0.6, d = Math.sqrt(d2), nx = s[o + 3], ny = s[o + 4], nz = s[o + 5], every = nx === 0 && ny === 0 && nz === 0;
        const w = (every ? 0.25 : Math.max(0, -(dx * nx + dy * ny + dz * nz) / d) * 0.95 + 0.05) / d2, a = (w * 1.0) / d;
        for (let c = 0; c < 3; c++) { const e = s[o + 6 + c], j = c * 4; acc[j] += dx * a * e; acc[j + 1] += dy * a * e; acc[j + 2] += dz * a * e; acc[j + 3] += w * e; }
      }
      const at = (z * NY + y) * NX + x;
      for (let c = 0; c < 3; c++) { const data = [this.red, this.green, this.blue][c].image.data as Uint16Array; for (let j = 0; j < 4; j++) { const q = at * 12 + c * 4 + j; sum[q] += (acc[c * 4 + j] - sum[q]) * k; data[at * 4 + j] = THREE.DataUtils.toHalfFloat(sum[q]); } }
    }
    this.red.needsUpdate = this.green.needsUpdate = this.blue.needsUpdate = true;
  }
}
function grid() {
  const t = new THREE.Data3DTexture(new Uint16Array(CELLS * 4), NX, NY, NZ);
  t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
