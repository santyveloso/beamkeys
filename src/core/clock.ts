/** Musical time. Everything animated runs on beats, so a tempo change never makes lights jump. */
export type Quantize = 'off' | 'beat' | 'bar';

export class BeatClock {
  beat = 0;
  constructor(public bpm = 126) {}
  advance(dt: number) {
    this.beat += (dt * this.bpm) / 60;
  }
  /** The beat at which a key pressed now should start. */
  nextGrid(q: Quantize, beat = this.beat): number {
    if (q === 'off') return beat;
    const step = q === 'beat' ? 1 : 4;
    // A press slightly late still counts as on time.
    const late = beat - Math.floor(beat / step) * step;
    return late < 0.12 ? beat : Math.ceil(beat / step) * step;
  }
}

/** Tempo from taps: averages the last intervals and forgets after a pause. */
export class TapTempo {
  private taps: number[] = [];
  tap(nowSeconds: number): number | null {
    const last = this.taps[this.taps.length - 1];
    if (last !== undefined && nowSeconds - last > 2) this.taps = [];
    this.taps.push(nowSeconds);
    if (this.taps.length > 6) this.taps.shift();
    if (this.taps.length < 2) return null;
    const span = this.taps[this.taps.length - 1] - this.taps[0];
    if (span <= 0) return null;
    const bpm = (60 * (this.taps.length - 1)) / span;
    return Math.round(Math.min(200, Math.max(60, bpm)));
  }
}
