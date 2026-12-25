import * as THREE from 'three';
import { ROADS, SPOTS, roadLine } from '../atlas/land';
import { hash } from '../core/math';
import type { StageId } from '../core/types';
import { FINISH, ModelBuilder } from '../render/builder';
import { BALLS, HOOK } from '../stages/warehouse';
import type { Here, Secret } from './index';
import { Glow, Mirrors, V, clamp, smoothstep, tones } from './kit';

const R = 0.72, AT = V(HOOK[0], HOOK[1] - R - 0.14, HOOK[2]);
/** Seconds with one key and hardly any light until the dots stop. */
export const WAIT = 6;
const LOW = 0.3, SX = 21.5, SY = 6.7, CX = -4, CZ = -3.5, BACK = -13.86, FRONT = 23.86;
/** From the map to a wall: x across, y up. */
export const wall = (x: number, z: number): [number, number] => [((x - CX) / 156) * SX, 4.35 - ((z - CZ) / 102) * SY];
/** Doors nobody tells you about. */
const QUIET: [StageId, StageId][] = [['cafe', 'cellar'], ['cellar', 'well'], ['warehouse', 'shards'], ['eightball', 'lagoon'], ['wicker', 'wave'], ['salt', 'champagne']];
interface Dot { x: number; y: number; size: number; hidden: boolean; door: boolean }
export function dots(): Dot[] {
  const out: Dot[] = [];
  for (const r of ROADS) {
    const hidden = QUIET.some(([a, b]) => (r.a === a && r.b === b) || (r.a === b && r.b === a)), line = roadLine(r).map(([x, z]) => wall(x, z)); let left = 0;
    for (let i = 1; i < line.length; i++) { const [ax, ay] = line[i - 1], [bx, by] = line[i], l = Math.hypot(bx - ax, by - ay); while (left < l) { out.push({ x: ax + ((bx - ax) * left) / l, y: ay + ((by - ay) * left) / l, size: 0.07, hidden, door: false }); left += hidden ? 0.24 : 0.17; } left -= l; }
  }
  for (const s of Object.values(SPOTS)) { const [x, y] = wall(s.x, s.z); for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI * 2, r = i === 8 ? 0 : 0.19; out.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, size: i === 8 ? 0.13 : 0.055, hidden: false, door: true }); } }
  return out;
}

