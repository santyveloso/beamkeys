/** Many tonnes hung from four slow motors: where it is asked to go, how it gets there and how it sways on its cables. Pure numbers, no graphics. */
export type Pose = 'auto' | 'left' | 'level' | 'right' | 'front' | 'low';
export const POSES: readonly Pose[] = ['auto', 'left', 'level', 'right', 'front', 'low'];
/** Turn around x, y and z in radians, then metres above the resting height. */
export type Hang = [number, number, number, number];
export const HANGS: Record<Exclude<Pose, 'auto'>, Hang> = { left: [0.21, 0.36, 0.33, 0], level: [0, 0, 0, 0], right: [0.21, -0.36, -0.33, 0], front: [0.5, 0, 0, 0.6], low: [0, 0, 0, -3] };
/** By itself it never stops: one long, slow wave from side to side, while the nose and the height drift at their own pace, so it does not repeat. */
const ROUND = (2 * Math.PI) / 120;
function drift(t: number): Hang { const a = t * ROUND; return [0.21 + 0.13 * Math.sin(a * 0.62), 0.36 * Math.cos(a), 0.33 * Math.cos(a), 0.8 - 0.8 * Math.cos(a * 0.41)]; }
/** Metres of travel at the far edge for one radian of each turn, and for one metre of height. */
export const REACH: Hang = [6, 6, 12, 1];
/** Fastest the far edge moves (m/s) and how gently the motors start and stop (m/s²). */
export const TOP_SPEED = 0.6, PULL = 0.16;
/** Ten metres of cable swing once every six seconds or so, and take a long time to calm down. */
const SWING = 1, CALM = 0.05, GRIP = 0.4;

export class Flown {
  now: Hang = [...HANGS.left];
  /** Metres it has swung sideways and forwards. */
  sway: [number, number] = [0, 0];
  /** Seconds spent moving by itself. */
  private time = 0;
  private speed: Hang = [0, 0, 0, 0];
  private swing: [number, number] = [0, 0];
  settle(pose: Exclude<Pose, 'auto'> = 'left') { this.now = [...HANGS[pose]]; this.speed = [0, 0, 0, 0]; this.sway = [0, 0]; this.swing = [0, 0]; this.time = 0; }
  update(dt: number, pose: Pose) {
    for (let left = Math.min(dt, 0.25); left > 1e-6; left -= 1 / 60) { const h = Math.min(left, 1 / 60); if (pose === 'auto') this.time += h; this.step(h, pose === 'auto' ? drift(this.time) : HANGS[pose]); }
  }
  /** All four motors arrive together: speed is limited along the whole move, and it starts braking in time to stop on the mark. */
  private step(h: number, want: Hang) {
    const go = want.map((w, i) => (w - this.now[i]) * REACH[i]), far = Math.hypot(...go), v = far > 1e-6 ? Math.min(TOP_SPEED, Math.sqrt(PULL * far), far * 0.6) / far : 0;
    const push = go.map((g, i) => g * v - this.speed[i]), size = Math.hypot(...push), k = Math.min(1, (PULL * h) / Math.max(1e-9, size));
    for (let i = 0; i < 4; i++) { this.speed[i] += push[i] * k; this.now[i] += (this.speed[i] * h) / REACH[i]; }
    // The weight stays behind when the motors start and carries on when they stop.
    for (const [a, i] of [[0, 2], [1, 0]] as const) {
      this.swing[a] += (((push[i] * k) / h) * GRIP - this.sway[a] * SWING * SWING - this.swing[a] * 2 * CALM * SWING) * h;
      this.sway[a] += this.swing[a] * h;
    }
  }
}
