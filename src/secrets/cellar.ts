import * as THREE from 'three';
import { FINISH, ModelBuilder } from '../render/builder';
import { BACK, HALF, RISE, SPRING, vaulted } from '../stages/cellar';
import type { Here, Secret } from './index';
import { Drone, Glow, V, clamp, smoothstep, tones } from './kit';

/** Seconds of chase before the wall gives, and seconds for each arch after that. */
export const HOLD = 7, EACH = 2.4;
const STEP = 2.5, MANY = 14, SEG = 22, DEEP = 46, OUT = -28.5, TURN = 47.5;

export function make(h: Here): Secret {
  const w = h.walker, { engine } = h.show, end = engine.world.parts.get('end')?.solid; if (!end) return {};
  let held = 0, back = 0, want = 0, built: { tunnel: THREE.Mesh; arches: Glow; frame: THREE.Mesh } | null = null, walls: typeof engine.venue.walk | null = null;
  const drone = new Drone(h.sound, [1, 1.006, 1.5], 'sawtooth'), q = new THREE.Quaternion(), m = new THREE.Matrix4(), a = V(), b = V(), d = V(), X = V(1, 0, 0), s = V();
  /** The arch line at t, 0..1 from floor to floor. */
  const line = (t: number, z: number, o: THREE.Vector3) => { const long = SPRING * 2 + Math.PI * 5, u = t * long; if (u < SPRING) return o.set(-HALF + 0.12, u, z); if (u > long - SPRING) return o.set(HALF - 0.12, long - u, z); const c = ((u - SPRING) / (Math.PI * 5)) * Math.PI; return o.set(-Math.cos(c) * (HALF - 0.12), SPRING + Math.sin(c) * (RISE - 0.16), z); };
  const build = () => {
    const g = new ModelBuilder(); vaulted(g, BACK - DEEP, BACK); g.box(HALF * 2, 0.02, DEEP, { c: [0.035, 0.032, 0.03], rough: 0.24, metal: 0 }, [0, -0.008, BACK - DEEP / 2]);
    const tunnel = new THREE.Mesh(g.build(), engine.world.material), f = new ModelBuilder(), arches = new Glow(MANY * SEG * 2); tunnel.frustumCulled = false;
    for (let n = 0; n < MANY; n++) for (let i = 0; i < SEG; i++) { line(i / SEG, BACK - 1.5 - n * STEP, a); line((i + 1) / SEG, BACK - 1.5 - n * STEP, b); d.copy(b).sub(a); const len = d.length(); q.setFromUnitVectors(X, d.divideScalar(len)); const e = new THREE.Euler().setFromQuaternion(q); f.add(new THREE.BoxGeometry(len * 1.06, 0.12, 0.1), FINISH.black, [(a.x + b.x) / 2, (a.y + b.y) / 2, a.z], [e.x, e.y, e.z]); for (const k of [0, 1]) arches.mesh.setMatrixAt((n * SEG + i) * 2 + k, m.compose(s.copy(a).add(b).multiplyScalar(0.5).setZ(a.z + (k ? 0.045 : -0.045)), q, new THREE.Vector3(len, 0.15, 0.03))); }
    const frame = new THREE.Mesh(f.build(), engine.world.material); arches.commit(); h.root.add(tunnel, arches.mesh, frame);
    return (built = { tunnel, arches, frame });
  };
  const open = (on: boolean) => { if (!w) return; if (on && !walls) { walls = [...w.bounds]; } if (walls) w.bounds = on ? [walls[0], Math.min(walls[1], BACK - back + 0.5), walls[2], walls[3]] : walls; if (!on) walls = null; };
  return {
    play() {
      const chase = h.show.voices.voices.some((v) => v.anim.id === 'chase' && v.source === 'live' && !v.releasing), inside = !!w && h.walking && w.z < BACK - 0.2, deep = inside ? Math.ceil((BACK - w!.z) / STEP) : 0;
      held = chase ? held + h.dt : inside ? Math.max(held, HOLD + 0.1) : 0;
      // The light runs into the end wall until it gives, one arch at a time; in there it always keeps ahead of you.
      const n = held > HOLD ? 1 + Math.floor((held - HOLD) / EACH) : 0; want = held > HOLD ? Math.min(DEEP - 2, Math.max(Math.min(n, 4), deep + 4) * STEP + 0.6) : 0;
      const push = 0.35 + 0.65 * Math.exp(-(((h.show.clock.beat * 0.5) % 1) * 3)), v = want > back ? 2.1 * push : -1.5; if (!inside || want > back) back = clamp(back + v * h.dt, 0, want > back ? want : DEEP);
      if (back <= 0) { if (built) for (const o of [built.tunnel, built.arches.mesh, built.frame]) o.visible = false; if (end.position.z) { end.position.z = 0; end.updateMatrix(); end.updateMatrixWorld(true); } open(false); drone.set(0, 40); return; }
      const c = built ?? build(); for (const o of [c.tunnel, c.arches.mesh, c.frame]) o.visible = true;
      end.position.z = -back; end.updateMatrix(); end.updateMatrixWorld(true);
      open(back > 1.2 || inside); drone.set(want > back + 0.05 || (want < back && !inside) ? 0.2 : 0.02, 34, 190);
      const cols = tones(h.show.ambience), beat = h.show.clock.beat;
      for (let k = 0; k < MANY; k++) {
        const z = 1.5 + k * STEP, lit = smoothstep(z - 0.1, z + 1.4, back), x = beat * 0.5 - (k + 1) * 0.16, run = Math.exp(-(x - Math.floor(x)) * 3.4), l = lit * (0.16 + 2.9 * run) * h.show.mixer.gate, col = cols[k % cols.length];
        for (let i = 0; i < SEG * 2; i++) c.arches.color(k * SEG * 2 + i, col[0] * l, col[1] * l, col[2] * l);
        level[k] = l;
      }
      c.arches.mesh.geometry.getAttribute('iC').needsUpdate = true;
      // After the seventh you come out of the door you came in by.
      if (w && inside && w.z < OUT) { w.z += TURN; h.memory.find('cellar'); held = chase ? HOLD : 0; }
    },
    pose() {
      if (back <= 0) return; const cols = tones(h.show.ambience), z0 = engine.rig.camera.position.z, near = Array.from({ length: MANY }, (_, k) => k).filter((k) => level[k] > 0.02).sort((p, r) => Math.abs(BACK - 1.5 - p * STEP - z0) - Math.abs(BACK - 1.5 - r * STEP - z0)).slice(0, 6);
      for (const k of near) { const c = cols[k % cols.length], g = level[k] * 26; engine.extra.lamps.push({ x: 0, y: 3.6, z: BACK - 1.5 - k * STEP, radius: 1.3, r: c[0] * g, g: c[1] * g, b: c[2] * g }); }
    },
    dispose() { drone.stop(); if (walls) open(false); },
  };
}
const level = new Float32Array(MANY);
