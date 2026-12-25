/** Places to play in: jumping, jets, trampolines, swimming, boats to steer, a big wheel, a carousel, lanterns to touch and a bell. Pure, so it can be tested without a browser. */
import { BODY, EYES, floorAt as boxFloor, slide, type Bounds, type Obstacle } from './walk';

export const GRAVITY = 13;
const JUMP = 5.9, COYOTE = 0.13, EARLY = 0.14;
/** How far under the edge of a roof you may arrive and still pull yourself up. In first person nobody sees their own feet. */
export const GRAB = 1.05;

export interface Body { x: number; y: number; z: number; vx: number; vy: number; vz: number; /** Feet on something. */ down: boolean; /** Seconds since they were. */ air: number; /** Thrown, so you steer further than a jump would let you. */ thrown: boolean; /** Metres the eyes still have to catch up after being pulled up. */ ease: number; /** Swimming. */ wet: boolean; /** Radians that what carries you turned: the walker adds them to where you look. */ spin: number }
export const body = (x = 0, z = 0): Body => ({ x, y: 0, z, vx: 0, vy: 0, vz: 0, down: true, air: 0, thrown: false, ease: 0, wet: false, spin: 0 });

export interface Jet { x: number; z: number; r: number; kick: number }
/** A stretched cloth: middle, half sizes, height of its top. */
export interface Cloth { x: number; z: number; hx: number; hz: number; y: number; kick: number }
export interface Point { x: number; y: number; z: number }
export interface Wheel { x: number; z: number; /** Height of the axle. */ y: number; r: number; seats: number }
export interface Playground {
  jets: Jet[]; cloths: Cloth[]; lanterns: Point[]; bell: Point; /** How close you must come to the bell. */ bellReach?: number;
  /** Height of the ground, where it is not flat, and of the sea around it. */
  land?(x: number, z: number): number; sea?: number;
  /** Where the boats wait, and which way they point (like a walker's yaw). */
  boats?: { x: number; z: number; yaw: number }[];
  wheel?: Wheel; carousel?: { x: number; z: number; r: number; y: number };
}
export type ToyEvent = 'jet' | 'cloth' | 'lantern' | 'all' | 'bell' | 'land' | 'splash' | 'board' | 'leave';
/** What `E` would do here. */
export type Offer = 'boat' | 'wheel' | 'ashore' | 'off' | 'high';

