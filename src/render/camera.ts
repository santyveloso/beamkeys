import * as THREE from 'three';
import type { CameraId, Venue } from '../stages';

/** Four shots per venue. Moves between them are eased, and every shot breathes like a real operator. */
export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 420);
  shot: CameraId = 'crowd';
  /** Set by the editor: the shots pause and the mouse takes over. */
  manual = false;
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private fromPos = new THREE.Vector3();
  private fromLook = new THREE.Vector3();
  private fromFov = 45;
  private blend = 1;
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();

  cut(shot: CameraId) { this.shot = shot; this.blend = 1; }
  go(shot: CameraId) {
    if (shot === this.shot && this.blend >= 1 && !this.manual) return;
    this.fromPos.copy(this.camera.position);
    this.fromLook.copy(this.look);
    this.fromFov = this.camera.fov;
    this.shot = shot;
    this.manual = false;
    this.blend = 0;
  }
  /** How far a camera may go before it touches the walls or the ceiling. A vault is lower at the sides. */
  private limit(v: Venue): { x: number; y: (x: number) => number } {
    const r = v.room;
    if (!r) return { x: Infinity, y: () => Infinity };
    if (r.style === 'vault') return { x: r.half * 0.62, y: (x) => r.height * (0.32 + 0.68 * Math.sqrt(1 - Math.min(1, (x / r.half) ** 2))) - 0.7 };
    return { x: r.half - (r.style === 'arena' ? 17 : 1.6), y: () => (r.open ? Infinity : r.height - 0.9) };
  }
  update(dt: number, time: number, venue: Venue, kick: number) {
    if (this.manual) return;
    const s = venue.cameras[this.shot], n = (f: number, p: number) => Math.sin(time * f + p) * 0.6 + Math.sin(time * f * 2.3 + p * 1.7) * 0.4;
    const scale = venue.room && venue.room.half < 14 ? (venue.room.half < 5 ? 0.1 : 0.35) : 1;
    this.pos.set(...s.pos);
    this.b.set(...s.look);
    if (this.shot === 'drone') {
      const a = time * 0.07, r = s.pos[2];
      this.pos.set(Math.sin(a) * Math.min(r * 0.62, this.limit(venue).x), s.pos[1] + Math.sin(time * 0.11) * 3.2 * scale, Math.cos(a * 0.8) * r * 0.22 + r * 0.72);
    }
    const hand = s.dolly ? 0 : this.shot === 'crowd' ? 1 : 0.45;
    // On rails down the middle of the room: in and out, never to the side.
    if (s.dolly) this.pos.z -= s.dolly * (0.5 - 0.5 * Math.cos(time * 0.16));
    this.pos.x += n(0.31, 0) * 0.16 * hand * scale;
    this.pos.y += n(0.43, 2) * 0.09 * hand * scale + kick * 0.02 * hand;
    this.b.x += n(0.37, 4) * 0.22 * hand * scale;
    this.b.y += n(0.29, 1) * 0.16 * hand * scale;
    if (venue.room) {
      const m = this.limit(venue);
      this.pos.x = Math.max(-m.x, Math.min(m.x, this.pos.x)); this.pos.z = Math.max(venue.room.back + 0.7, Math.min(venue.room.front - 0.7, this.pos.z));
      this.pos.y = Math.min(this.pos.y, m.y(this.pos.x));
    }
    // Vertical windows still have to show the whole rig.
    const fov = Math.min(100, s.fov * Math.max(1, 1.45 / this.camera.aspect));
    this.blend = Math.min(1, this.blend + dt / 1.6);
    const k = this.blend * this.blend * (3 - 2 * this.blend);
    this.camera.position.copy(this.a.copy(this.fromPos).lerp(this.pos, k));
    this.look.copy(this.fromLook).lerp(this.b, k);
    this.camera.fov = this.fromFov + (fov - this.fromFov) * k;
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.look);
    this.camera.updateProjectionMatrix();
  }
}
