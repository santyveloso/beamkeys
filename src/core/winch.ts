/**
 * The motors behind the fabric wave. Every ribbon hangs from winches; what the keys change is not the
 * shape itself but how the swell travels. Pure numbers in, pure numbers out, so it runs without a GPU.
 */
import type { Voice } from './voices';

export interface Swell {
  /** Height of the waves in metres, and how many radians they turn per metre along a ribbon. */
  amp: number;
  length: number;
  /** Radians per beat. Negative runs the other way. */
  speed: number;
  /** Delay between neighbouring ribbons, radians: 0 moves the whole sea as one, PI makes neighbours oppose. */
  lag: number;
  /** Metres everything is lifted. */
  lift: number;
  /** How much the wave bends around the middle instead of running straight, 0..1. */
  ring: number;
  /** Fine ripple on top, metres. */
  ripple: number;
}
export const CALM: Swell = { amp: 1.15, length: 0.115, speed: 0.62, lag: 0.42, lift: 0, ring: 0, ripple: 0.12 };

/** What each movement does to the sea. Values that are left out stay calm. */
const SHAPES: Record<string, Partial<Swell>> = {
  tornado: { amp: 3.1, ring: 1, speed: 2.4, length: 0.2, lag: 0.5 },
  swirl: { amp: 2.4, ring: 0.6, speed: 1.6, length: 0.26, lag: 0.9 },
  sweepLeft: { amp: 2.6, length: 0.075, speed: 1.9, lag: 0.1 },
  sweepRight: { amp: 2.6, length: 0.075, speed: -1.9, lag: 0.1 },
  wave: { amp: 3.8, length: 0.09, speed: 1.57, lag: 0.55 },
  fan: { amp: 2.2, length: 0.05, speed: 0.79, lag: 1.25, lift: 1 },
  spiral: { amp: 2.8, length: 0.16, speed: 1.57, lag: 1.05, ring: 0.45 },
  circle: { amp: 2.6, length: 0.04, speed: 1.57, lag: 0.785 },
  cross: { amp: 2.3, length: 0.12, speed: 1.2, lag: Math.PI },
  breathe: { amp: 3.4, length: 0.004, speed: 1.57, lag: 0 },
  drop: { amp: 4.4, length: 0.13, speed: 3.14, lag: 0.7, lift: 1.5, ripple: 0.4 },
  chase: { ripple: 0.5 }, sparkle: { ripple: 0.7 }, pulse: { amp: 1.9, lag: 0.05 }, rise: { lift: 3.2 }, hit: { lift: 1.4, ripple: 0.4 },
};
const KEYS = Object.keys(CALM) as (keyof Swell)[];

export class Winches {
  now: Swell = { ...CALM };
  /** Position of the travelling wave, radians. Added up step by step, so a new speed never makes the cloth jump. */
  phase = 0;
  update(dt: number, beats: number, voices: readonly Voice[]) {
    const want = { ...CALM }, total: Record<string, number> = {};
    for (const v of voices) {
      const s = SHAPES[v.anim.id];
      if (!s || v.env <= 0) continue;
      const w = v.env * Math.min(1.5, v.layer.size);
      for (const k of KEYS) if (s[k] !== undefined) { total[k] = (total[k] ?? 0) + w; want[k] += (s[k]! - want[k]) * Math.min(1, w / total[k]!); }
    }
    // Real motors need time: about half a second to change what they are doing.
    const ease = 1 - Math.exp(-dt * 4.2);
    for (const k of KEYS) this.now[k] += (want[k] - this.now[k]) * ease;
    this.phase += beats * this.now.speed;
  }
}
