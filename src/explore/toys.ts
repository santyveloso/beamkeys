/** Places that throw you about: jumping, jets, awnings that bounce, lanterns to touch and a bell. Pure, so it can be tested without a browser. */
import { BODY, EYES, floorAt, slide, type Bounds, type Obstacle } from './walk';

export const GRAVITY = 13;
const JUMP = 5.9, COYOTE = 0.13, EARLY = 0.14;
/** How far under the edge of a roof you may arrive and still pull yourself up. In first person nobody sees their own feet. */
export const GRAB = 1.05;

export interface Body { x: number; y: number; z: number; vx: number; vy: number; vz: number; /** Feet on something. */ down: boolean; /** Seconds since they were. */ air: number; /** Thrown, so you steer further than a jump would let you. */ thrown: boolean; /** Metres the eyes still have to catch up after being pulled up. */ ease: number }
export const body = (x = 0, z = 0): Body => ({ x, y: 0, z, vx: 0, vy: 0, vz: 0, down: true, air: 0, thrown: false, ease: 0 });

export interface Jet { x: number; z: number; r: number; kick: number }
/** A stretched cloth: middle, half sizes, height of its top. */
export interface Cloth { x: number; z: number; hx: number; hz: number; y: number; kick: number }
export interface Point { x: number; y: number; z: number }
export interface Playground { jets: Jet[]; cloths: Cloth[]; lanterns: Point[]; bell: Point }
export type ToyEvent = 'jet' | 'cloth' | 'lantern' | 'all' | 'bell' | 'land';

const TOUCH = 1.7, BELL = 1.9;
/** The show the bell starts: a key every two seconds, more at once with more lanterns. */
const SHOW = ['KeyQ', 'KeyT', 'KeyY', 'KeyU', 'KeyR', 'KeyQ', 'KeyI', 'KeyO'], CONFETTI = 'KeyN', ROCKETS = 'KeyM';
export const showLength = (lit: number) => 6 + lit;

export class Toys {
  /** Seconds since each lantern was lit, or -1 while it is dark. */
  readonly lit: number[];
  /** How hard each jet and cloth was used just now, 1 fading to 0. */
  readonly jet: number[]; readonly cloth: number[];
  /** Seconds since the bell was struck, or -1. */
  rung = -1;
  /** Lanterns that were burning when it was. */
  power = 0;
  /** Rings of light on the ground: place and age in seconds. */
  readonly rings: { x: number; y: number; z: number; age: number; size: number }[] = [];
  /** Where you would come down, while you are in the air. */
  mark: Point | null = null;
  on: ((what: ToyEvent, i: number, at: Point) => void) | null = null;
  /** Presses and lets go of light keys while the bell's show runs. */
  play: ((code: string, down: boolean) => void) | null = null;
  /** You are still beside the bell you struck. It waits for you to step away, or it would ring for ever. */
  private beside = false;
  private held = new Set<string>();
  private wantJump = 9;
  constructor(readonly ground: Playground) { this.lit = ground.lanterns.map(() => -1); this.jet = ground.jets.map(() => 0); this.cloth = ground.cloths.map(() => 0); }
  get count() { return this.lit.reduce((n, t) => n + (t >= 0 ? 1 : 0), 0); }
  jump() { this.wantJump = 0; }
  /** You left: nothing keeps playing behind you. */
  hush() { for (const c of this.held) this.play?.(c, false); this.held.clear(); this.rung = -1; this.beside = false; this.rings.length = 0; this.mark = null; }

