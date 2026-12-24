/** The hour of the world: one clock for every place and for the map. Pure, no graphics. */
import { smooth } from './math';
import type { RGB } from './types';

export type TimeOfDay = 'auto' | 'dawn' | 'day' | 'dusk' | 'night';
export const TIMES: readonly TimeOfDay[] = ['auto', 'dawn', 'day', 'dusk', 'night'];
const HOURS: Record<Exclude<TimeOfDay, 'auto'>, number> = { dawn: 6.4, day: 12.5, dusk: 18.4, night: 0 };
/** A whole day takes twelve minutes. The night is long and noon is short, because this is a game about lamps: [from hour, to hour, seconds]. */
const PACE: readonly [number, number, number][] = [[16.5, 20.5, 150], [20.5, 29, 330], [5, 8, 110], [8, 16.5, 130]];
export const DAY_SECONDS = PACE.reduce((s, p) => s + p[2], 0);
const paceAt = (h: number) => { for (const [a, b, s] of PACE) { const q = h < a ? h + 24 : h; if (q >= a && q < b) return (b - a) / s; } return 0.03; };

export class DayClock {
  mode: TimeOfDay = 'auto';
  /** Starts at the end of dusk: the first thing you see is the night coming down. */
  constructor(public hour = 19.2) {}
  advance(dt: number) {
    if (this.mode === 'auto') this.hour += paceAt(this.hour) * dt;
    else {
      // Chosen by hand: the sky runs the short way there, so it is seen moving but not waited for.
      const gap = ((HOURS[this.mode] - this.hour + 36) % 24) - 12;
      this.hour += gap * (1 - Math.exp(-dt * 1.6));
    }
    this.hour = (this.hour + 24) % 24;
  }
}

export interface Phase {
  /** Parts of the sky that are night and full day; what is left is dawn or dusk. */
  night: number; day: number;
  morning: boolean;
  /** Direction to the sun and its colour, already multiplied by its strength. */
  sun: RGB; light: RGB;
}
export function phaseOf(hour: number): Phase {
  const night = Math.min(1, smooth(18.8, 20.4, hour) + smooth(6.2, 4.9, hour)), day = smooth(6.7, 8.8, hour) * smooth(18, 16.2, hour), morning = hour < 12.3;
  // It rises behind the stage on one side, stands over the audience at noon and sets behind the stage on the other.
  const t = Math.min(1, Math.max(0, (hour - 6.7) / 11.3)), up = Math.sin(t * Math.PI), x = 0.62 * Math.cos(t * Math.PI), y = 0.24 + 0.76 * up, z = -0.8 + 1.4 * up, n = Math.hypot(x, y, z);
  return { night, day, morning, sun: [x / n, y / n, z / n], light: [5 * day, (2.6 + 2 * day) * day, (1.1 + 2.9 * day) * day] };
}
