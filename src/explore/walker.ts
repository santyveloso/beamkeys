/** First-person walking: WASD or arrows, mouse to look, Shift to run. Reports the door or light desk in reach. */
import type { Item, StageId } from '../core/types';
import { itemBox } from '../render/collide';
import type { Engine } from '../render/engine';
import type { Venue } from '../stages';
import { DOORS, arrival, inDoor, type Door } from '../stages/doors';
import { EYES, floorAt, obstaclesOf, slide, type Bounds, type Obstacle } from './walk';

const MOVE: Record<string, [number, number]> = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
export class Walker {
  active = false;
  x = 0; y = 0; z = 0; yaw = 0; pitch = 0;
  /** Set when you step up to a door; the controller travels. */
  onDoor: ((to: StageId) => void) | null = null;
  /** The browser took the mouse back (Escape). */
  onUnlocked: (() => void) | null = null;
  /** Mouse sensitivity, and whether a menu has the attention right now. */
  look = 1;
  paused = false;
  private vx = 0;
  private vz = 0;
  private stride = 0;
  private held = new Set<string>();
  private solid: Obstacle[] = [];
  private bounds: Bounds = [0, 0, 0, 0];
  private doors: Door[] = [];
  private desk: { x: number; z: number } | null = null;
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
    this.yaw -= Math.max(-150, Math.min(150, dx)) * 0.0024 * this.look;
    this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch - Math.max(-150, Math.min(150, dy)) * 0.0022 * this.look));
  }
  key(code: string, down: boolean): boolean {
    if (!(code in MOVE) && !code.startsWith('Shift')) return false;
    if (down) this.held.add(code); else this.held.delete(code);
    return code in MOVE;
  }
  release() { this.held.clear(); this.drag = false; }

  load(venue: Venue, items: readonly Item[], from?: StageId) {
    this.solid = obstaclesOf(items, itemBox, venue.solid);
    const r = venue.room;
    this.bounds = venue.walk ?? (r ? [-r.half + 0.3, r.back + 0.3, r.half - 0.3, r.front - 0.1] : venue.bounds);
    this.doors = DOORS[venue.id];
    const b = items.find((i) => i.kind === 'booth');
    this.desk = b ? { x: b.p[0], z: b.p[2] } : null;
    const a = arrival(venue.id, from);
    // In a venue the first thing you see is the show.
    if (!venue.place) a.yaw = Math.atan2(a.x - venue.rig.cx, a.z - venue.rig.cz);
    Object.assign(this, { x: a.x, z: a.z, yaw: a.yaw, pitch: 0.04, y: 0, vx: 0, vz: 0 });
  }
  pause(on: boolean) { this.paused = on; this.release(); if (on && this.locked) document.exitPointerLock(); }
  setActive(on: boolean) {
    this.active = on;
    this.release();
    if (on) this.engine.rig.manual = true;
    else if (this.locked) document.exitPointerLock();
  }
  /** The desk is in reach from the floor in front of the stage too: nobody should have to find the stairs. */
  get nearDesk() { return !!this.desk && Math.hypot(this.x - this.desk.x, this.z - this.desk.z) < 6.5; }

  update(dt: number) {
    if (!this.active) return;
    let mx = 0, mz = 0;
    for (const c of this.held) if (MOVE[c]) { mx += MOVE[c][0]; mz += MOVE[c][1]; }
    const n = Math.hypot(mx, mz) || 1, pace = (this.held.has('ShiftLeft') || this.held.has('ShiftRight') ? 6.6 : 3.5) * (Math.hypot(mx, mz) ? 1 : 0), s = Math.sin(this.yaw), c = Math.cos(this.yaw), k = 1 - Math.exp(-dt * 11);
    this.vx += (((mx * c - mz * s) / n) * pace - this.vx) * k;
    this.vz += (((-mx * s - mz * c) / n) * pace - this.vz) * k;
    const ox = this.x, oz = this.z;
    [this.x, this.z] = slide(this.solid, ox + this.vx * dt, oz + this.vz * dt, this.y, this.bounds);
    this.y += (floorAt(this.solid, this.x, this.z, this.y) - this.y) * (1 - Math.exp(-dt * 14));
    const went = Math.hypot(this.x - ox, this.z - oz);
    this.stride += went * 2.1;
    const cam = this.engine.rig.camera, bob = Math.min(1, went / Math.max(dt, 1e-3) / 3.5);
    cam.position.set(this.x + Math.cos(this.stride * 0.5) * 0.018 * bob * c, this.y + EYES + Math.sin(this.stride) * 0.028 * bob, this.z - Math.cos(this.stride * 0.5) * 0.018 * bob * s);
    const cp = Math.cos(this.pitch);
    cam.up.set(0, 1, 0);
    cam.lookAt(cam.position.x - s * cp, cam.position.y + Math.sin(this.pitch), cam.position.z - c * cp);
    cam.fov = Math.min(95, 66 * Math.max(1, 1.45 / cam.aspect));
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const door = this.doors.find((d) => inDoor(d, this.x, this.z));
    if (door) this.onDoor?.(door.to);
  }
}
