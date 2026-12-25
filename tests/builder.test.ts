import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { expect, it } from 'vitest';
import { type Finish, ModelBuilder } from '../src/render/builder';
import { VENUES } from '../src/stages';
import type { Decor } from '../src/stages';

type Add = Parameters<ModelBuilder['add']>;
/** The plain way, with three's own functions: what the builder must match byte for byte. */
class Plain extends ModelBuilder {
  list: THREE.BufferGeometry[] = [];
  override add(...[g, f, at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]]: Add) {
    const geo = g.index ? g.toNonIndexed() : g.clone();
    geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale)));
    const p = geo.getAttribute('position'), c = typeof f.c === 'number' ? [f.c, f.c, f.c] : f.c, albedo: number[] = [], surface: number[] = [];
    for (let i = 0; i < p.count; i++) { albedo.push(...c); surface.push(f.rough, f.metal, f.course ? f.course(p.getX(i), p.getY(i), p.getZ(i)) : f.emit ?? 0); }
    geo.deleteAttribute('uv');
    geo.setAttribute('aAlbedo', new THREE.Float32BufferAttribute(albedo, 3)); geo.setAttribute('aSurface', new THREE.Float32BufferAttribute(surface, 3));
    this.list.push(geo); return this;
  }
  override build() { return mergeVertices(mergeGeometries(this.list), 1e-5); }
}
const bytes = (a: ArrayBufferView) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength), equal = (a: ArrayBufferView, b: ArrayBufferView) => { const x = bytes(a), y = bytes(b); return x.length === y.length && x.every((v, i) => v === y[i]); };
function match(make: (b: ModelBuilder) => void) {
  const a = new ModelBuilder(), b = new Plain(); make(a); make(b);
  const x = a.build(), y = b.build();
  expect(Object.keys(x.attributes)).toEqual(Object.keys(y.attributes));
  expect(x.index!.array.constructor).toBe(y.index!.array.constructor);
  expect(equal(x.index!.array, y.index!.array)).toBe(true);
  for (const k in y.attributes) expect(equal(x.getAttribute(k).array, y.getAttribute(k).array), k).toBe(true);
  return x;
}
const GREY: Finish = { c: 0.4, rough: 0.5, metal: 0 };
/** Loose corners, exactly as given. */
const soup = (pos: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => +(i % 3 === 1)), 3)); return g; };

it('a model comes out byte for byte as three would join it', () => {
  match((b) => b.box(1, 2, 3, GREY, [1, 0, 2], [0.3, 1, 0]).box(1, 2, 3, GREY, [1, 0, 2], [0.3, 1, 0], 0).tube([0, 0, 0], [1, 2, 3], 0.1, { ...GREY, emit: 1 })
    .lathe([[1, 0], [0.5, 1], [0, 1]], { ...GREY, c: [0.1, 0.2, 0.3] }).add(new THREE.SphereGeometry(1, 9, 7), GREY, [0, 0, 0], [0, 0, 0], [-1, 2, 0.5])
    .add(new THREE.PlaneGeometry(2, 2), { ...GREY, course: (x, y) => x + y }).add(new THREE.PlaneGeometry(2, 2), { ...GREY, course: () => 0 }).add(new THREE.PlaneGeometry(2, 2), GREY));
});
it('strange numbers are joined as three joins them: minus zero, no number, endless, and too large for 32 bits', () => {
  const far = 2 ** 32 / 1e5; // One turn of a 32-bit number: only the whole value tells these corners from zero.
  const g = match((b) => b.add(soup([0, 0, 0, -0, 0, -0, 1e-7, 0, 0, NaN, 0, 0, NaN, 0, 0, Infinity, 0, 0, -Infinity, 0, 0, far, 0, 0, 2 * far, 0, 0, 1e30, 0, 0, -1e30, 0, 0, 1e30, 0, 0]), GREY)
    .add(soup([0, 0, 0, 1, 0, 0, 0, 1, 0]), { c: [NaN, 0.1, -0], rough: 0.5, metal: 0, course: (x) => x ? NaN : -0 }).add(soup([1, 0, 0, 0, 0, 0, 0, 1, 0]), { c: [NaN, 0.1, 0], rough: 0.5, metal: 0, course: (x) => x ? NaN : 0 }));
  expect(g.getAttribute('position').count).toBeLessThan(18);
});
it.each([65535, 65536])('%i corners take the same kind of index as three gives', (n) => {
  const g = match((b) => b.add(soup(Array.from({ length: (n + 2) * 3 }, (_, i) => i % 3 ? 0 : (i / 3) % n)), GREY));
  expect(g.index!.array.BYTES_PER_ELEMENT).toBe(n > 65535 ? 4 : 2);
});
it.each(['cellar', 'warehouse', 'wicker'] as const)('the scenery of %s is the same to the last byte', (id) => {
  const no = () => {};
  match((b) => { const t = { b, glow: no, line: no, sign: no, ball: no, lantern: no, lamp: no, part: () => t } as Decor; VENUES[id].decor!(t); });
});