const TOUCH = 1.7, BELL = 1.9;
/** Feet below the water line when you swim, speed of a swimmer against a walker, and the jump out of the water. */
const DEEP = 1.25, SWIM = 0.62, HEAVE = 6.6;
/** Boat: top speed, metres to its bow and side, and how high its passengers reach. */
const FAST = 11, BOW = 2.5, SIDE = 0.95, HEAD = 1.9;
/** Seconds of a turn of the wheel, radians a second of the carousel, and floor of a cabin under its hook. */
export const TURN = 44, MERRY = 0.42, CABIN = 2.15;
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
  readonly boats: { x: number; z: number; yaw: number; v: number }[] = [];
  /** What carries you: a boat or a cabin, by number. */
  ride: { on: 'boat' | 'wheel'; i: number } | null = null;
  /** How far the wheel and the carousel have turned, radians. */
  wheel = 0; merry = 0;
  constructor(readonly ground: Playground) { this.moor(); this.lit = ground.lanterns.map(() => -1); this.jet = ground.jets.map(() => 0); this.cloth = ground.cloths.map(() => 0); }
  get count() { return this.lit.reduce((n, t) => n + (t >= 0 ? 1 : 0), 0); }
  jump() { this.wantJump = 0; }
  private moor() { this.boats.length = 0; for (const b of this.ground.boats ?? []) this.boats.push({ ...b, v: 0 }); }
  private floor(solid: readonly Obstacle[], x: number, z: number, from: number) { return boxFloor(solid, x, z, from, this.ground.land?.(x, z) ?? 0); }
  /** Where the floor of a cabin is now. */
  seat(i: number): Point { const w = this.ground.wheel!, a = this.wheel + (i / w.seats) * Math.PI * 2; return { x: w.x + Math.cos(a) * w.r, y: w.y + Math.sin(a) * w.r - CABIN, z: w.z }; }
  /** What `E` would do for you here. */
  offer(b: Body): Offer | null {
    const { wheel: w } = this.ground;
    if (this.ride) return this.ride.on === 'boat' ? 'ashore' : b.y < 1.6 ? 'off' : 'high';
    if (this.boats.some((q) => Math.hypot(q.x - b.x, q.z - b.z) < 3.6) && b.y < 1) return 'boat';
    return w && b.y < 1 && Math.hypot(w.x - b.x, w.z - b.z) < 4 ? 'wheel' : null;
  }
  /** `E`: gets you in or out. False when there is nothing here to use. */
  use(b: Body, solid: readonly Obstacle[]): boolean {
    const what = this.offer(b); if (!what) return false;
    if (what === 'high') return true;
    if (what === 'ashore' || what === 'off') { this.leave(b, solid); return true; }
    if (what === 'boat') { const d = this.boats.map((q) => Math.hypot(q.x - b.x, q.z - b.z)); this.ride = { on: 'boat', i: d.indexOf(Math.min(...d)) }; }
    else { const n = this.ground.wheel!.seats, ys = Array.from({ length: n }, (_, i) => this.seat(i).y); this.ride = { on: 'wheel', i: ys.indexOf(Math.min(...ys)) }; }
    const from = b.y; Object.assign(b, { vx: 0, vy: 0, vz: 0, down: true, wet: false, thrown: false }); this.carry(b, 0, 0, 0, solid); b.ease = from - b.y; this.on?.('board', this.ride.i, { ...b }); return true;
  }
  private leave(b: Body, solid: readonly Obstacle[]) {
    const r = this.ride!; this.ride = null; this.on?.('leave', r.i, { ...b });
    if (r.on === 'wheel') { const w = this.ground.wheel!; Object.assign(b, { x: w.x, z: w.z + 2.6, vx: 0, vz: 0 }); const y = this.floor(solid, b.x, b.z, 0.5); b.ease += b.y - y; b.y = y; b.down = true; return; }
    // The nearest dry place within a step of the boat, or over the side.
    const sea = this.ground.sea ?? 0, q = this.boats[r.i]; q.v = 0;
    for (let d = 1.4; d < 4.6; d += 0.4) for (let k = 0; k < 16; k++) { const x = q.x + Math.cos(k * 0.3927) * d, z = q.z + Math.sin(k * 0.3927) * d, y = this.floor(solid, x, z, 0.3); if (y > sea + 0.15 && !solid.some((o) => o.top > y + 0.6 && o.bottom < y + EYES && this.within(o, x, z, BODY))) { b.ease = b.y - y; Object.assign(b, { x, y, z, vx: 0, vz: 0, down: true }); return; } }
    Object.assign(b, { x: q.x - Math.cos(q.yaw) * 1.7, z: q.z + Math.sin(q.yaw) * 1.7, vx: 0, vy: 2, vz: 0, down: false });
  }
  private within(o: Obstacle, x: number, z: number, m: number) { const dx = x - o.x, dz = z - o.z; return Math.abs(dx * o.cos - dz * o.sin) < o.hx + m && Math.abs(dx * o.sin + dz * o.cos) < o.hz + m; }
  /** Shallow ground, a post or a low bridge: no way through for a boat. */
  private aground(solid: readonly Obstacle[], bounds: Bounds, x: number, z: number) { const sea = this.ground.sea ?? 0; return x < bounds[0] || z < bounds[1] || x > bounds[2] || z > bounds[3] || (this.ground.land?.(x, z) ?? -9) > sea - 0.5 || solid.some((o) => o.bottom < sea + HEAD && o.top > sea - 0.4 && this.within(o, x, z, 0.1)); }
  private carry(b: Body, side: number, ahead: number, dt: number, solid: readonly Obstacle[], bounds: Bounds = [-1e3, -1e3, 1e3, 1e3]) {
    const r = this.ride!;
    if (r.on === 'wheel') { Object.assign(b, this.seat(r.i)); return; }
    const q = this.boats[r.i], n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n;
    for (let i = 0; i < n; i++) {
      q.v += (ahead * (ahead < 0 ? 0.4 : 1) * FAST - q.v) * (1 - Math.exp(-h * (ahead ? 0.9 : 0.6)));
      const turn = -side * 1.25 * Math.min(1, Math.abs(q.v) / 3 + 0.25) * Math.sign(q.v || 1) * h, yaw = q.yaw + turn, s = Math.sin(yaw), c = Math.cos(yaw), x = q.x - s * q.v * h, z = q.z - c * q.v * h;
      const hits = (x: number, z: number) => [[BOW, 0], [BOW * 0.6, SIDE], [BOW * 0.6, -SIDE], [-BOW, SIDE], [-BOW, -SIDE], [0, SIDE], [0, -SIDE]].filter(([f, o]) => this.aground(solid, bounds, x - s * f + c * o, z - c * f - s * o)).length;
      // It bumps off whatever it meets, and may always move to where it touches less.
      const now = hits(x, z); if (!now || now < hits(q.x, q.z)) { q.x = x; q.z = z; } else q.v *= -0.35;
      q.yaw = yaw; b.spin += turn;
    }
    Object.assign(b, { x: q.x + Math.sin(q.yaw) * 0.5, z: q.z + Math.cos(q.yaw) * 0.5, y: (this.ground.sea ?? 0) - 0.02 });
  }
  /** You left: nothing keeps playing behind you. */
  hush() { for (const c of this.held) this.play?.(c, false); this.held.clear(); this.rung = -1; this.beside = false; this.rings.length = 0; this.mark = null; this.ride = null; this.moor(); }

  /** Moves the body one frame. `wx`, `wz` is the way you want to go, in metres a second; `side` and `ahead` are the same keys as a rudder and a throttle, -1 to 1. */
  move(b: Body, solid: readonly Obstacle[], bounds: Bounds, wx: number, wz: number, dt: number, side = 0, ahead = 0) {
    if (this.ride) {
      this.wantJump += dt; this.mark = null; b.ease *= Math.exp(-dt * 7);
      if (this.wantJump > EARLY + dt) { this.carry(b, side, ahead, dt, solid, bounds); return; }
      // Space throws you out, wherever you are.
      const high = this.ride.on === 'wheel'; this.on?.('leave', this.ride.i, { ...b }); this.ride = null; this.wantJump = 9; this.throwUp(b, JUMP, true); if (high) { b.z += 1.5; b.vz = 3; }
    }
    const steps = Math.max(1, Math.ceil(Math.max(dt / 0.0125, (Math.hypot(b.vx, b.vz) * dt) / 0.12))), h = dt / steps;
    this.wantJump += dt;
    for (let i = 0; i < steps; i++) this.step(b, solid, bounds, wx, wz, h);
    b.ease *= Math.exp(-dt * 11);
    if (b.down) this.mark = null; else this.mark = { x: b.x, y: Math.max(this.floor(solid, b.x, b.z, b.y), this.ground.sea ?? -1e3), z: b.z };
  }
  private step(b: Body, solid: readonly Obstacle[], bounds: Bounds, wx: number, wz: number, h: number) {
    if (b.wet) { wx *= SWIM; wz *= SWIM; }
    // In the air you keep your speed and steer; standing still means no input, not a brake.
    const k = 1 - Math.exp(-h * (b.down ? 11 : 3.4)), far = b.down || !b.thrown ? 1 : 1.35, idle = !wx && !wz && !b.down;
    if (idle) { const s = Math.exp(-h * 0.7); b.vx *= s; b.vz *= s; } else { b.vx += (wx * far - b.vx) * k; b.vz += (wz * far - b.vz) * k; }
    b.air = b.down ? 0 : b.air + h;
    const m = this.ground.carousel;
    if (m && b.down && Math.abs(b.y - m.y) < 0.1 && Math.hypot(b.x - m.x, b.z - m.z) < m.r) { const a = MERRY * h, dx = b.x - m.x, dz = b.z - m.z, s = Math.sin(a), c = Math.cos(a); b.x = m.x + dx * c + dz * s; b.z = m.z + dz * c - dx * s; b.spin += a; }
    if (this.wantJump < EARLY && (b.down || (b.air < COYOTE && b.vy <= 0))) { this.throwUp(b, b.wet ? HEAVE : JUMP, false); this.wantJump = 9; }
    const jet = b.down ? this.ground.jets.findIndex((j) => b.y < 0.4 && b.y > -0.4 && Math.hypot(j.x - b.x, j.z - b.z) < j.r) : -1;
    if (jet >= 0) { this.throwUp(b, this.ground.jets[jet].kick, true); this.jet[jet] = 1; this.ring(b, 1.6); this.on?.('jet', jet, { ...b }); }
    const was = b.y;
    if (!b.down) { b.vy -= GRAVITY * h; b.y += b.vy * h; }
    // Coming down, an edge a little above your feet still counts as reached.
    const reach = !b.down && b.vy < 2.5 ? GRAB - 0.55 : 0;
    [b.x, b.z] = slide(solid, b.x + b.vx * h, b.z + b.vz * h, b.y + reach, bounds);
    // In deep water you float: the surface carries you like a floor that is slow to cross.
    const bed = this.floor(solid, b.x, b.z, b.y + reach), float = this.ground.sea === undefined ? -1e3 : this.ground.sea - DEEP, floor = Math.max(bed, float);
    if (b.down) {
      if (floor < b.y - 0.6) { b.down = false; b.vy = 0; } else { b.ease += b.y - floor; b.y = floor; b.wet = floor > bed; }
    } else if (b.vy > 0) {
      for (const o of solid) if (o.bottom > was + EYES && o.bottom < b.y + EYES + 0.15) { const dx = b.x - o.x, dz = b.z - o.z; if (Math.abs(dx * o.cos - dz * o.sin) < o.hx + BODY * 0.4 && Math.abs(dx * o.sin + dz * o.cos) < o.hz + BODY * 0.4) { b.y = Math.max(was, o.bottom - EYES - 0.15); b.vy = 0; break; } }
      if (floor > b.y && b.vy < 2.5) this.land(b, floor, floor > bed);
    } else if (b.y <= floor) this.land(b, floor, floor > bed);
  }
  private throwUp(b: Body, v: number, thrown: boolean) { b.vy = v; b.down = false; b.air = 0; b.thrown = thrown; b.wet = false; b.y += 0.02; }
  private land(b: Body, floor: number, wet = false) {
    if (wet) { const hit = -b.vy; Object.assign(b, { y: floor, down: true, wet: true, vy: 0, thrown: false }); b.vx *= 0.3; b.vz *= 0.3; b.ease = -Math.min(0.24, hit * 0.03); if (hit > 3) { const at = { x: b.x, y: this.ground.sea!, z: b.z }; this.ring(at, Math.min(4.5, hit * 0.34)); this.on?.('splash', Math.round(hit), at); } return; }
    b.wet = false;
    const hit = -b.vy, i = this.ground.cloths.findIndex((c) => Math.abs(c.y - floor) < 0.05 && Math.abs(b.x - c.x) < c.hx && Math.abs(b.z - c.z) < c.hz);
    b.ease += b.y - floor; b.y = floor; b.down = true; b.vy = 0; b.thrown = false;
    if (i >= 0) { this.throwUp(b, this.ground.cloths[i].kick, true); this.cloth[i] = 1; this.on?.('cloth', i, { ...b }); return; }
    if (hit > 4) { this.ring(b, Math.min(3.2, hit * 0.22)); this.on?.('land', Math.round(hit), { ...b }); }
  }
  private ring(b: Point, size: number) { this.rings.unshift({ x: b.x, y: b.y, z: b.z, age: 0, size }); if (this.rings.length > 6) this.rings.pop(); }

  /** Lanterns, the bell and its show. `b` is null when nobody is walking. */
  update(b: Body | null, dt: number) {
    this.wheel += (dt * Math.PI * 2) / TURN; this.merry += dt * MERRY;
    this.boats.forEach((q, i) => { if (this.ride?.on !== 'boat' || this.ride.i !== i) q.v = 0; });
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
      const near = Math.hypot(q.x - b.x, q.y - b.y - 1.2, q.z - b.z), reach = this.ground.bellReach ?? BELL, struck = near < reach && !this.beside;
      this.beside = near < (this.beside ? reach + 0.4 : reach);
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
