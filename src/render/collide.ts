import * as THREE from 'three';
import type { Item } from '../core/types';
import { quatOf } from '../stages/kit';
import type { Venue } from '../stages';

interface Box { c: THREE.Vector3; inv: THREE.Quaternion; h: THREE.Vector3; rest?: { c: THREE.Vector3; q: THREE.Quaternion } }

/** Size and centre offset of an item's bounding box, in its own space. Shared by beams and the editor. */
export function itemBox(i: Item): { size: [number, number, number]; offset: [number, number, number] } {
  switch (i.kind) {
    case 'deck': case 'wall': case 'screen': return { size: [i.s[0], i.s[1], Math.max(0.12, i.s[2])], offset: [0, 0, 0] };
    case 'truss': {
      const bend = (i.s[1] * Math.PI) / 180, R = bend ? i.s[0] / bend : 0, sag = bend ? R * (1 - Math.cos(bend / 2)) : 0;
      return { size: [bend ? 2 * R * Math.sin(bend / 2) : i.s[0], i.s[2] + sag, i.s[2]], offset: [0, -sag / 2, 0] };
    }
    case 'speaker': return i.content === 'sub' ? { size: [1.2, 0.62 * i.s[1], 0.9], offset: [0, 0.31 * i.s[1], -0.45] } : { size: [1.35, 0.36 * i.s[0], 1.4], offset: [0, -0.18 * i.s[0], -0.3] };
    case 'booth': return { size: [4.6 * i.s[0], 1.5, 1.05], offset: [0, 0.75, 0] };
    case 'barrier': return { size: [i.s[0], 1.2, 0.9], offset: [0, 0.6, -0.1] };
    case 'strobe': return { size: [0.86, 0.4, 0.3], offset: [0, 0, 0] };
    case 'blinder': return { size: [0.5, 1, 0.25], offset: [0, 0, 0] };
    case 'laser': return { size: [0.4, 0.3, 0.6], offset: [0, 0.05, -0.15] };
    case 'beam': case 'spot': case 'wash': return { size: [0.56, 0.85, 0.56], offset: [0, -0.42, 0] };
    default: return { size: [0.6, 0.8, 0.6], offset: [0, 0.4, 0] };
  }
}

/** Finds where beams land, so light stops at decks, screens, walls and the ground. People are left out: they hide the light behind them by themselves. */
export class Colliders {
  private boxes: Box[] = [];
  private venue!: Venue;
  private o = new THREE.Vector3();
  private d = new THREE.Vector3();

  build(items: readonly Item[], venue: Venue) {
    this.venue = venue;
    this.boxes = items.filter((i) => ['deck', 'screen', 'wall', 'booth'].includes(i.kind)).map((i) => {
      const b = itemBox(i), q = quatOf(i.r);
      const c = new THREE.Vector3(...b.offset).applyQuaternion(q).add(new THREE.Vector3(...i.p));
      return { c, inv: q.clone().invert(), h: new THREE.Vector3(...b.size).multiplyScalar(0.5), rest: venue.hung?.groups.includes(i.group) ? { c: c.clone(), q: q.clone() } : undefined };
    });
  }
  /** Follows the body that hangs from motors. */
  move(by: THREE.Matrix4, turn: THREE.Quaternion) { for (const b of this.boxes) if (b.rest) { b.c.copy(b.rest.c).applyMatrix4(by); b.inv.copy(turn).multiply(b.rest.q).invert(); } }
  insideDeck(items: readonly Item[], x: number, z: number, margin: number, y = 0) {
    return items.some((i) => ((i.kind === 'deck' && i.p[1] + i.s[1] / 2 > y + 0.1 && i.p[1] - i.s[1] / 2 < 1.5) || (y === 0 && i.kind === 'speaker' && i.content === 'sub') || i.kind === 'truss' && i.p[1] - i.s[0] / 2 < 1 && i.group === 'towers') && Math.abs(x - i.p[0]) < (i.kind === 'deck' ? i.s[0] / 2 : 0.7) + margin && Math.abs(z - i.p[2]) < (i.kind === 'deck' ? i.s[2] / 2 : 0.7) + margin);
  }
  private offSlab(x: number, z: number) { const [a, b, c, d] = this.venue.mirror.rect; return x < a || x > c || z < b || z > d; }
  cast(x: number, y: number, z: number, dx: number, dy: number, dz: number, max: number): number {
    let best = max;
    if (dy < -1e-4 && !(this.venue.ground === 'void' && this.offSlab(x - (dx * y) / dy, z - (dz * y) / dy))) {
      best = Math.min(best, -y / dy);
    }
    const r = this.venue.room;
    if (r) {
      if (dy > 1e-4) best = Math.min(best, (r.height - y) / dy);
      if (Math.abs(dx) > 1e-4) best = Math.min(best, ((dx > 0 ? r.half : -r.half) - x) / dx);
      if (Math.abs(dz) > 1e-4) best = Math.min(best, ((dz > 0 ? r.front : r.back) - z) / dz);
    }
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      const o = this.o.set(x, y, z).sub(b.c).applyQuaternion(b.inv), d = this.d.set(dx, dy, dz).applyQuaternion(b.inv);
      let t0 = 0, t1 = best;
      const hx = b.h.x, hy = b.h.y, hz = b.h.z;
      if (Math.abs(d.x) < 1e-6) { if (Math.abs(o.x) > hx) continue; }
      else { const p = (-hx - o.x) / d.x, q = (hx - o.x) / d.x; t0 = Math.max(t0, p < q ? p : q); t1 = Math.min(t1, p > q ? p : q); if (t0 >= t1) continue; }
      if (Math.abs(d.y) < 1e-6) { if (Math.abs(o.y) > hy) continue; }
      else { const p = (-hy - o.y) / d.y, q = (hy - o.y) / d.y; t0 = Math.max(t0, p < q ? p : q); t1 = Math.min(t1, p > q ? p : q); if (t0 >= t1) continue; }
      if (Math.abs(d.z) < 1e-6) { if (Math.abs(o.z) > hz) continue; }
      else { const p = (-hz - o.z) / d.z, q = (hz - o.z) / d.z; t0 = Math.max(t0, p < q ? p : q); t1 = Math.min(t1, p > q ? p : q); }
      // Ignore the box the light is standing in or bolted to.
      if (t0 < t1 && t0 > 0.35) best = Math.min(best, t0 + 0.25);
    }
    return Math.max(0.5, best);
  }
}
