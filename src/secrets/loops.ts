import * as THREE from 'three';
import type { Item } from '../core/types';
import { HEIGHT, LOOPS, R, STEP, path } from '../stages/loops';
import type { Here, Secret } from './index';
import { Echo, V, drift, pluck, smoothstep, span } from './kit';

/** Seconds of three different movements at once until the knot is tight, and seconds it takes to come undone. */
export const PULL = 5, FREE = 9;
const LONG = 19.4, ENDS: [number, number] = [-3 / 14, LOOPS + 3 / 14];
/** The same ribbon at every stage: `tight` pulls the loops small, `free` rolls them out until there is only a line. */
export function lie(t: number, tight: number, free: number, wave: number, o = V()) {
  const a = t * Math.PI * 2, e = smoothstep(0, 1, free), r = R * (1 - 0.42 * tight) * (1 - e), y0 = 11 + Math.cos(a) * 1.6 * (1 - 0.5 * tight) + Math.sin(t * 2.1) * 0.8, sag = 0.9 * ((t - LOOPS / 2) / (LOOPS / 2)) ** 2;
  return o.set((t - LOOPS / 2) * (STEP + (LONG - STEP) * e) - Math.sin(a) * r, y0 + (9.4 + sag - y0) * e + wave * Math.sin(t * 7), -1 - Math.cos(a) * r * 0.82);
}
const frame = (t: number, tight: number, free: number, wave: number, stretch: boolean, out: THREE.Matrix4) => {
  const p = lie(t, tight, free, wave), d = lie(t + 0.004, tight, free, wave).sub(lie(t - 0.004, tight, free, wave)), l = d.length() / 0.008; d.normalize();
  const side = V().crossVectors(d, V(0, 1, 0)).normalize(), up = V().crossVectors(side, d);
  return out.makeBasis(d.clone().multiplyScalar(stretch ? l : 1), up, side).setPosition(p);
};

