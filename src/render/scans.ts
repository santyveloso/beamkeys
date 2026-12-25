/**
 * Photographed surfaces, for any stage. Each has its colours and its relief. They are laid on from the three sides, so nothing stretches
 * on a slope, and at two sizes, so the repeat does not show. The place keeps control of the colour: what comes back is
 * relative, about 1 on average. Until the pictures arrive the surface is plain.
 */
import * as THREE from 'three';
import crust from '../assets/scans/crust.webp?url';
import crustSlope from '../assets/scans/crust-slope.webp?url';
import rock from '../assets/scans/rock.webp?url';
import rockSlope from '../assets/scans/rock-slope.webp?url';

const KINDS = [[crust, crustSlope], [rock, rockSlope]], SIZE = 1024;
const plain = () => new Uint8Array(KINDS.length * 2 * 4).fill(128);
export const scans = new THREE.DataArrayTexture(plain(), 1, 1, KINDS.length * 2);
let loading: Promise<boolean> | undefined;
export function loadScans(): Promise<boolean> {
  return loading ??= (async () => {
    const data = new Uint8Array(SIZE * SIZE * 4 * KINDS.length * 2), read = async (url: string, h: number) => {
      const r = await fetch(url); if (!r.ok) throw Error(r.statusText);
      const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }), g = new OffscreenCanvas(SIZE, h).getContext('2d', { willReadFrequently: true })!; g.drawImage(b, 0, 0); b.close(); return g.getImageData(0, 0, SIZE, h).data;
    };
    await Promise.all(KINDS.map(async ([colour, slope], k) => {
      const [c, s] = await Promise.all([read(colour, SIZE), read(slope, SIZE * 2)]), n = SIZE * SIZE * 4, at = k * 2 * n; data.set(c, at);
      for (let i = 0; i < n; i += 4) { data[at + n + i] = s[i]; data[at + n + i + 1] = s[n + i]; data[at + n + i + 3] = 255; }
    }));
    scans.dispose(); scans.image = { data, width: SIZE, height: SIZE, depth: KINDS.length * 2 }; scans.wrapS = scans.wrapT = THREE.RepeatWrapping; scans.magFilter = THREE.LinearFilter; scans.minFilter = THREE.LinearMipmapLinearFilter; scans.anisotropy = 8; scans.generateMipmaps = true; scans.needsUpdate = true; return true;
  })().catch(() => { loading = undefined; return false; });
}
export const SCAN_GLSL = /* glsl */ `
precision highp sampler2DArray; uniform sampler2DArray uScans;
const vec3 SCAN_MEAN[2] = vec3[2](vec3(0.089, 0.06, 0.034), vec3(0.234, 0.148, 0.09));
/** kind: 0 crust, 1 rock. metres: width of one repeat. Returns the colour, about 1 on average; adds the relief to N. */
vec3 scan(int kind, vec3 P, inout vec3 N, float metres, float deep) {
  vec3 w = pow(abs(N), vec3(5.0)); w /= w.x + w.y + w.z; vec3 c = vec3(0.0), n = vec3(0.0); float k = float(kind * 2);
  for (int a = 0; a < 3; a++) {
    if (w[a] < 0.04) continue;
    vec2 p = (a == 0 ? P.zy : a == 1 ? P.xz : P.xy) / metres, q = mat2(0.829, 0.559, -0.559, 0.829) * p * 0.27 + 0.37;
    vec3 s = texture(uScans, vec3(p, k)).rgb, big = texture(uScans, vec3(q, k)).rgb; vec2 t = texture(uScans, vec3(p, k + 1.0)).rg * 2.0 - 1.004, u = (texture(uScans, vec3(q, k + 1.0)).rg * 2.0 - 1.004) * mat2(0.829, -0.559, 0.559, 0.829);
    t += u * 0.8; c += w[a] * (s * s / SCAN_MEAN[kind]) * mix(vec3(1.0), big * big / SCAN_MEAN[kind], 0.55); n += w[a] * (a == 0 ? vec3(0.0, t.y, t.x) : a == 1 ? vec3(t.x, 0.0, t.y) : vec3(t, 0.0));
  }
  N = normalize(N + n * deep); return c;
}
`;
