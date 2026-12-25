/** First-person walking: WASD or arrows, mouse to look, Shift to run. Reports the door or light desk in reach. */
import type { Item, StageId } from '../core/types';
import { itemBox } from '../render/collide';
import type { Engine } from '../render/engine';
import type { Venue } from '../stages';
import { DOORS, arrival, inDoor, type Door } from '../stages/doors';
import { accessOf, openBarriers, ropeOf, stepsOf, type Access } from '../stages/vip';
import { body, type Offer, type Toys } from './toys';
import { EYES, floorAt, obstaclesOf, stride, type Bounds, type Obstacle } from './walk';

const MOVE: Record<string, [number, number]> = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
export class Walker {
  active = false;
  x = 0; y = 0; z = 0; yaw = 0; pitch = 0;
  /** Set when you step up to a door; the controller travels. */
  onDoor: ((to: StageId, door: boolean) => void) | null = null;
  onStep: (() => void) | null = null;
  /** The browser took the mouse back (Escape). */
  onUnlocked: (() => void) | null = null;
  /** Mouse sensitivity, and whether a menu has the attention right now. */
  look = 1;
  paused = false;
  /** The picture is shown the other way round, so left and right are too. */
  mirrored = false;
  private vx = 0;
  private vz = 0;
  private stride = 0;
  private held = new Set<string>();
  solid: Obstacle[] = [];
  bounds: Bounds = [0, 0, 0, 0];
  private doors: Door[] = [];
  private desk: { x: number; z: number } | null = null;
  private access: Access | null = null;
  private rope: Obstacle | null = null;
  private card: { x: number; z: number } | null = null;
  /** With the pass the rope is gone and the stairs are yours. */
  vip = false;
  /** Things in this place that throw you about, and the body they throw. */
  toys: Toys | null = null;
  readonly body = body();
  private drag = false;
  private off: (() => void)[] = [];

  constructor(private engine: Engine, private canvas: HTMLCanvasElement) {
    const on = <K extends keyof DocumentEventMap>(t: K, f: (e: DocumentEventMap[K]) => void) => { document.addEventListener(t, f); this.off.push(() => document.removeEventListener(t, f)); };
    on('pointerdown', (e) => {
      if (!this.active || e.target !== canvas) return;
      this.drag = true;
      // Without permission to capture the mouse, dragging still turns the head.
      try { void Promise.resolve(canvas.requestPointerLock()).catch(() => undefined); } catch { /* not supported */ }
    });
    on('pointerup', () => { this.drag = false; });
    on('pointerlockchange', () => { if (!this.locked && this.active && !this.paused) this.onUnlocked?.(); });
    on('mousemove', (e) => { if (this.active && !this.paused && (this.locked || this.drag)) this.turn(e.movementX, e.movementY); });
  }
  dispose() { this.off.forEach((f) => f()); }
  get locked() { return document.pointerLockElement === this.canvas; }