export function make(h: Here): Secret {
  const w = h.show.engine.world, L = w.loose; if (!L) return {};
  // Where along the ribbon everything hangs.
  const where = new Map<Item, number>(), band = h.show.doc.stage.items.filter((i) => i.group === 'ribbon'); band.forEach((it, i) => where.set(it, i - 3));
  const near = (p: THREE.Vector3) => { let best = 0, far = 1e9; for (let i = 0; i <= 600; i++) { const t = (i / 600) * LOOPS, d = path(t).distanceToSquared(p); if (d < far) { far = d; best = t; } } return best; };
  for (const { item } of L.heads) where.set(item, near(V(...item.p)));
  for (const x of L.parts) for (const { item } of x.list) if (item.group === 'motors' && !where.has(item)) where.set(item, near(V(item.p[0], 11, item.p[2])));
  const old = new Map<string, THREE.Matrix4>(), lamps = w.stripLamps.map((l) => ({ ...l, t: near(V(l.x, l.y, l.z)) })), loops = h.show.mixer.items.map((it) => (it.group.startsWith('hourglass') ? Math.min(LOOPS - 1, Math.floor(where.get(it) ?? 0)) : -1));
  let tight = 0, free = 0, undone = false, ready = false, wave = 0, last = '', echoes: Echo[] = [], codes: string[] = [], speed = 0;
  const m2 = new THREE.Matrix4();
  const place = () => {
    const key = `${tight.toFixed(4)} ${free.toFixed(4)} ${wave.toFixed(4)}`; if (key === last) return; last = key;
    w.shift((it, f, out, lamp) => {
      if (it.group === 'motors') { const t = where.get(it)!, a = path(t), b = lie(t, tight, free, wave); span(V(a.x, a.y + 0.3, a.z), V(a.x, HEIGHT - 0.6, a.z), b.clone().setY(b.y + 0.1), V(b.x, HEIGHT - 0.6, b.z), out); return; }
      const t = Math.min(ENDS[1], Math.max(ENDS[0], it.group === 'ribbon' ? (where.get(it)! + f) / 14 : where.get(it)!)), k = `${t.toFixed(5)}${lamp ? 'l' : ''}`; let was = old.get(k); if (!was) old.set(k, (was = frame(t, 0, 0, 0, !lamp, new THREE.Matrix4()).invert()));
      frame(t, tight, free, wave, !lamp, out).multiply(was); void m2;
    });
    lamps.forEach((l, i) => { const a = path(l.t), b = lie(l.t, tight, free, wave), s = w.stripLamps[i]; s.x = l.x + b.x - a.x; s.y = l.y + b.y - a.y; s.z = l.z + b.z - a.z; });
    h.show.engine.moved();
  };
  return {
    play() {
      const held = h.show.voices.voices.filter((v) => v.source === 'live' && !v.releasing && !v.anim.laser && !v.anim.id.startsWith('strobe')), ids = [...new Set(held.map((v) => v.anim.id))], three = ids.length >= 3 && free === 0;
      if (three && !codes.length) { codes = ids.slice(0, 3).map((id) => held.find((v) => v.anim.id === id)!.code); const rig = h.show.engine.venue.rig; echoes = codes.map((c, i) => new Echo(h, h.show.doc.stage.items.filter((it, k) => it && loopOf(it) === i && k >= 0), { ...rig, cx: (i - 1) * STEP, halfWidth: R }, [c])); }
      if (three) { tight = Math.min(1, tight + h.dt / PULL); if (tight === 1 && !ready) { ready = true; pluck(h.sound, 55, 0.3, 2.5, 'triangle'); } }
      else if (ready && !undone && ids.length === 0) { undone = true; ready = false; wave = 0.5; h.memory.find('loops'); pluck(h.sound, 73.4, 0.35, 5, 'sawtooth'); }
      if (!three && codes.length) { codes = []; echoes = []; }
      if (!three && !ready) tight = drift(tight, 0, h.dt, undone ? 2.5 : 1.5); if (tight < 0.0005) tight = 0;
      // Weight: it starts slowly, runs, and arrives slowly.
      const want = undone ? 1 : 0, rate = undone ? FREE : 3.2; speed += ((want > free ? 1 : want < free ? -1 : 0) / rate - speed) * Math.min(1, h.dt * 1.5);
      free = Math.min(1, Math.max(0, free + speed * h.dt)); if (free === 0 || free === 1) speed = 0;
      wave = undone ? 0.45 * Math.exp(-Math.max(0, free * FREE - 5) * 0.5) * Math.sin(h.time * 2.1) * smoothstep(0, 0.4, free) * (free < 1 ? 1 : 0.4) : 0; if (Math.abs(wave) < 0.0005) wave = 0;
      place();
    },
    key(code, down) { if (down && code === 'Space' && undone) undone = false; },
    mix() {
      const m = h.show.mixer, e = smoothstep(0.55, 1, free), mine = smoothstep(0.05, 0.4, tight);
      if (echoes.length && mine > 0) { const n = [0, 0, 0]; echoes.forEach((x) => x.update(h, h.show.ambience)); m.items.forEach((_, i) => { const l = loops[i]; if (l < 0) return; const x = echoes[l].mixer, j = n[l]++; if (j >= x.level.length) return; m.yaw[i] += (x.yaw[j] - m.yaw[i]) * mine; m.pitch[i] += (x.pitch[j] - m.pitch[i]) * mine; m.level[i] += (x.level[j] - m.level[i]) * mine; }); }
      if (e <= 0) return;
      // One line has one thought: up on one side, down on the other, leaning like a field of corn.
      m.items.forEach((it, i) => { if (loops[i] < 0) return; const up = it.group.endsWith('up'), t = where.get(it) ?? 0, lean = 0.22 * Math.sin(h.time * 0.5 + t * 2.4), y = (up ? 1 : -1) * (Math.PI / 2 - Math.abs(lean)); m.pitch[i] += (y - m.pitch[i]) * e; m.yaw[i] += ((lean > 0 ? Math.PI / 2 : -Math.PI / 2) - m.yaw[i]) * e; });
    },
    dispose() { tight = free = wave = 0; },
  };
  function loopOf(it: Item) { return it.group.startsWith('hourglass') ? Math.min(LOOPS - 1, Math.floor(where.get(it) ?? 0)) : -1; }
}
