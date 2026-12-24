/**
 * People as smooth bodies: each pose is a set of rounded limbs blended together and turned into a mesh
 * (surface nets). That gives believable shoulders, necks and hands in silhouette without any asset files.
 */
import * as THREE from 'three';

type P = [number, number, number];
interface Limb { a: P; b: P; ra: number; rb: number; part: number; arm: boolean }
/** Parts: 0 skin, 1 top, 2 trousers, 3 hair, 4 phone. */
interface Arm { side: number; elbow: P; hand: P }
interface Pose { arms: Arm[]; limbs: Limb[]; armSide: number }

const POSES = ['idle', 'oneArm', 'bothArms', 'phone', 'clap', 'dj', 'longHair', 'cap', 'curly', 'bun', 'hood', 'capCalm', 'curlyCalm'] as const;
export type PoseName = (typeof POSES)[number];
export const CROWD_POSES: PoseName[] = ['idle', 'oneArm', 'bothArms', 'phone', 'clap', 'longHair', 'cap', 'curly', 'bun', 'hood', 'capCalm', 'curlyCalm'];

export function pose(name: PoseName): Pose {
  const L: Limb[] = [], limb = (a: P, b: P, ra: number, rb: number, part: number, isArm = false) => L.push({ a, b, ra, rb, part, arm: isArm });
  limb([0, 1.0, 0], [0, 1.16, 0.01], 0.125, 0.118, 1);
  limb([0, 1.16, 0.01], [0, 1.34, 0], 0.125, 0.135, 1);
  limb([-0.13, 1.4, -0.01], [0.13, 1.4, -0.01], 0.078, 0.078, 1);
  limb([-0.07, 0.95, 0], [0.07, 0.95, 0], 0.115, 0.115, 2);
  for (const s of [-1, 1]) {
    limb([s * 0.085, 0.9, 0], [s * 0.105, 0.5, 0.02], 0.09, 0.062, 2);
    limb([s * 0.105, 0.5, 0.02], [s * 0.11, 0.08, -0.02], 0.06, 0.045, 2);
    limb([s * 0.11, 0.05, -0.02], [s * 0.13, 0.04, 0.13], 0.045, 0.036, 2);
  }
  limb([0, 1.42, -0.01], [0, 1.52, 0.005], 0.052, 0.05, 0);
  limb([0, 1.6, 0.01], [0, 1.665, 0], 0.075, 0.092, 0);
  limb([0, 1.67, -0.02], [0, 1.7, -0.015], 0.1, 0.092, 3);
  if (name === 'longHair' || name === 'phone') limb([0, 1.64, -0.055], [0, 1.4, -0.09], 0.085, 0.055, 3);
  if (name === 'cap' || name === 'capCalm') { limb([0, 1.72, 0], [0, 1.725, 0.02], 0.098, 0.098, 1); limb([-0.04, 1.7, 0.12], [0.04, 1.7, 0.12], 0.02, 0.02, 1); }
  if (name === 'curly' || name === 'curlyCalm') { limb([-0.025, 1.71, -0.03], [0.025, 1.71, -0.03], 0.122, 0.122, 3); limb([0, 1.62, -0.07], [0, 1.77, -0.02], 0.11, 0.1, 3); }
  if (name === 'bun') { limb([0, 1.8, -0.07], [0, 1.82, -0.075], 0.05, 0.045, 3); }
  if (name === 'hood') { limb([0, 1.68, -0.035], [0, 1.72, -0.02], 0.122, 0.105, 1); limb([0, 1.6, -0.06], [0, 1.46, -0.06], 0.1, 0.095, 1); }
  if (name === 'idle' || name === 'oneArm' || name === 'clap') { limb([0.03, 1.755, 0.035], [-0.05, 1.75, 0.0], 0.045, 0.05, 3); }
  const arms: Arm[] = [];
  const arm = (s: number, elbow: P, hand: P) => {
    arms.push({ side: s, elbow, hand });
    limb([s * 0.185, 1.395, 0], elbow, 0.058, 0.043, 1, true);
    limb(elbow, hand, 0.04, 0.03, 0, true);
    const d = new THREE.Vector3(...hand).sub(new THREE.Vector3(...elbow)).normalize().multiplyScalar(0.09);
    limb(hand, [hand[0] + d.x, hand[1] + d.y, hand[2] + d.z], 0.038, 0.026, 0, true);
  };
  const down = (s: number) => arm(s, [s * 0.255, 1.13, -0.03], [s * 0.235, 0.92, 0.1]);
  let armSide = 0;
  if (name === 'oneArm' || name === 'cap' || name === 'curly') { down(-1); arm(1, [0.29, 1.62, 0.09], [0.23, 1.88, 0.12]); armSide = 1; }
  else if (name === 'bothArms' || name === 'bun') { for (const s of [-1, 1]) arm(s, [s * 0.33, 1.6, 0.06], [s * 0.36, 1.86, 0.1]); armSide = 2; }
  else if (name === 'phone') {
    down(-1); arm(1, [0.25, 1.5, 0.2], [0.13, 1.76, 0.27]); limb([0.12, 1.84, 0.3], [0.12, 1.9, 0.3], 0.03, 0.03, 4); armSide = 1;
  } else if (name === 'clap') { for (const s of [-1, 1]) arm(s, [s * 0.3, 1.66, 0.1], [s * 0.07, 1.88, 0.16]); armSide = 2; }
  else if (name === 'dj') { arm(-1, [-0.31, 1.16, 0.08], [-0.24, 1.08, 0.34]); arm(1, [0.31, 1.18, 0.1], [0.28, 1.1, 0.36]); }
  else { down(-1); down(1); }
  return { arms, limbs: L, armSide };
}

