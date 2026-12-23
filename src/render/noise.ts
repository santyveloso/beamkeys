import * as THREE from 'three';

/** Tileable 3D noise. R: soft clouds, G: finer curls, B and A: unused. Built once at start-up. */
export function createNoiseVolume(N = 48): THREE.Data3DTexture {
  const lattice = (period: number, seed: number) => {
    const v = new Float32Array(period ** 3);
    let s = seed * 7919 + 1;
    for (let i = 0; i < v.length; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) | 0;
      v[i] = ((s >>> 8) & 0xffff) / 0xffff;
    }
    const w = new Float32Array(N), lo = new Int32Array(N), hi = new Int32Array(N);
    for (let i = 0; i < N; i++) {
      const f = (i / N) * period, k = Math.floor(f), t = f - k;
      lo[i] = k;
      hi[i] = (k + 1) % period;
      w[i] = t * t * (3 - 2 * t);
    }
    return (x: number, y: number, z: number) => {
      const at = (a: number, b: number, c: number) => v[(c * period + b) * period + a];
      const X = lo[x], X1 = hi[x], Y = lo[y], Y1 = hi[y], Z = lo[z], Z1 = hi[z], u = w[x], t = w[y], r = w[z];
      const a = at(X, Y, Z) + (at(X1, Y, Z) - at(X, Y, Z)) * u, b = at(X, Y1, Z) + (at(X1, Y1, Z) - at(X, Y1, Z)) * u;
      const c = at(X, Y, Z1) + (at(X1, Y, Z1) - at(X, Y, Z1)) * u, d = at(X, Y1, Z1) + (at(X1, Y1, Z1) - at(X, Y1, Z1)) * u;
      const e = a + (b - a) * t, f = c + (d - c) * t;
      return e + (f - e) * r;
    };
  };
  const o = [lattice(3, 1), lattice(6, 2), lattice(12, 3), lattice(24, 4)];
  const data = new Uint8Array(N ** 3 * 4);
  let k = 0;
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, k += 4) {
    const a = o[0](x, y, z), b = o[1](x, y, z), c = o[2](x, y, z), d = o[3](x, y, z);
    data[k] = 255 * (a * 0.52 + b * 0.27 + c * 0.14 + d * 0.07);
    // Ridged: thin filaments, like smoke folding over itself.
    data[k + 1] = 255 * ((1 - Math.abs(2 * b - 1)) * 0.45 + (1 - Math.abs(2 * c - 1)) * 0.35 + d * 0.2);
    data[k + 2] = 255 * d;
    data[k + 3] = 255;
  }
  const t = new THREE.Data3DTexture(data, N, N, N);
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