  /** Moves the body one frame. `wx`, `wz` is the way you want to go, in metres a second. */
  move(b: Body, solid: readonly Obstacle[], bounds: Bounds, wx: number, wz: number, dt: number) {
    const steps = Math.max(1, Math.ceil(Math.max(dt / 0.0125, (Math.hypot(b.vx, b.vz) * dt) / 0.12))), h = dt / steps;
    this.wantJump += dt;
    for (let i = 0; i < steps; i++) this.step(b, solid, bounds, wx, wz, h);
    b.ease *= Math.exp(-dt * 11);
    if (b.down) this.mark = null; else this.mark = { x: b.x, y: floorAt(solid, b.x, b.z, b.y), z: b.z };
  }
  private step(b: Body, solid: readonly Obstacle[], bounds: Bounds, wx: number, wz: number, h: number) {
    // In the air you keep your speed and steer; standing still means no input, not a brake.
    const k = 1 - Math.exp(-h * (b.down ? 11 : 3.4)), far = b.down || !b.thrown ? 1 : 1.35, idle = !wx && !wz && !b.down;
    if (idle) { const s = Math.exp(-h * 0.7); b.vx *= s; b.vz *= s; } else { b.vx += (wx * far - b.vx) * k; b.vz += (wz * far - b.vz) * k; }
    b.air = b.down ? 0 : b.air + h;
    if (this.wantJump < EARLY && (b.down || (b.air < COYOTE && b.vy <= 0))) { this.throwUp(b, JUMP, false); this.wantJump = 9; }
    const jet = b.down ? this.ground.jets.findIndex((j) => b.y < 0.4 && Math.hypot(j.x - b.x, j.z - b.z) < j.r) : -1;
    if (jet >= 0) { this.throwUp(b, this.ground.jets[jet].kick, true); this.jet[jet] = 1; this.ring(b, 1.6); this.on?.('jet', jet, { ...b }); }
    const was = b.y;
    if (!b.down) { b.vy -= GRAVITY * h; b.y += b.vy * h; }
    // Coming down, an edge a little above your feet still counts as reached.
    const reach = !b.down && b.vy < 2.5 ? GRAB - 0.55 : 0;
    [b.x, b.z] = slide(solid, b.x + b.vx * h, b.z + b.vz * h, b.y + reach, bounds);
    const floor = floorAt(solid, b.x, b.z, b.y + reach);
    if (b.down) {
      if (floor < b.y - 0.6) { b.down = false; b.vy = 0; } else { b.ease += b.y - floor; b.y = floor; }
    } else if (b.vy > 0) {
      for (const o of solid) if (o.bottom > was + EYES && o.bottom < b.y + EYES + 0.15) { const dx = b.x - o.x, dz = b.z - o.z; if (Math.abs(dx * o.cos - dz * o.sin) < o.hx + BODY * 0.4 && Math.abs(dx * o.sin + dz * o.cos) < o.hz + BODY * 0.4) { b.y = Math.max(was, o.bottom - EYES - 0.15); b.vy = 0; break; } }
      if (floor > b.y && b.vy < 2.5) this.land(b, floor);
    } else if (b.y <= floor) this.land(b, floor);
  }
  private throwUp(b: Body, v: number, thrown: boolean) { b.vy = v; b.down = false; b.air = 0; b.thrown = thrown; b.y += 0.02; }
  private land(b: Body, floor: number) {
    const hit = -b.vy, i = this.ground.cloths.findIndex((c) => Math.abs(c.y - floor) < 0.05 && Math.abs(b.x - c.x) < c.hx && Math.abs(b.z - c.z) < c.hz);
    b.ease += b.y - floor; b.y = floor; b.down = true; b.vy = 0; b.thrown = false;
    if (i >= 0) { this.throwUp(b, this.ground.cloths[i].kick, true); this.cloth[i] = 1; this.on?.('cloth', i, { ...b }); return; }
    if (hit > 4) { this.ring(b, Math.min(3.2, hit * 0.22)); this.on?.('land', Math.round(hit), { ...b }); }
  }
  private ring(b: Point, size: number) { this.rings.unshift({ x: b.x, y: b.y, z: b.z, age: 0, size }); if (this.rings.length > 6) this.rings.pop(); }

  /** Lanterns, the bell and its show. `b` is null when nobody is walking. */
  update(b: Body | null, dt: number) {
    for (const list of [this.jet, this.cloth]) for (let i = 0; i < list.length; i++) list[i] = Math.max(0, list[i] - dt * 1.3);
    for (const r of this.rings) r.age += dt;
    while (this.rings.length && this.rings[this.rings.length - 1].age > 1.2) this.rings.pop();
    this.lit.forEach((t, i) => { if (t >= 0) this.lit[i] = t + dt; });
    if (b) {
      this.ground.lanterns.forEach((l, i) => {
        // Anywhere from your feet to your raised hand.
        const dy = l.y - Math.min(b.y + 2.2, Math.max(b.y, l.y));
        if (this.lit[i] >= 0 || Math.hypot(l.x - b.x, dy, l.z - b.z) > TOUCH) return;
        this.lit[i] = 0; this.on?.('lantern', i, l); if (this.count === this.lit.length) this.on?.('all', i, l);
      });
      const q = this.ground.bell;
      const near = Math.hypot(q.x - b.x, q.y - b.y - 1.2, q.z - b.z), struck = near < BELL && !this.beside;
      this.beside = near < (this.beside ? BELL + 0.4 : BELL);
      if (this.rung < 0 && struck) { this.rung = 0; this.power = this.count; this.on?.('bell', this.power, q); }
    }
    if (this.rung < 0) return;
    this.rung += dt;
    const end = showLength(this.power);
    if (this.rung >= end) {
      for (const c of this.held) this.play?.(c, false); this.held.clear(); this.rung = -1;
      // With all of them lit the show takes the lanterns with it, and the round can begin again.
      if (this.power === this.lit.length) this.lit.fill(-1);
      return;
    }
    const n = Math.floor(this.rung / 2), want = new Set([SHOW[n % SHOW.length]]);
    if (this.power >= 4) want.add(SHOW[(n + 3) % SHOW.length]);
    if (this.power >= 6 && n % 3 === 1) want.add(CONFETTI);
    if (this.power >= 9 || this.rung > end - 3) want.add(ROCKETS);
    for (const c of [...this.held]) if (!want.has(c)) { this.held.delete(c); this.play?.(c, false); }
    for (const c of want) if (!this.held.has(c)) { this.held.add(c); this.play?.(c, true); }
  }
}
