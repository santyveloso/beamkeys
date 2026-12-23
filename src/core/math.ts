import type { RGB, Vec3 } from './types';

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const frac = (v: number) => v - Math.floor(v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Deterministic hash in 0..1. */
export const hash = (a: number, b = 0) => frac(Math.sin(a * 127.1 + b * 311.7 + 74.7) * 43758.5453);

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const cache = new Map<string, RGB>();
/** sRGB hex to linear RGB. The result is cached and must not be mutated. */
export function hexToLinear(hex: string): RGB {
  let c = cache.get(hex);
  if (!c) {
    const n = parseInt(hex.slice(1), 16);
    c = [toLinear(((n >> 16) & 255) / 255), toLinear(((n >> 8) & 255) / 255), toLinear((n & 255) / 255)];
    cache.set(hex, c);
  }
  return c;
}

/** Yaw/pitch in radians to a direction. Yaw 0, pitch 0 looks at the audience (+Z). */
export function aimToDir(yaw: number, pitch: number, out: Vec3): Vec3 {
  const c = Math.cos(pitch);
  out[0] = Math.sin(yaw) * c;
  out[1] = Math.sin(pitch);
  out[2] = Math.cos(yaw) * c;
  return out;
}
/** Shortest signed difference between two angles. */
export const angleDelta = (from: number, to: number) => {
  const d = (to - from) % TAU;
  return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d;
};
