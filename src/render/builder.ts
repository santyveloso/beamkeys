import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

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

/** Assembles a model from primitives and bakes the finish into vertex attributes: one draw call per model. */
export class ModelBuilder {
  private parts: THREE.BufferGeometry[] = [];
  get empty() { return !this.parts.length; }

  add(g: THREE.BufferGeometry, f: Finish, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]): this {
    const geo = g.index ? g.toNonIndexed() : g;
    geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale)));
    const p = geo.getAttribute('position'), n = p.count, albedo = new Float32Array(n * 3), surface = new Float32Array(n * 3);
    const c = typeof f.c === 'number' ? [f.c, f.c, f.c] : f.c;
    for (let i = 0; i < n; i++) {
      albedo.set(c, i * 3);
      surface[i * 3] = f.rough;
      surface[i * 3 + 1] = f.metal;
      surface[i * 3 + 2] = f.course ? f.course(p.getX(i), p.getY(i), p.getZ(i)) : f.emit ?? 0;
    }
    geo.deleteAttribute('uv');
    geo.setAttribute('aAlbedo', new THREE.BufferAttribute(albedo, 3));
    geo.setAttribute('aSurface', new THREE.BufferAttribute(surface, 3));
    this.parts.push(geo);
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
  build(): THREE.BufferGeometry {
    // Corners shared by several triangles are processed once instead of once per triangle.
    const all = mergeGeometries(this.parts), g = mergeVertices(all, 1e-5);
    all.dispose();
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    return g;
  }
}
