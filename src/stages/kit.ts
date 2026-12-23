/** Helpers to lay out rigs in metres. Item ids are stable, so key bindings and saved shows survive rebuilds. */
import * as THREE from 'three';
import type { Item, ItemKind, Vec3 } from '../core/types';

const R2D = 180 / Math.PI;
const round = (v: number) => Math.round(v * 1000) / 1000;
const e = new THREE.Euler(), m = new THREE.Matrix4(), q = new THREE.Quaternion();

export const quatOf = (r: Vec3, out = new THREE.Quaternion()) => out.setFromEuler(e.set(r[0] / R2D, r[1] / R2D, r[2] / R2D, 'YXZ'));
export function eulerOf(quat: THREE.Quaternion): Vec3 {
  e.setFromQuaternion(quat, 'YXZ');
  return [round(e.x * R2D), round(e.y * R2D), round(e.z * R2D)];
}

/** Point and orientation at `t` (0..1) along a truss, which may be bent into an arc. */
export function alongTruss(item: Item, t: number, pos: THREE.Vector3, quat: THREE.Quaternion) {
  const L = item.s[0], bend = (item.s[1] * Math.PI) / 180, phi = bend * (t - 0.5);
  if (Math.abs(bend) < 1e-3) pos.set(L * (t - 0.5), 0, 0);
  else { const R = L / bend; pos.set(R * Math.sin(phi), R * (Math.cos(phi) - 1), 0); }
  const base = quatOf(item.r, q);
  pos.applyQuaternion(base).add(new THREE.Vector3(...item.p));
  quat.copy(base).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -phi));
}

export class StageKit {
  items: Item[] = [];
  private n = new Map<string, number>();
  add(kind: ItemKind, group: string, p: Vec3, o: Partial<Omit<Item, 'id' | 'kind' | 'group' | 'p'>> = {}): Item {
    const k = (this.n.get(group) ?? 0) + 1;
    this.n.set(group, k);
    const item: Item = { id: `${group}-${k}`, kind, group, p: p.map(round) as Vec3, r: [0, 0, 0], s: [1, 1, 1], ...o };
    this.items.push(item);
    return item;
  }
  /** Truss between two points. `bend` in degrees; the arc bulges towards `bulge`. */
  truss(group: string, a: Vec3, b: Vec3, o: { bend?: number; width?: number; bulge?: Vec3; color?: string; led?: boolean } = {}): Item {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), x = B.clone().sub(A), chord = x.length();
    x.normalize();
    const y = new THREE.Vector3(...(o.bulge ?? [0, 1, 0]));
    if (Math.abs(y.dot(x)) > 0.99) y.set(0, 0, -1);
    y.addScaledVector(x, -y.dot(x)).normalize();
    const z = x.clone().cross(y), bend = ((o.bend ?? 0) * Math.PI) / 180;
    const len = bend ? (chord * bend) / (2 * Math.sin(bend / 2)) : chord, sag = bend ? (len / bend) * (1 - Math.cos(bend / 2)) : 0;
    const mid = A.add(B).multiplyScalar(0.5).addScaledVector(y, sag);
    return this.add('truss', group, [mid.x, mid.y, mid.z], { r: eulerOf(q.clone().setFromRotationMatrix(m.makeBasis(x, y, z))), s: [round(len), o.bend ?? 0, o.width ?? 0.5], ...(o.color ? { color: o.color } : {}), ...(o.led ? { content: 'led' } : {}) });
  }
  /** Hangs `n` fixtures evenly under a truss. `aim` receives the position and returns yaw, pitch. */
  hang(kind: ItemKind, group: string, truss: Item, n: number, aim: (p: THREE.Vector3, t: number) => [number, number], o: { from?: number; to?: number; side?: 1 | -1 } = {}) {
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), from = o.from ?? 0.06, to = o.to ?? 0.94, side = o.side ?? -1;
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? (from + to) / 2 : from + ((to - from) * i) / (n - 1);
      alongTruss(truss, t, pos, quat);
      pos.add(new THREE.Vector3(0, side * (truss.s[2] / 2 + 0.04), 0).applyQuaternion(quat));
      const r = side > 0 ? quat.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI)) : quat;
      const [yaw, pitch] = aim(pos, t);
      this.add(kind, group, [pos.x, pos.y, pos.z], { r: eulerOf(r), aim: [round(yaw), round(pitch)] });
    }
  }
  /** Same call for the left and right side. */
  mirror(f: (s: 1 | -1) => void) { f(-1); f(1); }
}
/** Floor-standing fixture: the head points up. */
export const FLOOR: Vec3 = [180, 0, 0];
