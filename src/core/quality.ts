/**
 * Picks how many pixels to draw so the show holds 60 frames a second, even when other programs use the
 * graphics chip. Quick to step down, slow to step back up, and it ignores single hiccups.
 */
export const LATE = 0.021; // a frame at 60 Hz takes 0.0167 s
const ON_TIME = 1 / 60, WINDOW = 60, TOO_MANY = 12, STEP = 0.8, FLOOR = 1280 * 720;
/** Frames this long are not waited for twelve times: a few in a row are enough. */
const CRAWL = 0.15, IN_A_ROW = 6;
const middle = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];

export class Quality {
  pixels: number;
  /** The most it may draw: what was asked for, or the whole canvas when that is smaller. */
  full: number;
  private times: number[] = [];
  private crawling = 0;
  private atFull = 0;
  private hold = 0;
  private calm = 0;
  private patience = 4;
  private raised = Infinity;
  constructor(private readonly most: number) { this.pixels = this.full = most; }

  /** Tell it how many pixels the canvas really has, or the first steps down would change nothing. */
  fit(canvas: number) {
    const full = Math.min(this.most, canvas), was = this.full;
    if (full === was) return;
    this.pixels = this.pixels === was ? full : Math.min(full, this.pixels);
    this.atFull *= Math.min(1, full / was);
    this.full = full; this.times = []; this.crawling = 0; this.calm = 0;
  }

  /** Loading a venue is slow for reasons that have nothing to do with pixels: look away for a moment. */
  pause(seconds: number) { this.hold = Math.max(this.hold, seconds); this.times = []; this.crawling = 0; this.calm = 0; }

  /** Give it the real time since the last frame, however long. Returns true when the number of pixels changed. */
  update(dt: number): boolean {
    const late = dt > LATE;
    // One long frame, the loading itself, must not use up the whole pause.
    if ((this.hold -= Math.min(dt, 0.5)) > 0) return false;
    this.raised += dt;
    this.times.push(dt);
    if (this.times.length > WINDOW) this.times.shift();
    this.calm = late ? 0 : this.calm + dt;
    this.crawling = dt > CRAWL ? this.crawling + 1 : 0;
    // A canvas this small has nothing to give.
    if (this.full <= FLOOR) return false;
    if (this.crawling >= IN_A_ROW || this.times.filter((t) => t > LATE).length >= TOO_MANY) {
      // Only the newest frames: the good ones before a sudden slowdown say nothing about it.
      const typical = middle(this.times.slice(-TOO_MANY));
      if (this.pixels === this.full) this.atFull = typical;
      // As small as it gets and no faster: pixels are not the problem (a 30 Hz display, a slow processor).
      if (this.pixels === FLOOR) {
        const n = this.times.length, enough = n >= WINDOW || (n >= TOO_MANY && this.times.reduce((a, b) => a + b, 0) > 2);
        // On a canvas hardly bigger than the smallest size there is little to win, so less is asked of it.
        if (!enough || middle(this.times) < this.atFull * Math.max(0.85, (1 + FLOOR / this.full) / 2)) return false;
        this.hold = 60; this.times = []; this.crawling = 0;
        return this.set(this.full);
      }
      // Went back up too early: wait longer before the next try.
      this.patience = this.raised < 6 ? Math.min(120, this.patience * 2) : this.patience;
      this.times = []; this.crawling = 0; this.calm = 0; this.hold = 0.5; // the change itself can cost a frame
      // Very late: go straight to the size that would be on time. A display shows a frame at its next refresh, so
      // up to one refresh of that time was waiting. Without it the guess never goes lower than needed.
      return this.set(Math.max(FLOOR, this.pixels * Math.min(STEP, ON_TIME / Math.max(ON_TIME, typical - ON_TIME))));
    }
    if (this.calm > this.patience && this.pixels < this.full) {
      this.calm = 0; this.raised = 0;
      return this.set(Math.min(this.full, this.pixels / STEP));
    }
    return false;
  }
  private set(v: number) { const changed = v !== this.pixels; this.pixels = v; return changed; }
}
