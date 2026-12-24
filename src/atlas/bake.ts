/**
 * Turns the real stages of the game into small models for the map. Runs once, in tools/bake-map.mjs:
 * it takes every venue exactly as the game builds it, cuts rooms open, drops what nobody can see from
 * above and in front, and packs the rest.
 */
import * as THREE from 'three';
import type { Engine } from '../render/engine';
import { VENUES } from '../stages';
import { hash } from '../core/math';
import type { StageId } from '../core/types';
import { CUTS } from './cuts';

/** What makes a surface shine: nothing, the rig, LED lines, screens, its own lamp, hidden light, a mirror. */
export const KIND = { plain: 0, rig: 1, strip: 2, screen: 3, lamp: 4, glow: 5, mirror: 6, cloth: 7, person: 8 } as const;
type Tri = number[]; // nine numbers
/** The baker is the one place that looks inside the world. */
interface Inside { solids: THREE.Scene; casters: THREE.Group; root: THREE.Group; shell: THREE.Mesh; dj: THREE.Mesh | null; dynamic: THREE.InstancedMesh[]; stripMat: THREE.Material; emissiveOnly: THREE.Material; lit: THREE.Material; matte: THREE.Material; glowing: THREE.Material; mirror: THREE.Material; clay: THREE.Material; water: THREE.Material; glassy: THREE.Material }
interface Out { pos: number[]; look: number[] }

const FACE = new THREE.Vector3(0, 0.62, 0.78);
const box = new THREE.BoxGeometry(1, 1, 1).toNonIndexed().getAttribute('position').array as Float32Array;

/** Cuts a triangle at the walls of a box, so big things end cleanly at the edge of the model. */
function clip(t: Tri, lo: number[], hi: number[]): Tri[] {
  let p: number[][] = [[t[0], t[1], t[2]], [t[3], t[4], t[5]], [t[6], t[7], t[8]]];
  for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
    const lim = s > 0 ? lo[a] : hi[a], q: number[][] = [];
    for (let i = 0; i < p.length; i++) {
      const A = p[i], B = p[(i + 1) % p.length], da = (A[a] - lim) * s, db = (B[a] - lim) * s;
      if (da >= 0) q.push(A);
      if (da >= 0 !== db >= 0) { const k = da / (da - db); q.push([0, 1, 2].map((c) => A[c] + (B[c] - A[c]) * k)); }
    }
    p = q; if (p.length < 3) return [];
  }
  return Array.from({ length: p.length - 2 }, (_, i) => [...p[0], ...p[i + 1], ...p[i + 2]]);
}
const pack = (v: number) => Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, v))));

