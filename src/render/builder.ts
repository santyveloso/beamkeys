import * as THREE from 'three';

export interface Finish {
  /** Linear albedo: one number for grey, or RGB. */
  c: number | [number, number, number];
  rough: number;
  metal: number;
  emit?: number;
  /** Aged brick on a curved wall: distance along the curve, in metres, so the courses follow it. */
  course?: (x: number, y: number, z: number) => number;
}
export const FINISH = {
  black: { c: 0.03, rough: 0.5, metal: 0.25 },
  plastic: { c: 0.022, rough: 0.36, metal: 0 },
  steel: { c: 0.42, rough: 0.34, metal: 1 },
  alu: { c: 0.52, rough: 0.42, metal: 1 },
  darkAlu: { c: 0.17, rough: 0.42, metal: 1 },
  rubber: { c: 0.012, rough: 0.85, metal: 0 },
  cloth: { c: 0.014, rough: 0.95, metal: 0 },
  wood: { c: 0.035, rough: 0.55, metal: 0 },
  glass: { c: 0.02, rough: 0.12, metal: 0, emit: 1 },
  grille: { c: 0.055, rough: 10.52, metal: 0.58 },
} satisfies Record<string, Finish>;

type V3 = [number, number, number];
/** One primitive in its final place. Its triangles share corners through `index`, or list them one by one. */
interface Part { pos: Float32Array; nor: Float32Array; index: ArrayLike<number> | null; f: Finish }
const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _at = new THREE.Vector3(), _scale = new THREE.Vector3();
/** Corners closer than a hundredth of a millimetre are the same corner. The same sum as three's mergeVertices, to the last bit. */
const STEP = 10 ** Math.log10(1 / 1e-5), HALF = 1e-5 * 0.5 * STEP, snap = (v: number) => Math.trunc(v * STEP + HALF);
/** Equal, also when both are "not a number". */
const same = (a: number, b: number) => a === b || (a !== a && b !== b);

/** Assembles a model from primitives and bakes the finish into vertex attributes: one draw call per model. */
export class ModelBuilder {
  private parts: Part[] = [];
  get empty() { return !this.parts.length; }

