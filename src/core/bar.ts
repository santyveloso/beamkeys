/**
 * One row of lamps on one bar, over the heads of the crowd. At 0 every lamp looks at a narrow line above the desk, and the
 * beams make a long pyramid with its top cut off; at 1 the same lamps open into a sunburst towards the back of the room.
 * In between, the point each lamp looks at swings over the top of the bar. Pure numbers, no graphics.
 */
import type { AnimContext, LightInfo, MoveOut } from './animations';
import { DEG, TAU, clamp, smooth } from './math';
import { FlashGovernor, safeRate } from './strobe';
import type { Voice } from './voices';

export interface Bar {
  /** The group of lamps that make the bar. */
  group: string;
  /** Half its length, metres; it is centred on x = 0. */
  half: number;
  /** The line above the desk: half its length, height and depth. */
  line: { half: number; y: number; z: number };
  /** The sunburst: degrees from straight up to the outermost beam, radius of the arc it draws and how far in front of the bar that arc stands. */
  fan: { spread: number; radius: number; ahead: number };
  /** Brightness with nothing held, 0..1. */
  hold: number;
  /** How much stronger the lamps burn when they look straight away from the camera: smoke shows a beam that leaves you far less than one that comes at you. */
  away?: number;
  /** Goes from one state to the other and back by itself in this many beats, until somebody plays. */
  loop?: number;
}
type P3 = { x: number; y: number; z: number };

/**
 * The point a lamp at `at` looks at. A straight line between the two targets would pass right by the lamp and whip the
 * beam around, so the target goes round the bar instead: sideways in a line, and over the top in an arc.
 */
export function targetOf(b: Bar, at: P3, t: number, out: P3): P3 {
  const u = clamp(at.x / b.half, -1, 1), a = u * b.fan.spread * DEG, mix = (p: number, q: number) => p + (q - p) * t;
  const ay = b.line.y - at.y, az = b.line.z - at.z, by = Math.cos(a) * b.fan.radius, bz = b.fan.ahead;
  // Angle around the bar, from the stage (0) over the top (90°) to the back of the room (180°).
  const turn = mix(Math.atan2(ay, -az), Math.atan2(by, -bz)), far = mix(Math.hypot(ay, az), Math.hypot(by, bz));
  out.x = mix(u * b.line.half, at.x + Math.sin(a) * b.fan.radius);
  out.y = at.y + Math.sin(turn) * far;
  out.z = at.z - Math.cos(turn) * far;
  return out;
}
const spot: P3 = { x: 0, y: 0, z: 0 };
/** The same as the two angles of a lamp: 0 looks at the audience, up is positive. */
export function aimOf(b: Bar, at: P3, t: number, out: Pick<MoveOut, 'yaw' | 'pitch'>) {
  targetOf(b, at, t, spot);
  const dx = spot.x - at.x, dy = spot.y - at.y, dz = spot.z - at.z;
  out.yaw = Math.atan2(dx, dz);
  out.pitch = Math.atan2(dy, Math.hypot(dx, dz));
}

/** Seconds from one state to the other: with the key, and on the drop. */
export const MORPH = 2.2, SNAP = 0.7;
/** The keys that open the bar: open / close, and the fan of the drop. */
const OPENS = ['breathe', 'fan'];

/** Where the bar is between its two states, and how white it is. */
export class BarDrive {
  /** 0 is the pyramid, 1 the sunburst. */
  t = 0;
  /** Lets `Bar.loop` run. Off while somebody is at the desk. */
  auto = true;
  /** Share of white over its own colour, 0..1. */
  white = 0;
  /** The part of it that flashes; the flash limiter has to know. */
  flash = 0;
  private p = 0;
  private time = 0;
  private governor = new FlashGovernor();
  private ctx: AnimContext = { light: null as unknown as LightInfo, rig: null as unknown as AnimContext['rig'], cycle: 0, beats: 0, size: 1, seed: 0 };

  settle() { this.p = this.t = this.white = this.flash = 0; this.governor.reset(); }
  update(b: Bar, q: { dt: number; beat: number; bpm: number; speed: number; safeStrobe: boolean; voices: readonly Voice[] }) {
    let open = false, quick = false, flash = 0;
    for (const v of q.voices) {
      if (v.env <= 0) continue;
      if (OPENS.includes(v.anim.id) && !v.releasing) { open = true; if (v.code === 'Space') quick = true; }
      // Red and white take turns on the strobe key, and once a beat on the drop.
      if (v.anim.id === 'strobe') { this.ctx.cycle = v.travel * v.anim.rate * (q.safeStrobe ? safeRate(v.anim.flashes ?? 1, v.layer.speed * q.speed, q.bpm) * 0.97 : 1); flash = Math.max(flash, v.anim.level!(this.ctx) * v.env); }
      else if (v.anim.id === 'hit') { const c = v.travel * (q.safeStrobe ? safeRate(1, v.layer.speed * q.speed, q.bpm) : 1); if (c - Math.floor(c) < 0.35) flash = Math.max(flash, 1); }
    }
    // Changing to saturated red and back counts as a flash of its own, whatever keys cause it.
    this.time += q.dt;
    if (q.safeStrobe) flash = this.governor.limit(flash, this.time);
    const want = !b.loop || !this.auto || q.voices.some((v) => v.source !== 'opening') ? Number(open) : 0.5 - 0.5 * Math.cos((TAU * q.beat) / b.loop), step = q.dt / (quick ? SNAP : MORPH);
    this.p += clamp(want - this.p, -step, step);
    this.t = smooth(0, 1, this.p);
    this.flash = flash;
    this.white = Math.max(flash, smooth(0.45, 0.95, this.t));
  }
}