export function bake(id: StageId, engine: Engine) {
  const w = engine.world as unknown as Inside, cut = CUTS[id], out: Out = { pos: [], look: [] };
  const [x0, y0, z0, x1, y1, z1] = cut.box, lo = [x0, y0, z0], hi = [x1, y1, z1], m = new THREE.Matrix4(), im = new THREE.Matrix4(), v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
  const stats: Record<string, number> = {};
  /** look: colour (3), kind, parameter. */
  const put = (t: Tri, c: readonly number[], kind: number, par = 0, tag = 'x', both = false) => {
    n.crossVectors(a.set(t[3] - t[0], t[4] - t[1], t[5] - t[2]), b.set(t[6] - t[0], t[7] - t[1], t[8] - t[2]));
    const area = n.length() / 2; if (area < 1e-7) return;
    if (!both && n.dot(FACE) / (area * 2) < -0.32) return;
    for (const q of clip(t, lo, hi)) { out.pos.push(...q); for (let i = 0; i < 3; i++) out.look.push(pack(c[0]), pack(c[1]), pack(c[2]), kind, par); stats[tag] = (stats[tag] ?? 0) + 1; }
  };
  const block = (M: THREE.Matrix4, c: readonly number[], kind: number, par: number, tag: string) => { for (let i = 0; i < 108; i += 9) { const t: Tri = []; for (let k = 0; k < 9; k += 3) { v.set(box[i + k], box[i + k + 1], box[i + k + 2]).applyMatrix4(M); t.push(v.x, v.y, v.z); } put(t, c, kind, par, tag); } };

  const mats = w;
  const whole = (mesh: THREE.Mesh, M: THREE.Matrix4, f: (i: number) => [readonly number[], number, number], tag: string, both = false, cell = 0) => {
    const p = mesh.geometry.getAttribute('position'), ix = mesh.geometry.index, count = ix ? ix.count : p.count, at = (i: number) => (ix ? ix.getX(i) : i);
    for (let i = 0; i < count; i += 3) {
      const t: Tri = [], id3 = [at(i), at(i + 1), at(i + 2)];
      for (const k of id3) { v.fromBufferAttribute(p, k).applyMatrix4(M); if (cell) v.set(Math.round(v.x / cell) * cell, Math.round(v.y / cell) * cell, Math.round(v.z / cell) * cell); t.push(v.x, v.y, v.z); }
      put(t, ...f(id3[0]), tag, both);
    }
  };
  w.solids.updateMatrixWorld(true);
  for (const top of [w.root, w.casters]) top.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !o.visible) return;
    const g = o.geometry as THREE.BufferGeometry, alb = g.getAttribute('aAlbedo'), surf = g.getAttribute('aSurface'), mat = o.material as THREE.ShaderMaterial, u = mat.uniforms;
    const col = (i: number): number[] => (alb ? [alb.getX(i), alb.getY(i), alb.getZ(i)] : [0.05, 0.05, 0.05]);
    if (o === w.dj) return block(new THREE.Matrix4().makeScale(0.5, 1.75, 0.35).setPosition(o.position.x, o.position.y + 0.9, o.position.z), [0.04, 0.04, 0.05], KIND.person, 0, 'dj');
    if (mat === mats.mirror || mat === mats.water) return; // The map draws its own ground.
    if (mat === mats.glassy) return whole(o, o.matrixWorld, () => [[0.5, 0.5, 0.55], KIND.mirror, 0], 'mirror');
    if (mat === mats.clay) { const gl = g.getAttribute('aGlow'); return whole(o, o.matrixWorld, (i) => [col(i), KIND.glow, Math.min(255, Math.round(120 * (gl.getX(i) + gl.getY(i))))], 'clay', false, cut.cell ?? 0.55); }
    if (u?.uMeters) { // A screen: its place in the common picture is kept as colour.
      const r = u.uRect.value as THREE.Vector4, uv = g.getAttribute('uv');
      return whole(o, o.matrixWorld, (i) => [[(r.x + (r.z - r.x) * uv.getX(i)) ** 2, (r.y + (r.w - r.y) * uv.getY(i)) ** 2, 0], KIND.screen, 0], 'screen', true);
    }
    if (u?.uC && u.uGain) { const c = u.uC.value as THREE.Vector3; const s = new THREE.Mesh(new THREE.SphereGeometry((g as THREE.SphereGeometry).parameters?.radius ?? 1, 20, 14)); return whole(s, o.matrixWorld, () => [[c.x, c.y, c.z], KIND.lamp, 60], 'ball'); }
    if (u?.uT) return; // Lettering would be unreadable.
    if (o instanceof THREE.InstancedMesh) {
      if (g.getAttribute('aGain')) { const s = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6)); for (let k = 0; k < o.count; k++) { o.getMatrixAt(k, im); whole(s, im, () => [[1, 0.43, 0.1], KIND.lamp, 110], 'lantern'); } return; }
      g.computeBoundingBox();
      const bb = g.boundingBox!, mid = bb.getCenter(new THREE.Vector3()), size = bb.getSize(new THREE.Vector3()), tris = (g.index?.count ?? g.getAttribute('position').count) / 3, inner = new THREE.Matrix4().compose(mid, new THREE.Quaternion(), size), s = new THREE.Vector3(), q = new THREE.Quaternion(), p = new THREE.Vector3(), glow = mat === mats.glowing || mat === mats.emissiveOnly;
      let mean = [0, 0, 0]; const cn = alb?.count ?? 0; for (let i = 0; i < cn; i++) { const c = col(i); mean = mean.map((e, k) => e + c[k] / cn); }
      const emit = glow ? (g.getAttribute('iEmit') as THREE.InstancedBufferAttribute) : null, isStrip = mat === mats.stripMat, along = isStrip ? g.getAttribute('iStrip') : null;
      for (let k = 0; k < o.count; k++) {
        o.getMatrixAt(k, im); m.multiplyMatrices(o.matrixWorld, im); m.decompose(p, q, s);
        if (s.x === 0) continue;
        if (isStrip) { const t = Math.max(cut.line ?? 0.14, 0); s.set(s.x, Math.max(s.y, t), Math.max(s.z, t)); block(new THREE.Matrix4().compose(p, q, s).multiply(inner), [1, 1, 1], KIND.strip, Math.round(along!.getX(k) * 16) & 255, 'strip'); continue; }
        if (glow) {
          const e = [emit!.getX(k), emit!.getY(k), emit!.getZ(k)], top = Math.max(...e), fixture = w.dynamic.includes(o);
          if (!fixture) { s.set(Math.max(s.x, 0.1), Math.max(s.y, 0.1), Math.max(s.z, 0.1)); block(new THREE.Matrix4().compose(p, q, s).multiply(inner), e.map((x) => x / Math.max(top, 1e-3)), KIND.lamp, Math.min(255, Math.round(top * 40)), 'shine'); continue; }
          block(m.clone().multiply(inner), mean, KIND.plain, 0, 'fixture'); continue;
        }
        const big = Math.max(size.x * s.x, size.y * s.y, size.z * s.z);
        if (tris > 12 && (tris > 60 || big < 2)) block(m.clone().multiply(inner), mean.map((x) => x * 1.4), KIND.plain, 0, tris > 60 ? `proxy` : 'cube');
        else { const M = m.clone(); whole(o, M, (i) => [col(i), KIND.plain, 0], 'inst'); }
      }
      return;
    }
    const tall = o.renderOrder === 5 && new THREE.Box3().setFromObject(o).getSize(v).y < 0.01; if (tall) return; // floors
    whole(o, o.matrixWorld, (i) => { const e = surf && surf.getZ(i) > 0; return [col(i), e ? KIND.lamp : KIND.plain, e ? 60 : 0]; }, o === w.shell ? 'shell' : 'mesh', false, o === w.shell ? (cut.shell ?? 0) : 0);
  });

  // Cloth, as it hangs after a few seconds of wind.
  const fabric = (engine as unknown as { fabric: { cloth: { pos: Float32Array; start: number[] }; plan: { drapes: { cols: number; rows: number; dye?: number[]; tint?: number }[] } } | null }).fabric;
  fabric?.plan.drapes.forEach((d, k) => {
    const p = fabric.cloth.pos, s = fabric.cloth.start[k], P = (c: number, r: number) => { const o = (s + r * d.cols + c) * 3; return [p[o], p[o + 1], p[o + 2]]; };
    const c = d.dye ?? [1, 1, 1], par = d.dye ? 0 : 1 + Math.round((d.tint ?? 0) * 200), sc = Math.max(1, Math.floor(d.cols / 14)), sr = Math.max(1, Math.floor(d.rows / 5));
    for (let r = 0; r + sr < d.rows; r += sr) for (let i = 0; i + sc < d.cols; i += sc) { const A = P(i, r), B = P(i + sc, r), C = P(i + sc, r + sr), D = P(i, r + sr); put([...A, ...B, ...C], c, KIND.cloth, par, 'cloth', true); put([...A, ...C, ...D], c, KIND.cloth, par, 'cloth', true); }
  });

  // People, as the crowd zones place them.
  let seat = 0;
  for (const z of VENUES[id].crowd) for (let pz = z.z0; pz < z.z1; pz += z.gap * (cut.sparse ?? 1.5)) for (let px = z.x0; px < z.x1; px += z.gap * (cut.sparse ?? 1.5)) {
    seat++; const x = px + (hash(seat, 2) - 0.5) * z.gap, zz = pz + (hash(seat, 3) - 0.5) * z.gap, y = z.y + (z.rake ? Math.floor(pz - z.z0) * z.rake : 0);
    // Outdoors the crowd thins into a rounded edge instead of ending in a straight cut.
    if (!VENUES[id].room && z.y === 0 && Math.hypot(x / (Math.min(x1, -x0) * 0.97), Math.max(0, zz) / (z1 * 0.97)) > 1 - 0.16 * hash(seat, 8)) continue;
    if (hash(seat, 1) < 0.25 || x < x0 || x > x1 || zz < z0 || zz > z1 || VENUES[id].outside?.(x, zz) || engine.colliders.insideDeck(VENUES[id].build().items, x, zz, 0.75, y)) continue;
    block(new THREE.Matrix4().makeScale(0.46, 1.7, 0.34).setPosition(x, y + 0.85, zz), [0.03 + 0.1 * hash(seat, 5), 0.03 + 0.08 * hash(seat, 6), 0.04 + 0.1 * hash(seat, 7)], KIND.person, 0, 'people');
  }

  // Merge equal corners and squeeze positions into 16 bits.
  const map = new Map<string, number>(), P: number[] = [], L: number[] = [], I: number[] = [], size = Math.max(x1 - x0, y1 - y0, z1 - z0), Q = 65535 / size;
  for (let i = 0; i < out.pos.length / 3; i++) {
    const q = [Math.round((out.pos[i * 3] - x0) * Q), Math.round((out.pos[i * 3 + 1] - y0) * Q), Math.round((out.pos[i * 3 + 2] - z0) * Q)], l = out.look.slice(i * 5, i * 5 + 5), key = q.join() + '|' + l.join();
    let k = map.get(key); if (k === undefined) { map.set(key, (k = P.length / 3)); P.push(...q); L.push(...l); }
    I.push(k);
  }
  const idx: number[] = []; for (let i = 0; i < I.length; i += 3) if (I[i] !== I[i + 1] && I[i + 1] !== I[i + 2] && I[i] !== I[i + 2]) idx.push(I[i], I[i + 1], I[i + 2]);
  // The lamps that play on the map: a spread of the real heads, at their real places.
  const all = VENUES[id].build().items.filter((i) => ['beam', 'spot', 'wash'].includes(i.kind) && i.content !== 'mirror' && i.p[0] >= x0 && i.p[0] <= x1 && i.p[2] >= z0 && i.p[2] <= z1).sort((p, q) => p.p[0] - q.p[0] || p.p[1] - q.p[1]), keep = Math.min(all.length, 16), lamps = Array.from({ length: keep }, (_, i) => all[Math.floor(((i + 0.5) / keep) * all.length)]);
  return { id, min: lo, size, verts: P.length / 3, tris: idx.length / 3, stats, lamps, pos: P, look: L, index: idx };
}