  add(g: THREE.BufferGeometry, f: Finish, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]): this {
    // Each corner is moved once, even when several triangles share it.
    const e = _m.compose(_at.set(...at), _q.setFromEuler(_e.set(...rot)), _scale.set(...scale)).elements, k = _n.getNormalMatrix(_m).elements;
    const p = g.getAttribute('position').array, q = g.getAttribute('normal').array, pos = new Float32Array(p.length), nor = new Float32Array(p.length);
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2], w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]), nx = q[i], ny = q[i + 1], nz = q[i + 2];
      pos[i] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w; pos[i + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w; pos[i + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
      const u = k[0] * nx + k[3] * ny + k[6] * nz, v = k[1] * nx + k[4] * ny + k[7] * nz, t = k[2] * nx + k[5] * ny + k[8] * nz, l = 1 / (Math.sqrt(u * u + v * v + t * t) || 1);
      nor[i] = u * l; nor[i + 1] = v * l; nor[i + 2] = t * l;
    }
    this.parts.push({ pos, nor, index: g.index?.array ?? null, f });
    return this;
  }
  /** Box with chamfered edges, so it catches a highlight. */
  box(w: number, h: number, d: number, f: Finish, at?: V3, rot?: V3, bevel = 0.012): this {
    const b = Math.min(bevel, w / 3, h / 3, d / 3);
    if (b < 0.004) return this.add(new THREE.BoxGeometry(w, h, d), f, at, rot);
    const s = new THREE.Shape(), x = w / 2 - b, y = h / 2 - b;
    s.moveTo(-x, -y).lineTo(x, -y).lineTo(x, y).lineTo(-x, y).closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 1 });
    return this.add(g.translate(0, 0, -(d - 2 * b) / 2), f, at, rot);
  }
  tube(a: V3, b: V3, r: number, f: Finish, sides = 6): this {
    const from = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(from), len = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(len));
    const g = new THREE.CylinderGeometry(r, r, len, sides, 1, true).translate(0, len / 2, 0).applyQuaternion(q).translate(...a);
    return this.add(g, f);
  }
  /** Surface of revolution around Z from (radius, z) pairs. */
  lathe(profile: [number, number][], f: Finish, sides = 24, at?: V3): this {
    return this.add(new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), sides).rotateX(Math.PI / 2), f, at);
  }
  /** Joins the parts. Corners that look the same are stored and processed once instead of once per triangle: the same result as three's mergeGeometries and mergeVertices. */
  build(): THREE.BufferGeometry {
    let corners = 0, most = 0, room = 0;
    for (const { pos, index } of this.parts) { const n = pos.length / 3; corners += index ? index.length : n; most += n; if (index) room = Math.max(room, n); }
    let size = 1024; while (size < most * 2) size *= 2;
    // `table` finds a stored corner by its rounded numbers; `placed` remembers where the corners of the part in hand went. Zero is empty in both.
    const table = new Uint32Array(size), marks = new Int32Array(most), paint = new Uint32Array(most), placed = new Uint32Array(room), index = new Uint32Array(corners), paints = new Map<string, number>();
    const P = new Float32Array(most * 3), N = new Float32Array(most * 3), A = new Float32Array(most * 3), S = new Float32Array(most * 3);
    let next = 0, o = 0;
    for (const { pos, nor, index: of, f } of this.parts) {
      const [r, g, b] = (typeof f.c === 'number' ? [f.c, f.c, f.c] : f.c).map(Math.fround), rough = Math.fround(f.rough), metal = Math.fround(f.metal), name = [r, g, b, rough, metal].map(snap).join();
      let coat = paints.get(name); if (coat === undefined) paints.set(name, coat = paints.size);
      const n = of ? of.length : pos.length / 3; if (of) placed.fill(0, 0, pos.length / 3);
      for (let i = 0; i < n; i++) {
        const c = of ? of[i] : i; if (of && placed[c]) { index[o++] = placed[c] - 1; continue; }
        const j = c * 3, x = pos[j], y = pos[j + 1], z = pos[j + 2], u = nor[j], v = nor[j + 1], w = nor[j + 2], last = Math.fround(f.course ? f.course(x, y, z) : f.emit ?? 0);
        const X = snap(x), Y = snap(y), Z = snap(z), U = snap(u), V = snap(v), W = snap(w), L = snap(last);
        let h = Math.imul(X | 0, 0x9e3779b1); h = Math.imul(h ^ h >>> 15 ^ Y, 0x85ebca6b); h = Math.imul(h ^ h >>> 13 ^ Z, 0xc2b2ae35); h = Math.imul(h ^ h >>> 16 ^ U, 0x9e3779b1); h = Math.imul(h ^ h >>> 15 ^ V, 0x85ebca6b); h = Math.imul(h ^ h >>> 13 ^ W, 0xc2b2ae35); h = Math.imul(h ^ h >>> 16 ^ L ^ coat << 8, 0x9e3779b1); h ^= h >>> 15;
        for (let s = h & size - 1; ; s = s + 1 & size - 1) {
          const e = table[s] - 1, t = e * 3;
          if (e < 0) {
            table[s] = next + 1; marks[next] = h; paint[next] = coat; const d = next * 3;
            P[d] = x; P[d + 1] = y; P[d + 2] = z; N[d] = u; N[d + 1] = v; N[d + 2] = w; A[d] = r; A[d + 1] = g; A[d + 2] = b; S[d] = rough; S[d + 1] = metal; S[d + 2] = last;
            index[o] = next++; break;
          }
          if (marks[e] === h && paint[e] === coat && same(snap(P[t]), X) && same(snap(P[t + 1]), Y) && same(snap(P[t + 2]), Z) && same(snap(N[t]), U) && same(snap(N[t + 1]), V) && same(snap(N[t + 2]), W) && same(snap(S[t + 2]), L)) { index[o] = e; break; }
        }
        if (of) placed[c] = index[o] + 1;
        o++;
      }
    }
    this.parts = [];
    const out = new THREE.BufferGeometry();
    for (const [name, a] of [['position', P], ['normal', N], ['aAlbedo', A], ['aSurface', S]] as const) out.setAttribute(name, new THREE.BufferAttribute(a.slice(0, next * 3), 3));
    // Same limit as three: 65535 itself is a reserved number in a short index.
    return out.setIndex(new THREE.BufferAttribute(next > 65535 ? index : new Uint16Array(index), 1));
  }
}