  private turn(dx: number, dy: number) {
    this.yaw -= (this.mirrored ? -1 : 1) * Math.max(-150, Math.min(150, dx)) * 0.0024 * this.look;
    this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch - Math.max(-150, Math.min(150, dy)) * 0.0022 * this.look));
  }
  key(code: string, down: boolean): boolean {
    if (code === 'Space' && this.toys) { if (down && !this.held.has(code)) this.toys.jump(); if (down) this.held.add(code); else this.held.delete(code); return true; }
    if (!(code in MOVE) && !code.startsWith('Shift')) return false;
    if (down) this.held.add(code); else this.held.delete(code);
    return code in MOVE;
  }
  release() { this.held.clear(); this.drag = false; }

  load(venue: Venue, items: readonly Item[], from?: StageId) {
    const a = (this.access = accessOf(venue, items));
    this.solid = [...obstaclesOf(openBarriers(items, a), itemBox, venue.solid), ...(a ? stepsOf(a) : [])];
    this.rope = a && ropeOf(a);
    this.card = venue.pass ? { x: venue.pass[0], z: venue.pass[2] } : null;
    const r = venue.room;
    this.bounds = venue.walk ?? (r ? [-r.half + 0.3, r.back + 0.3, r.half - 0.3, r.front - 0.1] : venue.bounds);
    this.doors = DOORS[venue.id];
    const b = items.find((i) => i.kind === 'booth');
    this.desk = b ? { x: b.p[0], z: b.p[2] } : null;
    const at = arrival(venue.id, from);
    // In a venue the first thing you see is the show.
    if (!venue.place) at.yaw = Math.atan2(at.x - venue.rig.cx, at.z - venue.rig.cz);
    Object.assign(this, { x: at.x, z: at.z, yaw: at.yaw, pitch: 0.04, y: 0, vx: 0, vz: 0 });
    if (this.toys !== (venue.toys ?? null)) { this.toys?.hush(); this.toys = venue.toys ?? null; }
    Object.assign(this.body, body(at.x, at.z));
  }
  /** `E` on something that carries you. */
  use() { return !!this.toys?.use(this.body, this.solid); }
  pause(on: boolean) { this.paused = on; this.release(); if (on && this.locked) document.exitPointerLock(); }
  setActive(on: boolean) {
    this.active = on;
    this.engine.world.walking = on;
    this.release();
    if (on) this.engine.rig.manual = true;
    else if (this.locked) document.exitPointerLock();
  }
  /** The desk is in reach from the floor in front of the stage too: nobody should have to find the stairs. */
  get nearDesk() { return !!this.desk && Math.hypot(this.x - this.desk.x, this.z - this.desk.z) < 6.5; }

  /** What is in reach besides the desk: the pass on the counter, or a rope you cannot cross yet. */
  get near(): 'pass' | 'rope' | Offer | null {
    if (this.toys) return this.toys.offer(this.body);
    if (this.vip) return null;
    if (this.card && Math.hypot(this.x - this.card.x, this.z - this.card.z) < 2.1) return 'pass';
    return this.rope && Math.hypot(this.x - this.rope.x, this.z - this.rope.z) < 2.6 ? 'rope' : null;
  }
  update(dt: number) {
    this.toys?.update(this.active ? this.body : null, dt);
    if (!this.active) return;
    let mx = 0, mz = 0;
    for (const c of this.held) if (MOVE[c]) { mx += MOVE[c][0]; mz += MOVE[c][1]; }
    if (this.mirrored) mx = -mx;
    const n = Math.hypot(mx, mz) || 1, pace = (this.held.has('ShiftLeft') || this.held.has('ShiftRight') ? 6.6 : 3.5) * (Math.hypot(mx, mz) ? 1 : 0), s = Math.sin(this.yaw), c = Math.cos(this.yaw), k = 1 - Math.exp(-dt * 11);
    const ox = this.x, oz = this.z, wx = ((mx * c - mz * s) / n) * pace, wz = ((-mx * s - mz * c) / n) * pace, t = this.toys, q = this.body;
    if (t) {
      // Thrown high, you always steer at a run: nobody should miss a roof for want of a third key.
      const k2 = q.thrown && pace ? 6.6 / pace : 1;
      t.move(q, this.solid, this.bounds, wx * k2, wz * k2, dt, Math.sign(mx), Math.sign(mz));
      // A boat or a carousel that turns takes your eyes with it.
      this.yaw += q.spin; q.spin = 0;
      Object.assign(this, { x: q.x, y: q.y + q.ease, z: q.z, vx: q.vx, vz: q.vz });
    } else {
      this.vx += (wx - this.vx) * k;
      this.vz += (wz - this.vz) * k;
      // Short steps, so a slow frame never carries you through a counter.
      const solid = this.rope && !this.vip ? [...this.solid, this.rope] : this.solid, pads = this.access?.pads ?? [], n2 = Math.max(1, Math.ceil((Math.hypot(this.vx, this.vz) * dt) / 0.12)), h = dt / n2;
      for (let i = 0; i < n2; i++) {
        [this.x, this.z] = stride(solid, pads, this.bounds, this.y, this.x, this.z, this.x + this.vx * h, this.z + this.vz * h);
        this.y += (floorAt(this.solid, this.x, this.z, this.y) - this.y) * (1 - Math.exp(-h * 14));
      }
    }
    const went = t && (!q.down || q.wet || t.ride) ? 0 : Math.hypot(this.x - ox, this.z - oz);
    const previous = this.stride;
    this.stride += went * 2.1;
    if (Math.floor(previous / Math.PI) !== Math.floor(this.stride / Math.PI)) this.onStep?.();
    const cam = this.engine.rig.camera, bob = Math.min(1, went / Math.max(dt, 1e-3) / 3.5);
    cam.position.set(this.x + Math.cos(this.stride * 0.5) * 0.018 * bob * c, this.y + EYES + Math.sin(this.stride) * 0.028 * bob, this.z - Math.cos(this.stride * 0.5) * 0.018 * bob * s);
    const cp = Math.cos(this.pitch);
    cam.up.set(0, 1, 0);
    cam.lookAt(cam.position.x - s * cp, cam.position.y + Math.sin(this.pitch), cam.position.z - c * cp);
    cam.fov = Math.min(95, 66 * Math.max(1, 1.45 / cam.aspect));
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const door = this.doors.find((d) => inDoor(d, this.x, this.z));
    if (door && (!t || (!t.ride && Math.abs(q.y) < 1))) this.onDoor?.(door.to, !door.look);
  }
}
