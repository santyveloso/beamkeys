/**
 * Picks how many pixels to draw so the show holds 60 frames a second, even when other programs use the
 * graphics chip. Quick to step down, slow to step back up, and it ignores single hiccups.
 */
export const LATE = 0.021; // a frame at 60 Hz takes 0.0167 s
const WINDOW = 60, TOO_MANY = 12, STEP = 0.8, FLOOR = 1280 * 720;

export class Quality {
  pixels: number;
  private times: number[] = [];
  private atFull = 0;
  private hold = 0;
  private calm = 0;
  private patience = 4;
  private raised = Infinity;
  constructor(readonly full: number) { this.pixels = full; }

  /** Loading a venue is slow for reasons that have nothing to do with pixels: look away for a moment. */
  pause(seconds: number) { this.hold = Math.max(this.hold, seconds); this.times = []; this.calm = 0; }

  /** Give it the time since the last frame. Returns true when the number of pixels changed. */
  update(dt: number): boolean {
    const late = dt > LATE;
    if ((this.hold -= dt) > 0) return false;
    this.raised += dt;
    this.times.push(dt);
    if (this.times.length > WINDOW) this.times.shift();
    this.calm = late ? 0 : this.calm + dt;
    if (this.times.filter((t) => t > LATE).length >= TOO_MANY) {
      const typical = [...this.times].sort((a, b) => a - b)[this.times.length >> 1];
      if (this.pixels === this.full) this.atFull = typical;
      // As small as it gets and no faster: pixels are not the problem (a 30 Hz display, a slow processor).
      if (this.pixels === FLOOR) {
        if (this.times.length < WINDOW || typical < this.atFull * 0.85) return false;
        this.hold = 60; this.times = [];
        return this.set(this.full);
      }
      // Went back up too early: wait longer before the next try.
      this.patience = this.raised < 6 ? Math.min(120, this.patience * 2) : this.patience;
      this.times = []; this.calm = 0; this.hold = 0.5; // the change itself can cost a frame
      return this.set(Math.max(FLOOR, this.pixels * STEP));
    }
    if (this.calm > this.patience && this.pixels < this.full) {
      this.calm = 0; this.raised = 0;
      return this.set(Math.min(this.full, this.pixels / STEP));
    }
    return false;
  }
  private set(v: number) { const changed = v !== this.pixels; this.pixels = v; return changed; }
}
