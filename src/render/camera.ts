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
  update(dt: number, time: number, venue: Venue, kick: number) {
    if (this.manual) return;
    const s = venue.cameras[this.shot], n = (f: number, p: number) => Math.sin(time * f + p) * 0.6 + Math.sin(time * f * 2.3 + p * 1.7) * 0.4;
    const scale = venue.room && venue.room.half < 14 ? (venue.room.half < 5 ? 0.1 : 0.35) : 1;
    this.pos.set(...s.pos);
    this.b.set(...s.look);
    if (this.shot === 'drone') {
      const a = time * 0.07, r = s.pos[2];
      this.pos.set(Math.sin(a) * r * 0.62, s.pos[1] + Math.sin(time * 0.11) * 3.2 * scale, Math.cos(a * 0.8) * r * 0.22 + r * 0.72);
    }
    const hand = this.shot === 'crowd' ? 1 : 0.45;
    this.pos.x += n(0.31, 0) * 0.16 * hand * scale;
    this.pos.y += n(0.43, 2) * 0.09 * hand * scale + kick * 0.02 * hand;
    this.b.x += n(0.37, 4) * 0.22 * hand * scale;
    this.b.y += n(0.29, 1) * 0.16 * hand * scale;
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
