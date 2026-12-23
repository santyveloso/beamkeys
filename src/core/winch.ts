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
export const CALM: Swell = { amp: 1.45, length: 0.55, speed: 0.55, lag: 0.38, lift: 0, ring: 0, ripple: 0.04 };

/** What each movement does to the sea. Values that are left out stay calm. */
const SHAPES: Record<string, Partial<Swell>> = {
  tornado: { amp: 2.3, ring: 1, speed: 2.4, length: 0.62, lag: 0.8 },
  swirl: { amp: 2, ring: 0.6, speed: 1.6, length: 0.7, lag: 1.1 },
  sweepLeft: { amp: 2.2, length: 0.3, speed: 1.57, lag: 0.6 },
  sweepRight: { amp: 2.2, length: 0.3, speed: 1.57, lag: -0.6 },
  wave: { amp: 2.7, length: 0.42, speed: 1.57, lag: 0 },
  fan: { amp: 1.9, length: 0.24, speed: 0.79, lag: 0.5, lift: 0.4 },
  spiral: { amp: 2.2, length: 0.6, speed: 1.57, lag: 0.95 },
  circle: { amp: 2.2, length: 0.16, speed: 1.57, lag: 0.7 },
  cross: { amp: 2.1, length: 0.5, speed: 1.2, lag: Math.PI },
  breathe: { amp: 2.4, length: 0.02, speed: 1.57, lag: 0 },
  drop: { amp: 2.9, length: 0.5, speed: 3.14, lag: 0.3, ripple: 0.15 },
  chase: { ripple: 0.15 }, sparkle: { ripple: 0.2 }, pulse: { amp: 1.9, lag: 0.05 }, rise: { lift: 1.1 }, hit: { lift: 0.8, ripple: 0.15 },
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
  /** Height of a winch above its resting place. `along` is metres from the stage, `row` the rank of the ribbon, `far` its distance from the centre. */
  height(along: number, row: number, far: number, time: number): number {
    const s = this.now, d = along + (far - along) * s.ring, a = d * s.length - this.phase - row * s.lag;
    // Two waves of unequal length: the sum never repeats exactly, which is what makes it read as water.
    return s.lift + s.amp * Math.min(1, 0.35 + Math.max(0, along) * 0.09) * (0.86 * Math.sin(a) + 0.14 * Math.sin(a * 1.73 + row * 1.9)) + s.ripple * Math.sin(d * 2.1 + time * 5 + row * 2.3);
  }
}
