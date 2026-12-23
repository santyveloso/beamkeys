/**
 * Photosensitive safety. WCAG 2.3.1 allows at most three flashes in any one-second period. The governor
 * watches the *sum* of everything on screen, so it does not matter which keys cause the flashing:
 * once three flashes have happened in the last second, light may not rise again until one expires.
 */
export const MAX_FLASHES = 3;
const WINDOW = 1;
/** A change of a tenth of full brightness counts, as in the guideline. */
const STEP = 0.1;

export class FlashGovernor {
  private rises: number[] = [];
  private low = 0;
  private high = 0;
  private rising = false;

  /** Takes the light level this frame wants (0..1) and returns the level it may have. */
  limit(wanted: number, now: number): number {
    while (this.rises.length && now - this.rises[0] >= WINDOW) this.rises.shift();
    let out = wanted;
    if (!this.rising) {
      this.low = Math.min(this.low, wanted);
      if (wanted >= this.low + STEP) {
        if (this.rises.length >= MAX_FLASHES) out = this.low + STEP * 0.95;
        else {
          this.rises.push(now);
          this.rising = true;
          this.high = wanted;
        }
      }
    } else {
      this.high = Math.max(this.high, wanted);
      if (wanted <= this.high - STEP) {
        this.rising = false;
        this.low = wanted;
      }
    }
    return out;
  }
  reset() {
    this.rises = [];
    this.low = this.high = 0;
    this.rising = false;
  }
}

/** Slows a flashing animation so a single light never exceeds the limit by itself. */
export function safeRate(flashesPerBeat: number, speed: number, bpm: number): number {
  const hz = (flashesPerBeat * speed * bpm) / 60;
  return hz > MAX_FLASHES ? MAX_FLASHES / hz : 1;
}
