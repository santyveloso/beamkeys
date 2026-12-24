import * as THREE from 'three';
import { clamp, hash } from '../core/math';
import { FINISH, ModelBuilder } from '../render/builder';
import { CORE, GLASS, SHARDS, blade } from '../stages/shards';
import type { Here, Secret } from './index';
import { Drone, Mirrors, V, smoothstep, tones } from './kit';

/** Seconds at the lowest speed before anything gives way, seconds back to the middle, and seconds out again. */
export const HOLD = 9, BACK = 24, OUT = 6.5;
const EACH = 22, R = 1.5, SLOW = 0.26;
/** How far along its way back one blade is. They all start together, slowly; the near ones arrive first. */
export const along = (p: number, late: number) => clamp(p / (0.72 + 0.26 * late), 0, 1) ** 2.7;

export function make(h: Here): Secret {
  const world = h.show.engine.world, part = world.parts.get('shards'), heart = world.parts.get('heart')?.lines, dust = world.parts.get('dust')?.lines;
  const n = SHARDS.length, far = Math.max(...SHARDS.map((s) => s.tip.distanceTo(CORE)));
  const lamps = h.show.mixer.items.map((it, i) => ({ it, i })).filter((q) => q.it.group === 'tips').map(({ it, i }) => { const p = V(...it.p); let k = 0; SHARDS.forEach((s, j) => { if (s.tip.distanceTo(p) < SHARDS[k].tip.distanceTo(p)) k = j; }); return { i, p, k }; });
  let held = 0, p = 0, spin = 0, built: { blades: THREE.Mesh[]; edges: number[]; was: Float32Array; ball: Mirrors; core: THREE.Mesh } | null = null;
  const drone = new Drone(h.sound), T: THREE.Matrix4[] = SHARDS.map(() => new THREE.Matrix4()), A = SHARDS.map(() => 0);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = V(), v = V(), w = V(), s = V(), face = V(), up = V(0, 1, 0);

  const build = () => {
    const blades: THREE.Mesh[] = [], edges: number[] = [];
    SHARDS.forEach((sh, i) => {
      const d = blade(i), g = new THREE.BufferGeometry(); for (let k = 0; k < d.solid.length; k += 3) { d.solid[k] -= sh.tip.x; d.solid[k + 1] -= sh.tip.y; d.solid[k + 2] -= sh.tip.z; }
      g.setAttribute('position', new THREE.Float32BufferAttribute(d.solid, 3)); g.computeVertexNormals();
      const mesh = new THREE.Mesh(new ModelBuilder().add(g, GLASS).build(), world.material); mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; h.root.add(mesh); blades.push(mesh);
      for (let k = 0; k < d.edges.length; k++) edges.push(i);
    });
    const ball = new Mirrors(n * EACH, R, h.show.engine.shared); h.root.add(ball.mesh);
    const core = new THREE.Mesh(new ModelBuilder().add(new THREE.SphereGeometry(R * 0.965, 40, 26), FINISH.black).build(), world.material); core.matrixAutoUpdate = false; h.root.add(core);
    built = { blades, edges, was: (part!.lines!.instanceMatrix.array as Float32Array).slice(), ball, core };
    return built;
  };
  const show = (on: boolean) => { if (part?.solid) part.solid.visible = !on; if (built) { built.blades.forEach((b) => (b.visible = on)); built.ball.mesh.visible = built.core.visible = on; } };
  /** Everything where `p` says it is. */
  const place = () => {
    const b = built ?? build(), lines = part!.lines!, arr = lines.instanceMatrix.array as Float32Array;
    SHARDS.forEach((sh, i) => {
      const dist = sh.tip.distanceTo(CORE), a = (A[i] = along(p, dist / far)), small = Math.max(1e-4, (1 - smoothstep(0.42, 0.97, a)) ** 1.25), turn = a * (1.1 + 1.6 * hash(i, 61)) * (hash(i, 62) < 0.5 ? -1 : 1);
      // Back along the way it came, turning about its own axis and leaning a little around the middle.
      q.setFromAxisAngle(sh.dir, turn); pos.copy(sh.tip).sub(CORE).multiplyScalar(1 - a * (1 - (R * 0.96) / dist)).applyAxisAngle(up, a * a * 0.5).add(CORE);
      q.premultiply(new THREE.Quaternion().setFromAxisAngle(up, a * a * 0.5));
      T[i].compose(pos, q, s.setScalar(small)); b.blades[i].matrix.copy(T[i]); b.blades[i].matrixWorldNeedsUpdate = true; b.blades[i].visible = small > 0.004;
      m.makeTranslation(-sh.tip.x, -sh.tip.y, -sh.tip.z); T[i].multiply(m);
    });
    b.edges.forEach((i, k) => { m.fromArray(b.was, k * 16).premultiply(T[i]); m.toArray(arr, k * 16); });
    lines.instanceMatrix.needsUpdate = true;
    // Each blade comes apart into its share of the mirrors, from the point outwards.
    let full = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < EACH; j++) {
      const k = (i + j * n) % b.ball.n, slot = b.ball.dirs[k], sh = SHARDS[i], u = (j + 0.5) / EACH, e = smoothstep(0.5 + 0.22 * u, 0.86 + 0.14 * u, A[i]), out = smoothstep(0.4 + 0.24 * u, 0.56 + 0.24 * u, A[i]);
      full += e / b.ball.n;
      v.copy(sh.tip).addScaledVector(sh.dir, u * sh.long * 0.8).applyMatrix4(T[i]);
      const c = Math.cos(spin), z = Math.sin(spin); face.set(slot.x * c + slot.z * z, slot.y, slot.z * c - slot.x * z); w.copy(face).multiplyScalar(R).add(CORE);
      const loose = (1 - e) * out; v.x += Math.sin(k * 7.1 + p * 9) * loose * 1.5; v.y += Math.cos(k * 3.7 + p * 7) * loose * 1.5; v.z += Math.sin(k * 5.3 + p * 8) * loose * 1.5;
      v.lerp(w, e); if (loose > 0.001) face.lerp(w.set(Math.sin(k + p * 26), Math.sin(k * 2.3 + p * 31), Math.cos(k * 1.7 + p * 23)), loose).normalize();
      b.ball.set(k, v, face, Math.max(1e-4, out * (1 + loose * 0.9)));
    }
    b.ball.commit(); b.ball.light(h.show.ambience, 0.45 + 0.8 * h.show.mixer.energy);
    m.makeTranslation(CORE.x, CORE.y, CORE.z).scale(s.setScalar(Math.max(1e-4, full))); b.core.matrix.copy(m); b.core.matrixWorldNeedsUpdate = true;
    // The light in the middle and the dust around are pulled in as well.
    const pull = p ** 2.4;
    for (const [mesh, k] of [[heart, 1 - 0.9 * smoothstep(0.3, 0.9, p)], [dust, 1 - 0.42 * pull]] as const) if (mesh) { mesh.matrix.makeTranslation(CORE.x, CORE.y, CORE.z).scale(s.setScalar(k)).multiply(m.makeRotationY(pull * 0.7)).multiply(new THREE.Matrix4().makeTranslation(-CORE.x, -CORE.y, -CORE.z)); mesh.matrixWorldNeedsUpdate = true; mesh.visible = !(mesh === heart && p > 0.97); }
  };
  const lampsOut = (full: number) => {
    const e = h.show.engine, cols = tones(h.show.ambience);
    for (const { i, p: at, k } of lamps) {
      const a = A[k], sh = SHARDS[k], o = i * 3; v.copy(at).sub(sh.tip).multiplyScalar(1 - a); w.copy(sh.tip).applyMatrix4(T[k]).add(v);
      const turn = smoothstep(0.86, 1, a) * Math.PI; if (a > 0.86) { w.sub(CORE); face.copy(w).normalize(); w.setLength(Math.max(R + 0.1, w.length())).add(CORE); }
      v.set(world.lensDir[o], world.lensDir[o + 1], world.lensDir[o + 2]); if (turn > 0) { s.crossVectors(v, up).normalize(); v.applyAxisAngle(s, turn).normalize(); if (turn > 3) v.copy(face); }
      world.lensPos.set([w.x, w.y, w.z], o); world.lensDir.set([v.x, v.y, v.z], o);
    }
    // Once whole it throws what light there is back out, all around, turning with it.
    if (full > 0) for (let i = 0; i < 26; i++) {
      const y = 0.75 - (1.75 * (i + 0.5)) / 26, a = i * 2.39996 + spin, r = Math.sqrt(1 - y * y), c = cols[i % cols.length], g = full * (150 + 330 * h.show.mixer.level.reduce((x, l) => Math.max(x, l), 0));
      face.set(Math.sin(a) * r, y, Math.cos(a) * r); e.extra.beams.push([CORE.x + face.x * R, CORE.y + face.y * R, CORE.z + face.z * R, face.x, face.y, face.z, c[0] * g, c[1] * g, c[2] * g, 0.013, 0, 0.2]);
    }
    e.moved();
  };
  return {
    play() {
      if (!part?.lines) return;
      const slow = h.show.speed <= SLOW && !h.show.atlas;
      held = slow ? held + h.dt : 0;
      const was = p;
      if (slow && (held > HOLD || p > 0)) p = Math.min(1, p + h.dt / BACK); else if (!slow && p > 0) p = Math.max(0, p - h.dt / OUT);
      spin += h.dt * 0.16 * smoothstep(0.7, 1, p);
      if (p === 1 && was < 1) h.memory.find('shards');
      if (p > 0) { if (was === 0) { if (!built) build(); show(true); } place(); } else if (was > 0) { place(); show(false); (part.lines.instanceMatrix.array as Float32Array).set(built!.was); part.lines.instanceMatrix.needsUpdate = true; h.show.engine.moved(); }
      drone.set(p > 0 && p < 1 ? 0.05 + 0.2 * p : 0, 36 + 60 * p * p, 90 + 900 * p * p);
    },
    pose() { if (p > 0) lampsOut(smoothstep(0.93, 1, p)); },
    dispose() { drone.stop(); },
  };
}