export function make(h: Here): Secret {
  const third = h.memory.has('shards') ? new Mirrors(620, R, h.show.engine.shared) : null, body = new THREE.Group();
  if (third) {
    third.ball();
    body.add(third.mesh, new THREE.Mesh(new ModelBuilder().add(new THREE.SphereGeometry(R * 0.965, 32, 20), FINISH.black).add(new THREE.CylinderGeometry(0.07, 0.09, 0.08, 14), FINISH.steel, [0, R + 0.02, 0]).add(new THREE.TorusGeometry(0.06, 0.012, 6, 14), FINISH.steel, [0, R + 0.1, 0]).build(), h.show.engine.world.material));
    body.position.copy(AT); h.root.add(body);
  }
  // Light thrown by the balls on the two end walls: first anywhere, then a map.
  const all = dots(), list = third ? all : all.filter((q) => !q.hidden), N = list.length, shown = new Glow(N * 2, new THREE.PlaneGeometry(1, 1)), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V(), p = V(), front = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI); (shown.mesh.material as THREE.ShaderMaterial).side = THREE.DoubleSide; shown.mesh.visible = false; h.root.add(shown.mesh);
  // The clue: three dots that never move, whatever the balls do.
  const fixed = new Glow(3, new THREE.PlaneGeometry(1, 1)); (['warehouse', 'street', 'shards'] as StageId[]).forEach((id, i) => { const [x, y] = wall(SPOTS[id].x, SPOTS[id].z); fixed.mesh.setMatrixAt(i, m.makeScale(0.13, 0.13, 1).setPosition(-x, y, FRONT - 0.03)); fixed.color(i, 0.9, 0.7, 0.45); }); (fixed.mesh.material as THREE.ShaderMaterial).side = THREE.DoubleSide; fixed.commit(); h.root.add(fixed.mesh);
  let held = 0, on = 0, spin = 0, drift = 0; const d = V();
  return {
    play() {
      const live = new Set(h.show.voices.voices.filter((v) => v.source === 'live' && !v.releasing).map((v) => v.code)); held = live.size === 1 && h.show.intensity <= LOW && !h.show.isBlackout ? held + h.dt : 0;
      on = clamp(on + (held > 1.2 ? h.dt / 3 : -h.dt / 1.6)); shown.mesh.visible = on > 0; if (on <= 0) return;
      const set = smoothstep(WAIT, WAIT + 9, held), cols = tones(h.show.ambience), run = (1 - set) * 0.12; drift += h.dt * run; if (held > WAIT + 9) h.memory.find('warehouse');
      for (let i = 0; i < N; i++) {
        const c = list[i], a = hash(i, 1), b = hash(i, 2), mine = smoothstep(a * 0.45, a * 0.45 + 0.55, set), wx = ((((a + drift * (0.7 + 0.6 * b)) % 1) + 1) % 1) * 23.4 - 11.7, wy = 0.6 + b * 7.2 + 0.4 * Math.sin(drift * 5 + a * 20), x = wx + (c.x - wx) * mine, y = wy + (c.y - wy) * mine, size = (c.size * 1.25 + 0.08 * (1 - mine)), l = on * (c.door ? 2.6 : c.hidden ? 2.4 : 1.9) * (0.75 + 0.25 * Math.sin(h.time * 0.8 + i)), k = c.hidden ? [0.35, 0.75, 1.3] : c.door ? [1.2, 1, 0.75] : cols[i % cols.length].map((v) => 0.35 + v * 0.8);
        const screen = Math.abs(x) < 3.2 && Math.abs(y - 3.4) < 1.2;
        shown.mesh.setMatrixAt(i, m.compose(p.set(x, y, screen ? -13.3 : BACK), q.identity(), s.set(size, size, 1))); shown.color(i, k[0] * l, k[1] * l, k[2] * l);
        shown.mesh.setMatrixAt(N + i, m.compose(p.set(-x, y, FRONT), front, s)); shown.color(N + i, k[0] * l, k[1] * l, k[2] * l);
      }
      shown.commit();
    },
    mix() { if (on > 0) { const x = h.show.mixer, k = 1 - 0.96 * smoothstep(0, 1, on); for (let i = 0; i < x.level.length; i++) x.level[i] *= k; } },
    pose() {
      const { extra } = h.show.engine;
      if (on > 0) {
        // One beam to each ball, and thin ones on to the walls.
        const e = smoothstep(0, 1, on), balls = [...BALLS.map(([x, y, z, r]) => ({ x, y, z, r })), ...(third ? [{ x: AT.x, y: AT.y, z: AT.z, r: R }] : [])];
        balls.forEach((b, i) => { const from = V(i % 2 ? -10.4 : 10.4, 6.3, b.z + (i % 2 ? 4 : -4)); d.set(b.x, b.y, b.z).sub(from); const len = d.length(); d.divideScalar(len); extra.beams.push([from.x, from.y, from.z, d.x, d.y, d.z, 3600 * e, 3300 * e, 2800 * e, 0.012, len - b.r, 0.2]); extra.flares.push([b.x - d.x * b.r, b.y - d.y * b.r, b.z - d.z * b.r, 2 * e, 1.8 * e, 1.5 * e, 0.9]); extra.lamps.push({ x: b.x, y: b.y, z: b.z, radius: 1, r: 5 * e, g: 4.4 * e, b: 3.6 * e }); });
        for (let i = 0; i < 34; i++) { const t = list[Math.floor(hash(i, 4) * N)], b = balls[i % balls.length], z = i % 2 ? BACK : FRONT; d.set(i % 2 ? t.x : -t.x, t.y, z).sub(p.set(b.x, b.y, b.z)); const len = d.length(); d.divideScalar(len); extra.beams.push([b.x + d.x * b.r, b.y + d.y * b.r, b.z + d.z * b.r, d.x, d.y, d.z, 90 * e, 84 * e, 74 * e, 0.0035, len, 0.3]); }
      }
      if (!third) return;
      spin += h.dt * 0.14 * (1 - 0.97 * smoothstep(WAIT, WAIT + 6, held)); body.rotation.y = spin; body.updateMatrixWorld(true);
      const x = h.show.mixer; let top = 0; for (const l of x.level) if (l > top) top = l; top *= x.gate;
      third.light(h.show.ambience, 0.2 + Math.max(top, on * 0.7));
      if (top < 0.01 || on > 0.5) return;
      const cols = tones(h.show.ambience);
      for (let i = 0; i < 18; i++) { const y = 0.7 - (1.6 * (i + 0.5)) / 18, a = i * 2.39996 + spin, r = Math.sqrt(1 - y * y), c = cols[i % cols.length], g = 260 * top; d.set(Math.sin(a) * r, y, Math.cos(a) * r); extra.beams.push([AT.x + d.x * R, AT.y + d.y * R, AT.z + d.z * R, d.x, d.y, d.z, c[0] * g, c[1] * g, c[2] * g, 0.0115, 0, 0.2]); }
    },
  };
}