function limbDistance(p: P, l: Limb): number {
  const bx = l.b[0] - l.a[0], by = l.b[1] - l.a[1], bz = l.b[2] - l.a[2], px = p[0] - l.a[0], py = p[1] - l.a[1], pz = p[2] - l.a[2];
  const t = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (l.ra + (l.rb - l.ra) * t);
}

/** `cell` is the mesh resolution in metres: small for people near the camera, large for the back rows. */
export function personGeometry(name: PoseName, cell: number): THREE.BufferGeometry {
  const { limbs, armSide } = pose(name), lo: P = [-0.55, -0.03, -0.3], hi: P = [0.55, 2.08, 0.5], K = 0.035;
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1;
  const field = new Float32Array(nx * ny * nz), q: P = [0, 0, 0], min = cell * 0.6;
  const dist = (p: P) => {
    let d = 1e9;
    for (const l of limbs) {
      // Limbs thinner than the grid are fattened so distant people keep their arms.
      const e = limbDistance(p, l) - Math.max(0, min - Math.min(l.ra, l.rb));
      const h = Math.max(K - Math.abs(d - e), 0) / K;
      d = Math.min(d, e) - h * h * K * 0.25;
    }
    return d;
  };
  for (let z = 0, i = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) {
    q[0] = lo[0] + x * cell; q[1] = lo[1] + y * cell; q[2] = lo[2] + z * cell;
    field[i] = dist(q);
  }
  const id = new Int32Array(nx * ny * nz).fill(-1), pos: number[] = [], idx: number[] = [];
  const at = (x: number, y: number, z: number) => (z * ny + y) * nx + x;
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let sx = 0, sy = 0, sz = 0, n = 0;
    const edge = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
      const a = field[at(x + x0, y + y0, z + z0)], b = field[at(x + x1, y + y1, z + z1)];
      if (a < 0 === b < 0) return;
      const t = a / (a - b);
      sx += x0 + (x1 - x0) * t; sy += y0 + (y1 - y0) * t; sz += z0 + (z1 - z0) * t; n++;
    };
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { edge(0, a, b, 1, a, b); edge(a, 0, b, a, 1, b); edge(a, b, 0, a, b, 1); }
    if (n) { id[at(x, y, z)] = pos.length / 3; pos.push(lo[0] + (x + sx / n) * cell, lo[1] + (y + sy / n) * cell, lo[2] + (z + sz / n) * cell); }
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const s = field[at(x, y, z)] < 0;
    if (s !== field[at(x + 1, y, z)] < 0) quad(id[at(x, y - 1, z - 1)], id[at(x, y, z - 1)], id[at(x, y, z)], id[at(x, y - 1, z)], !s);
    if (s !== field[at(x, y + 1, z)] < 0) quad(id[at(x - 1, y, z - 1)], id[at(x - 1, y, z)], id[at(x, y, z)], id[at(x, y, z - 1)], !s);
    if (s !== field[at(x, y, z + 1)] < 0) quad(id[at(x - 1, y - 1, z)], id[at(x, y - 1, z)], id[at(x, y, z)], id[at(x - 1, y, z)], !s);
  }
  const n = pos.length / 3, normal = new Float32Array(n * 3), info = new Float32Array(n * 2), e = 0.01;
  for (let i = 0; i < n; i++) {
    const p: P = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], d = dist(p);
    const gx = dist([p[0] + e, p[1], p[2]]) - d, gy = dist([p[0], p[1] + e, p[2]]) - d, gz = dist([p[0], p[1], p[2] + e]) - d, len = Math.hypot(gx, gy, gz) || 1;
    normal[i * 3] = gx / len; normal[i * 3 + 1] = gy / len; normal[i * 3 + 2] = gz / len;
    let best = 1e9, onArm = false;
    for (const l of limbs) { const k = limbDistance(p, l); if (k < best) { best = k; info[i * 2] = l.part; onArm = l.arm; } }
    // How far along a raised arm this vertex is; the shader swings it around the shoulder.
    const phone = info[i * 2] === 4, raised = armSide === 2 || (armSide === 1 && p[0] > 0.1);
    info[i * 2 + 1] = phone ? 1 : raised && onArm && Math.abs(p[0]) > 0.02 && p[1] > 1.42 && (Math.abs(p[0]) > 0.17 || p[1] > 1.74) ? Math.min(1, (p[1] - 1.42) / 0.45) : 0;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('aInfo', new THREE.BufferAttribute(info, 2));
  g.setIndex(idx);
  return g;
}
