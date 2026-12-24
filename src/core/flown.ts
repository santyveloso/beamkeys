/** A heavy body hung from four motors: where it is asked to go, and how it swings on the way. Pure numbers, no graphics. */
export type Pose = 'auto' | 'left' | 'level' | 'right' | 'front' | 'low';
export const POSES: readonly Pose[] = ['auto', 'left', 'level', 'right', 'front', 'low'];
/** Turn around x, y and z in radians, then metres above the resting height. */
export type Hang = [number, number, number, number];
export const HANGS: Record<Exclude<Pose, 'auto'>, Hang> = { left: [0.21, 0.36, 0.33, 0], level: [0, 0, 0, 0], right: [0.21, -0.36, -0.33, 0], front: [0.5, 0, 0, 0.6], low: [0, 0, 0, -6] };
/** By itself it changes every four bars. */
const ROUND = ['left', 'level', 'right', 'front'] as const, TURN = 16;

export class Flown {
  now: Hang = [...HANGS.left];
  private speed: Hang = [0, 0, 0, 0];
  settle(pose: Exclude<Pose, 'auto'> = 'left') { this.now = [...HANGS[pose]]; this.speed = [0, 0, 0, 0]; }
  update(dt: number, pose: Pose, beat: number) {
    const want = HANGS[pose === 'auto' ? ROUND[Math.floor(Math.max(0, beat) / TURN) % ROUND.length] : pose];
    // Small steps keep the spring stable after a slow frame. A little too soft on purpose: it passes the mark and comes back.
    for (let left = Math.min(dt, 0.25); left > 0; left -= 1 / 60) {
      const h = Math.min(left, 1 / 60);
      for (let i = 0; i < 4; i++) { this.speed[i] += ((want[i] - this.now[i]) * 1.9 - this.speed[i] * 1.5) * h; this.now[i] += this.speed[i] * h; }
    }
  }
}
