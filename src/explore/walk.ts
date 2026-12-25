/** Walking without a physics engine: a circle that slides along boxes. Pure, so it can be tested without a browser. */
import type { Item } from '../core/types';

export const BODY = 0.34, EYES = 1.68, STEP = 0.55;
export interface Obstacle { x: number; z: number; hx: number; hz: number; sin: number; cos: number; bottom: number; top: number }
export type Bounds = [number, number, number, number];

const SOLID = ['deck', 'wall', 'booth', 'barrier', 'speaker', 'screen'];
export function obstaclesOf(items: readonly Item[], box: (i: Item) => { size: [number, number, number]; offset: [number, number, number] }, extra: readonly Obstacle[] = []): Obstacle[] {
  const out = [...extra];
  for (const i of items) {
    if (!SOLID.includes(i.kind)) continue;
    const { size, offset } = box(i), a = (i.r[1] * Math.PI) / 180, sin = Math.sin(a), cos = Math.cos(a);
    out.push({ x: i.p[0] + offset[0] * cos + offset[2] * sin, z: i.p[2] - offset[0] * sin + offset[2] * cos, hx: size[0] / 2, hz: size[2] / 2, sin, cos, bottom: i.p[1] + offset[1] - size[1] / 2, top: i.p[1] + offset[1] + size[1] / 2 });
  }
  return out;
}
/** Local coordinates of a point inside a turned box. */
const local = (o: Obstacle, x: number, z: number): [number, number] => { const dx = x - o.x, dz = z - o.z; return [dx * o.cos - dz * o.sin, dx * o.sin + dz * o.cos]; };

/** Highest floor you can stand on here without climbing more than one step. `base` is the bare ground. */
export function floorAt(list: readonly Obstacle[], x: number, z: number, from: number, base = 0): number {
  let y = base;
  for (const o of list) if (o.top <= from + STEP && o.top > y) { const [u, v] = local(o, x, z); if (Math.abs(u) < o.hx && Math.abs(v) < o.hz) y = o.top; }
  return y;
}
/** Moves out of everything solid, keeping the part of the movement that slides along it. */
export function slide(list: readonly Obstacle[], x: number, z: number, y: number, b: Bounds): [number, number] {
  for (let pass = 0; pass < 3; pass++) for (const o of list) {
    if (o.top <= y + STEP || o.bottom >= y + EYES + 0.15) continue;
    const [u, v] = local(o, x, z);
    // Most obstacles are well outside the walking circle, even on a crowded floor.
    if (Math.abs(u) > o.hx + BODY || Math.abs(v) > o.hz + BODY) continue;
    const nu = Math.min(o.hx, Math.max(-o.hx, u)), nv = Math.min(o.hz, Math.max(-o.hz, v));
    let du = u - nu, dv = v - nv, d = Math.hypot(du, dv);
    if (d >= BODY) continue;
    if (d < 1e-6) { // Already inside: leave through the nearest side.
      const ex = o.hx - Math.abs(u), ez = o.hz - Math.abs(v);
      if (ex < ez) { du = Math.sign(u) || 1; dv = 0; d = -ex; } else { du = 0; dv = Math.sign(v) || 1; d = -ez; }
    } else { du /= d; dv /= d; }
    const k = BODY - d;
    x += (du * o.cos + dv * o.sin) * k; z += (-du * o.sin + dv * o.cos) * k;
  }
  return [Math.min(b[2] - BODY, Math.max(b[0] + BODY, x)), Math.min(b[3] - BODY, Math.max(b[1] + BODY, z))];
}

/** One step of a walk. `pads` are the stage and its stairs: up there you stay on them, so nobody falls off the edge. */
export function stride(solid: readonly Obstacle[], pads: readonly Bounds[], bounds: Bounds, y: number, ox: number, oz: number, x: number, z: number): [number, number] {
  const on = (px: number, pz: number) => pads.some((r) => px > r[0] && px < r[2] && pz > r[1] && pz < r[3]), high = y > 0.3 && on(ox, oz), [nx, nz] = slide(solid, x, z, y, high ? [-1e3, -1e3, 1e3, 1e3] : bounds);
  return !high || on(nx, nz) ? [nx, nz] : on(nx, oz) ? [nx, oz] : on(ox, nz) ? [ox, nz] : [ox, oz];
}
