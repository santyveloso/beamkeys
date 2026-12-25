import * as THREE from 'three';
import { hash } from '../core/math';
import type { RGB } from '../core/types';
import { FINISH, ModelBuilder } from '../render/builder';
import { HEIGHT, RUNGS, at } from '../stages/helix';
import { justPlayed, type Here, type Secret } from './index';
import { Glow, V, clamp, drift, pluck, smoothstep, tones } from './kit';

/** Seconds for the whole length. */
export const LONG = 34;
/** Four colours; the first always faces the second, the third the fourth. */
const KEYS = ['KeyA', 'KeyT', 'KeyC', 'KeyG'], COLORS: RGB[] = [[0.1, 1, 0.22], [1, 0.07, 0.05], [0.07, 0.3, 1], [1, 0.6, 0.05]], NOTES = [220, 261.63, 329.63, 392];
/** What stands at the first end of each rung. */
export const base = (i: number) => Math.floor(hash(i, 77) * 4);
const mate = (b: number) => b ^ 1;
const CAP = 0.2, SEG = 150;

export function make(h: Here): Secret {
  const world = h.show.engine.world, tape = world.tape!, first = tape.count - RUNGS;
  const caps = new Glow(RUNGS * 2); h.root.add(caps.mesh);
  const lit = [0, 0, 0, 0], X = V(1, 0, 0), q = new THREE.Quaternion(), m = new THREE.Matrix4(), mid = V(), dir = V(), s3 = V(), a = V(), b = V(), c = V();
  const rungs = Array.from({ length: RUNGS }, (_, i) => { const s = (i + 0.5) / RUNGS; return { s, a: at(s, -0.86), b: at(s, 0.86) }; });
  const between = (g: Glow, k: number, p: THREE.Vector3, r: THREE.Vector3, wide: number) => { dir.copy(r).sub(p); const len = Math.max(1e-4, dir.length()); q.setFromUnitVectors(X, dir.divideScalar(len)); g.mesh.setMatrixAt(k, m.compose(mid.copy(p).add(r).multiplyScalar(0.5), q, s3.set(len, wide, wide))); };
  rungs.forEach((r, i) => { a.copy(r.a).lerp(r.b, CAP / 2); between(caps, i * 2, r.a, a, 0.105); a.copy(r.b).lerp(r.a, CAP / 2); between(caps, i * 2 + 1, r.b, a, 0.105); });
  caps.commit();

  let go = 0, p = 0, note = 0, twin: { halves: Glow; rails: THREE.InstancedMesh; chains: THREE.Mesh } | null = null;
  const old = (tape.instanceMatrix.array as Float32Array).slice(first * 16);
  const build = () => {
    const halves = new Glow(RUNGS * 4), seg = new ModelBuilder();
    for (const [y, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) seg.box(1.04, 0.035, 0.035, FINISH.darkAlu, [0, y * 0.12, z * 0.12]);
    for (const y of [1, -1]) seg.tube([-0.5, y * 0.12, -0.12], [0.5, y * 0.12, 0.12], 0.014, FINISH.darkAlu, 4); for (const z of [1, -1]) seg.tube([-0.5, -0.12, z * 0.12], [0.5, 0.12, z * 0.12], 0.014, FINISH.darkAlu, 4);
    const rails = new THREE.InstancedMesh(seg.build(), world.material, SEG * 2); rails.frustumCulled = false;
    // What it will hang from is lowered as it opens.
    const chain = new ModelBuilder();
    for (let i = 1; i < 130; i++) for (const e of [-1, 1]) { const s = i / 130, y = at(s, e, 0, Math.PI / 2).y; if (y < at(s - 1 / 130, e, 0, Math.PI / 2).y || y <= at(s + 1 / 130, e, 0, Math.PI / 2).y || y < 14) continue; const t = at(s, e, 0.15, Math.PI / 2); chain.tube([t.x, t.y, t.z], [t.x, HEIGHT - 0.4, t.z], 0.022, FINISH.steel, 5).box(0.26, 0.4, 0.26, FINISH.black, [t.x, t.y + 0.6, t.z]); }
    const chains = new THREE.Mesh(chain.build(), world.material);
    h.root.add(halves.mesh, rails, chains);
    return (twin = { halves, rails, chains });
  };
  /** How far apart the two are at `s`, 0..1, when the fork has reached `f`. */
  const open = (s: number, f: number) => smoothstep(0, 0.2, f - s);
  const place = () => {
    const w = twin ?? build(), f = p * 1.42 - 0.1, arr = tape.instanceMatrix.array as Float32Array, beat = h.show.clock.beat, cols = tones(h.show.ambience), glow = 1.6 + 3.2 * h.show.mixer.energy * h.show.mixer.gate;
    rungs.forEach((r, i) => {
      const o = open(r.s, f), cut = smoothstep(-0.05, 0.01, f - r.s), join = smoothstep(0.16, 0.3, f - r.s), B = base(i), hot = 1 + 5 * Math.exp(-(((f - r.s) / 0.02) ** 2)), run = 0.55 + 0.45 * Math.sin(beat * Math.PI * 0.5 - i * 0.19);
      arr.set(cut > 0.001 ? [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, r.a.x, r.a.y, r.a.z, 1] : old.subarray(i * 16, i * 16 + 16), (first + i) * 16);
      for (let copy = 0; copy < 2; copy++) for (let side = 0; side < 2; side++) {
        const k = i * 4 + copy * 2 + side, e = side ? 0.86 : -0.86, turn = copy * o * Math.PI / 2, own = side === copy, gain = glow * run * hot * (cut > 0.001 ? 1 : 0);
        at(r.s, e, 0, turn).clone().toArray(tmp); a.fromArray(tmp); b.copy(at(r.s, 0, 0, turn));
        // The half that stays opens like a tooth of a zip and shuts again; the new half comes out along the axis.
        const gape = Math.sin(Math.PI * clamp((f - r.s + 0.04) / 0.32, 0, 1));
        if (own) { b.lerp(a, 0.3 * gape); b.addScaledVector(c.set(0, b.y - 11.9, b.z).normalize(), 0.75 * gape); }
        else { const far = 1 - join; c.set(a.x + (hash(i, 5) - 0.5) * 3, 11.9, 0); a.lerp(c, far * 0.94); b.lerp(c, far * 0.94); a.y += Math.sin(i * 1.7 + h.time * 0.6) * 0.5 * far; b.y += Math.sin(i * 1.7 + h.time * 0.6 + far * 2) * 0.5 * far; }
        const shown = own ? 1 : smoothstep(0.02, 0.12, f - r.s); if (gain * shown < 1e-4) b.copy(a);
        between(w.halves, k, a, b, 0.075); const col = COLORS[side ? mate(B) : B], own2 = cols[(copy + (i >> 4)) % cols.length], z = 0.82 * smoothstep(0.3, 0.62, f - r.s), g = gain * shown; w.halves.color(k, (col[0] * (1 - z) + (own2[0] + 0.12) * z) * g, (col[1] * (1 - z) + (own2[1] + 0.12) * z) * g, (col[2] * (1 - z) + (own2[2] + 0.12) * z) * g);
      }
    });
    tape.instanceMatrix.needsUpdate = true; w.halves.commit();
    for (let e = 0; e < 2; e++) for (let i = 0; i < SEG; i++) {
      const s0 = i / SEG, s1 = (i + 1) / SEG, o = open((s0 + s1) / 2, f), z = e ? 1 : -1; a.copy(at(s0, z, 0.02, open(s0, f) * Math.PI / 2)); b.copy(at(s1, z, 0.02, open(s1, f) * Math.PI / 2)); dir.copy(b).sub(a); const len = Math.max(1e-4, dir.length());
      w.rails.setMatrixAt(e * SEG + i, m.compose(mid.copy(a).add(b).multiplyScalar(0.5), q.setFromUnitVectors(X, dir.divideScalar(len)), o > 0.001 ? s3.set(len, 1, 1) : s3.setScalar(1e-4)));
    }
    w.rails.instanceMatrix.needsUpdate = true;
    const down = smoothstep(0.35, 0.95, p); w.chains.visible = down > 0; w.chains.position.y = (1 - down) * 19;
  };
  const tmp = [0, 0, 0];
  return {
    key(code, down, here) {
      if (down && KEYS.includes(code)) lit[KEYS.indexOf(code)] = 1;
      if (down && code === 'KeyG' && justPlayed(here, KEYS)) go = go > 0 ? -1 : 1;
    },
    play() {
      const was = p;
      for (let i = 0; i < 4; i++) lit[i] = h.show.voices.voices.some((v) => v.code === KEYS[i] && !v.releasing) ? 1 : drift(lit[i], 0, h.dt, 1.4);
      const calm = 1 - smoothstep(0, 0.1, p);
      for (let i = 0; i < RUNGS; i++) for (let e = 0; e < 2; e++) { const n = e ? mate(base(i)) : base(i), g = calm * (0.42 + 7 * lit[n]), col = COLORS[n]; caps.color(i * 2 + e, col[0] * g, col[1] * g, col[2] * g); }
      caps.mesh.visible = calm > 0; if (calm > 0) caps.mesh.geometry.getAttribute('iC').needsUpdate = true;
      if (go) p = clamp(p + (go * h.dt) / LONG, 0, 1);
      if (p === 1 && was < 1) h.memory.find('helix');
      if (p > 0) { if (!was && twin) twin.halves.mesh.visible = twin.rails.visible = true; place(); }
      else if (was > 0) { place(); if (twin) twin.halves.mesh.visible = twin.rails.visible = twin.chains.visible = false; }
      const n = Math.floor((p * 1.42 - 0.1) * RUNGS / 5); if (n !== note && p > 0 && p < 1 && n >= 0 && n * 5 < RUNGS) pluck(h.sound, NOTES[base(n * 5)] * (1 + (n % 3 === 0 ? 1 : 0)), 0.09, 2.2, 'triangle', at(n * 5 / RUNGS, 0).x / 20); note = n;
    },
    pose() {
      if (p <= 0) return;
      const e = h.show.engine, f = p * 1.42 - 0.1, mix = h.show.mixer;
      if (f > 0 && f < 1.05) { a.copy(at(f, 0)); const g = 60 * smoothstep(0, 0.03, f) * smoothstep(1.05, 1, f); e.extra.lamps.push({ x: a.x, y: a.y, z: a.z, radius: 1.2, r: g, g, b: g * 1.1 }); e.extra.flares.push([a.x, a.y, a.z, g * 0.05, g * 0.05, g * 0.06, 1.1]); }
      // The copy carries the light of the strand it came from.
      mix.items.forEach((it, i) => {
        if (!it.group.startsWith('strand') || i % 2) return;
        const l = mix.level[i] * mix.gate; if (l < 0.02) return;
        const o = i * 3; a.fromArray(world.lensPos, o); b.fromArray(world.lensDir, o); const s = (a.x + 22) / 44, k = open(it.group === 'strand-b' ? 0.5 + s / 2 : 0.5 - s / 2, f); if (k < 0.02) return;
        const t = k * Math.PI / 2; a.y -= 11.9; a.applyAxisAngle(X, -t).setY(a.y + 11.9); b.applyAxisAngle(V(0, 1, 0), t); b.set(b.x * 0.5, -1, b.z * 0.5).normalize(); const g = l * l * 2600 * k;
        e.extra.beams.push([a.x, a.y, a.z, b.x, b.y, b.z, mix.color[o] * g, mix.color[o + 1] * g, mix.color[o + 2] * g, 0.0115, 0, 0.1]);
      });
    },
  };
}
