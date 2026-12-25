import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ANIMATIONS, ANIM_BY_ID } from '../src/core/animations';
import { height, route } from '../src/atlas/land';
import { AMBIENCE_KEYS, DROP_KEY, PLAY_KEYS, defaultKeyMap, defaultLayer } from '../src/core/keymap';
import { Mixer } from '../src/core/mixer';
import { OPENING, OPENING_LENGTH } from '../src/core/opening';
import { isFixture, type Item } from '../src/core/types';
import { VoiceBank } from '../src/core/voices';
import { applyWithSymmetry, mirrored, partnerOf } from '../src/editor/symmetry';
import { newDoc, parseDoc } from '../src/persist';
import { Cloth } from '../src/core/cloth';
import { Winches } from '../src/core/winch';
import { BODY, floorAt, obstaclesOf, slide, stride, type Bounds, type Obstacle } from '../src/explore/walk';
import { itemBox } from '../src/render/collide';
import { STAGE_IDS, VENUES } from '../src/stages';
import { accessOf, inside, openBarriers, ropeOf, stepsOf } from '../src/stages/vip';
import { DAY_SECONDS, DayClock, phaseOf } from '../src/core/daytime';
import { Flown, HANGS, PULL, REACH, TOP_SPEED } from '../src/core/flown';
import { cleanSettings, DEFAULTS } from '../src/settings';
import { endGesture, setItems, setUi, ui, undo } from '../src/store';
import { DOORS, arrival, inDoor } from '../src/stages/doors';

const DT = 1 / 60, BPM = 126;
/** Plays one key on a real stage and hands every frame to `see`. */
function play(anim: string, seconds: number, see: (m: Mixer, t: number) => void, opts: { stage?: 'festival'; safeStrobe?: boolean; speed?: (t: number) => number } = {}) {
  const m = new Mixer(), v = VENUES[opts.stage ?? 'festival'], bank = new VoiceBank(() => ({ layers: [defaultLayer(anim)] }));
  m.setRig(v.build().items, v.rig);
  bank.press('KeyQ', { startBeat: 0 });
  for (let t = 0, beat = 0; t < seconds; t += DT, beat += (DT * BPM) / 60) {
    const speed = opts.speed?.(t) ?? 1;
    bank.update(DT, beat, speed);
    m.update({ dt: DT, time: t, beat, bpm: BPM, voices: bank.voices, ambience: 0, speed, intensity: 1, blackout: false, safeStrobe: opts.safeStrobe ?? true });
    see(m, t);
  }
}

describe('movements', () => {
  it.each(ANIMATIONS.filter((a) => a.type === 'move').map((a) => a.id))('%s never leaves the rig dark', (id) => {
    let least = 1;
    play(id, 6, (m, t) => { if (t > 0.6) least = Math.min(least, m.total); });
    expect(least).toBeGreaterThan(0.06);
  });
  it('changing speed mid-way never makes heads jump', () => {
    let worst = 0, last: number[] = [];
    play('circle', 5, (m) => { const now = [...m.yaw]; if (last.length) now.forEach((y, i) => (worst = Math.max(worst, Math.abs(y - last[i])))); last = now; }, { speed: (t) => (t > 3 ? 3 : 1) });
    // The motor limit is 300 degrees a second: 5 degrees per frame.
    expect(worst).toBeLessThan((5.1 * Math.PI) / 180);
  });
  it('the tornado is narrow at the foot and wide at the top', () => {
    play('tornado', 3, (m, t) => {
      if (t < 2.9) return;
      const spread = (h: number) => { const x = m.lights.flatMap((l, i) => { if (l.group !== 'ribs') return []; const k = (h - l.y) / Math.tan(m.pitch[i]) ; return Number.isFinite(k) && k > 0 ? [l.x + Math.sin(m.yaw[i]) * k] : []; }); const mean = x.reduce((a, b) => a + b, 0) / x.length; return Math.sqrt(x.reduce((a, b) => a + (b - mean) ** 2, 0) / x.length); };
      expect(spread(2.4)).toBeLessThan(spread(8) * 0.75);
    });
  });
});

describe('stages', () => {
  it.each(STAGE_IDS.filter((id) => !VENUES[id].place))('%s has unique ids, fits the light budget and can play every key', (id) => {
    const { items } = VENUES[id].build(), lights = items.filter((i) => isFixture(i.kind));
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    expect(lights.length).toBeLessThanOrEqual(254);
    for (const code of PLAY_KEYS) for (const l of defaultKeyMap()[code].layers) {
      const a = ANIM_BY_ID.get(l.anim)!;
      expect(items.some((i) => (a.sfx ? i.kind === a.sfx : isFixture(i.kind) && a.kinds.includes(i.kind))), `${code} ${a.id}`).toBe(true);
    }
  });
});

describe('opening show', () => {
  it('uses real keys, in order, and releases everything it presses', () => {
    const down = new Set<string>();
    let last = -1;
    for (const c of OPENING) {
      expect(c.at).toBeGreaterThanOrEqual(last);
      last = c.at;
      c.up?.forEach((k) => expect(down.delete(k)).toBe(true));
      c.down?.forEach((k) => { expect([...PLAY_KEYS, ...AMBIENCE_KEYS, DROP_KEY]).toContain(k); down.add(k); });
    }
    expect(down.size).toBe(0);
    expect(last).toBe(OPENING_LENGTH);
  });
});

describe('files', () => {
  it('round-trips a show', () => {
    const d = newDoc('arena');
    d.takes.push({ id: 'a', name: '1', length: 4, muted: false, events: [{ at: 0, code: 'KeyQ', down: true }, { at: 2, code: 'KeyQ', down: false }] });
    // JSON has no negative zero, so compare with what a file can actually hold.
    const file = JSON.stringify(d);
    expect(parseDoc(JSON.parse(file))).toEqual(JSON.parse(file));
  });
  it('refuses strangers and repairs damage', () => {
    for (const bad of [null, 1, 'x', [], {}, { version: 2 }, { version: 1, stage: { id: 'moon', items: [] } }]) expect(parseDoc(bad)).toBeNull();
    const d = JSON.parse(JSON.stringify(newDoc())) as { bpm: unknown; stage: { items: unknown[] }; keys: Record<string, unknown> };
    d.bpm = 'fast';
    d.stage.items.push({ id: 'x', kind: 'rocket', p: [0, 0, 0], r: [0, 0, 0], s: [1, 1, 1] }, { id: 'y', kind: 'beam', p: [0, null, 0], r: [0, 0, 0], s: [1, 1, 1] }, null);
    d.keys.KeyQ = { layers: [{ anim: '__proto__' }, { anim: 'swirl', speed: 1e9, color: 'javascript:1' }] };
    const r = parseDoc(d)!;
    expect(r.bpm).toBe(126);
    expect(r.stage.items.length).toBe(newDoc().stage.items.length);
    expect(r.keys.KeyQ.layers).toHaveLength(1);
    expect(r.keys.KeyQ.layers[0]).toMatchObject({ anim: 'swirl', speed: 8, color: null });
  });
});

describe('symmetry', () => {
  const items = VENUES.festival.build().items, wing = items.find((i) => i.group === 'wings')!;
  it('finds the partner and mirrors a move onto it', () => {
    const pal = partnerOf(items, wing)!;
    expect(pal.p[0]).toBeCloseTo(-wing.p[0], 2);
    const out = applyWithSymmetry(items, [wing.id], true, (i): Item => ({ ...i, p: [i.p[0] + 1, i.p[1], i.p[2]] }));
    expect(out.find((i) => i.id === pal.id)!.p[0]).toBeCloseTo(-(wing.p[0] + 1), 2);
    expect(applyWithSymmetry(items, [wing.id], false, (i) => ({ ...i, group: 'x' })).filter((i) => i.group === 'x')).toHaveLength(1);
  });
  it('mirroring twice changes nothing', () => expect(mirrored(mirrored(wing))).toEqual(wing));
});

describe('walking', () => {
  const wall = { x: 0, z: 0, hx: 2, hz: 0.2, sin: 0, cos: 1, bottom: 0, top: 3 }, far: [number, number, number, number] = [-999, -999, 999, 999];
  it('stops at a wall and slides along it', () => { const [x, z] = slide([wall], 0.5, 0.3, 0, far); expect(x).toBeCloseTo(0.5); expect(z).toBeCloseTo(0.2 + BODY); });
  it('gets out when it starts inside something', () => { const [, z] = slide([wall], 0, 0.05, 0, far); expect(Math.abs(z)).toBeGreaterThanOrEqual(0.2 + BODY - 1e-6); });
  it('steps onto a low deck but not onto a high one', () => { expect(floorAt([{ ...wall, top: 0.5 }], 0, 0, 0)).toBe(0.5); expect(floorAt([wall], 0, 0, 0)).toBe(0); });
  it('respects turned boxes', () => { const [x] = slide([{ ...wall, sin: 1, cos: 0 }], 0.3, 1, 0, far); expect(x).toBeCloseTo(0.2 + BODY); });
  it('every door leads back, and you never arrive inside a wall or another door', () => {
    for (const id of STAGE_IDS) for (const d of DOORS[id]) {
      expect(DOORS[d.to].some((b) => b.to === id), `${d.to} back to ${id}`).toBe(true);
      const a = arrival(d.to, id), v = VENUES[d.to], solid = obstaclesOf(v.build().items, itemBox, v.solid), [x, z] = slide(solid, a.x, a.z, 0, far);
      expect(Math.hypot(x - a.x, z - a.z), `${id} -> ${d.to}`).toBeLessThan(0.05);
      for (const q of DOORS[d.to]) expect(inDoor(q, a.x, a.z)).toBe(false);
    }
  });
});

describe('winches', () => {
  it('a wave key makes the sea bigger, and it calms down again', () => {
    const w = new Winches(), key = [{ anim: ANIM_BY_ID.get('wave')!, env: 1, layer: { size: 1 } }] as never;
    const calm = w.now.amp; for (let i = 0; i < 120; i++) w.update(1 / 60, 0.035, key);
    expect(w.now.amp).toBeGreaterThan(calm * 1.4); for (let i = 0; i < 240; i++) w.update(1 / 60, 0.035, []);
    expect(w.now.amp).toBeCloseTo(calm, 1);
  });
  it('reversing direction never makes the cloth jump', () => {
    const w = new Winches(), v = (id: string) => [{ anim: ANIM_BY_ID.get(id)!, env: 1, layer: { size: 1 } }] as never; let last = 0, worst = 0;
    for (let i = 0; i < 300; i++) { w.update(1 / 60, 0.035, v(i % 100 < 50 ? 'sweepLeft' : 'sweepRight')); worst = Math.max(worst, Math.abs(w.phase - last)); last = w.phase; }
    expect(worst).toBeLessThan(0.12);
  });
});

describe('cloth', () => {
  const sheet = { cols: 8, rows: 6, at: (c: number, r: number): [number, number, number] => [c * 0.4, 5 - r * 0.4, 0], pinned: (_c: number, r: number) => r === 0 };
  const run = (wind: number) => { const c = new Cloth([sheet]); let moved = 0; for (let i = 0; i < 600; i++) { const z = c.pos[47 * 3 + 2]; c.step(1 / 60, i / 60, wind); if (i > 300) moved += Math.abs(c.pos[47 * 3 + 2] - z); } return { c, moved }; };
  it('hangs still without wind, moves in a breeze, and never lets go of its pins', () => {
    const still = run(0), breeze = run(1);
    expect(still.moved).toBeLessThan(0.05); expect(breeze.moved).toBeGreaterThan(0.3);
    for (let c = 0; c < 8; c++) expect(breeze.c.pos[c * 3 + 1]).toBe(5);
  });
  it('does not stretch like rubber or blow up, even in a storm at a low frame rate', () => {
    const c = new Cloth([sheet]); for (let i = 0; i < 400; i++) c.step(1 / 30, i / 30, 5);
    for (let col = 0; col < 8; col++) { const a = col * 3, b = (40 + col) * 3; expect(Math.hypot(c.pos[a] - c.pos[b], c.pos[a + 1] - c.pos[b + 1], c.pos[a + 2] - c.pos[b + 2])).toBeLessThan(2.5); }
  });
});

describe('stairs to the stage', () => {
  /** Everything you can reach on foot from the door, as [x, z, height]. */
  function reach(id: (typeof STAGE_IDS)[number], pass: boolean) {
    const v = VENUES[id], items = v.build().items, a = accessOf(v, items)!, r = v.room, solid: Obstacle[] = [...obstaclesOf(openBarriers(items, a), itemBox, v.solid), ...stepsOf(a), ...(pass ? [] : [ropeOf(a)])];
    const bounds: Bounds = v.walk ?? (r ? [-r.half + 0.3, r.back + 0.3, r.half - 0.3, r.front - 0.1] : v.bounds), s = arrival(id), seen = new Set<string>(), queue: [number, number, number][] = [[s.x, s.z, 0]], G = (bounds[2] - bounds[0]) * (bounds[3] - bounds[1]) > 20000 ? 0.84 : 0.42; // On a beach not every spot is tried, but the steps are as short.
    // Only what stands close by can stop you: the big grounds would take minutes otherwise.
    const near = new Map<string, Obstacle[]>(), around = (x: number, z: number) => { const i = Math.floor(x / 6), j = Math.floor(z / 6), k = `${i},${j}`; let l = near.get(k); if (!l) near.set(k, (l = solid.filter((o) => { const m = Math.hypot(o.hx, o.hz) + 7; return Math.abs(o.x - i * 6 - 3) < m && Math.abs(o.z - j * 6 - 3) < m; }))); return l; };
    for (let n = 0; n < queue.length; n++) {
      const [x, z, y] = queue[n], solid = around(x, z);
      for (const [dx, dz] of [[G, 0], [-G, 0], [0, G], [0, -G]]) {
        let px = x, pz = z, py = y;
        for (let k = 0, n = G / 0.14; k < n - 0.5; k++) { [px, pz] = stride(solid, a.pads, bounds, py, px, pz, px + dx / n, pz + dz / n); py = floorAt(solid, px, pz, py); }
        const key = `${Math.round(px / G)},${Math.round(pz / G)},${Math.round(py * 3)}`;
        if (!seen.has(key)) { seen.add(key); queue.push([px, pz, py]); }
      }
    }
    return { a, queue, booth: items.find((i) => i.kind === 'booth')! };
  }
  const high = STAGE_IDS.filter((id) => accessOf(VENUES[id], VENUES[id].build().items));
  it('exist wherever the stage is too high to step onto', () => {
    for (const id of STAGE_IDS) { const d = VENUES[id].build().items.find((i) => i.kind === 'deck' && i.group === 'deck'); if (d && d.p[1] + d.s[1] / 2 > 0.55) expect(high, id).toContain(id); }
    expect(high.length).toBeGreaterThan(9);
  });
  it.each(high)('%s: from the door up to the light desk, but only with the pass', (id) => {
    const { a, queue, booth } = reach(id, true), top = Math.max(...a.flights.map((f) => f.to));
    expect(queue.some(([x, z, y]) => y > top - 0.1 && Math.hypot(x - booth.p[0], z - booth.p[2]) < 4)).toBe(true);
    expect(reach(id, false).queue.some(([x, z, y]) => y > 0.55 && a.pads.some((r) => inside(r, x, z)))).toBe(false);
  }, 30_000); // The big grounds take seconds to walk, more on a busy machine.
});
describe('settings', () => {
  it('survive anything that may be in storage', () => {
    expect(cleanSettings(null)).toEqual(DEFAULTS);
    expect(cleanSettings({ volume: 9, crowd: -3, look: 'x', resolution: '9000', graphics: 7 })).toEqual({ ...DEFAULTS, volume: 1, crowd: 0 });
  });
});

describe('the hanging block', () => {
  const at = (f: Flown) => f.now.map((v, i) => v * REACH[i]);
  it('moves like many tonnes: slow, gentle at both ends, and it stops on the mark', () => {
    for (const dt of [1 / 60, 0.2]) for (const pose of ['left', 'level', 'right', 'front', 'low'] as const) {
      const f = new Flown(); f.settle(pose === 'left' ? 'right' : 'left'); let last = at(f), v = 0, arrived = 0;
      for (let t = dt; t < 60; t += dt) { f.update(dt, pose); const p = at(f), now = Math.hypot(...p.map((x, i) => x - last[i])) / dt; expect(now).toBeLessThan(TOP_SPEED * 1.02); if (dt < 0.1) expect(Math.abs(now - v)).toBeLessThan(PULL * dt * 1.6); v = now; last = p; if (!arrived && Math.hypot(...p.map((x, i) => x - HANGS[pose][i] * REACH[i])) < 0.05) arrived = t; }
      f.now.forEach((x, i) => expect(x).toBeCloseTo(HANGS[pose][i], 3)); expect(arrived).toBeGreaterThan(8); expect(arrived).toBeLessThan(28);
    }
  });
  it('sways a little on its cables after the motors stop, then calms down', () => {
    const f = new Flown(); let most = 0; for (let i = 0; i < 60 * 24; i++) { f.update(1 / 60, 'right'); most = Math.max(most, Math.hypot(...f.sway)); }
    expect(most).toBeGreaterThan(0.04); expect(most).toBeLessThan(0.3); for (let i = 0; i < 60 * 90; i++) f.update(1 / 60, 'right'); expect(Math.hypot(...f.sway)).toBeLessThan(0.005);
  });
  it('by itself it keeps moving, slowly and without a single stop or jerk, and stays high', () => {
    const f = new Flown(); let last = at(f), v = 0, still = 0, left = 0, right = 0, low = 99;
    for (let t = 0; t < 600; t += 1 / 60) {
      f.update(1 / 60, 'auto'); const p = at(f), now = Math.hypot(...p.map((x, i) => x - last[i])) * 60; expect(now).toBeLessThan(0.35); expect(Math.abs(now - v)).toBeLessThan(0.003); if (t > 5 && now < 0.01) still++; v = now; last = p; left = Math.max(left, f.now[2]); right = Math.min(right, f.now[2]);
      if (Math.round(t * 60) % 30 === 0) for (const x of [-12, 12]) for (const y of [-3.65]) for (const z of [-2.7, 2.7]) low = Math.min(low, new THREE.Vector3(x, y, z).applyEuler(new THREE.Euler(f.now[0], f.now[1], f.now[2])).y + 15.2 + f.now[3]);
    }
    expect(still).toBe(0); expect(left).toBeGreaterThan(0.3); expect(right).toBeLessThan(-0.3); expect(low).toBeGreaterThan(6);
  });
  it('never comes closer than six and a half metres to the floor, lamps included', () => {
    for (const h of Object.values(HANGS)) for (const x of [-12, 12]) for (const y of [-3.65, 2.7]) for (const z of [-2.7, 2.7]) expect(new THREE.Vector3(x, y, z).applyEuler(new THREE.Euler(h[0], h[1], h[2])).y + 15.2 + h[3]).toBeGreaterThan(6.5);
  });
  it('a show saved before the block was raised is put back together', () => {
    const now = VENUES.monolith.build(), old = { ...newDoc('monolith'), stage: { id: 'monolith', items: now.items.filter((i) => i.group !== 'face').map((i) => ({ ...i, p: [i.p[0], i.p[1] - 3.8, i.p[2]], ...(i.id === 'belly-3' ? { color: '#ff0000' } : {}) })) } };
    old.stage.items.push({ ...old.stage.items.find((i) => i.id === 'belly-1')!, id: 'extra' });
    const d = parseDoc(old)!; for (const i of now.items) expect(d.stage.items.find((x) => x.id === i.id)!.p).toEqual(i.p);
    expect(d.stage.items.find((i) => i.id === 'belly-3')!.color).toBe('#ff0000'); expect(d.stage.items.find((i) => i.id === 'extra')!.p[1]).toBeCloseTo(now.items.find((i) => i.id === 'belly-1')!.p[1], 5);
    d.stage.items[5].p = [1, 2, 3]; expect(parseDoc(JSON.parse(JSON.stringify(d)))!.stage.items[5].p).toEqual([1, 2, 3]);
  });
});

describe('day and night', () => {
  it('goes round once, mostly at night, with no jump in the light', () => {
    const c = new DayClock(0), dt = 0.25; let dark = 0, noon = 0, last = phaseOf(0), hour = 0;
    for (let t = 0; t < DAY_SECONDS; t += dt) {
      c.advance(dt); hour = c.hour;
      const p = phaseOf(hour); if (p.night > 0.8) dark += dt; if (p.day > 0.8) noon += dt;
      expect(p.night + p.day).toBeLessThanOrEqual(1.0001); expect(Math.hypot(...p.sun)).toBeCloseTo(1);
      expect(Math.abs(p.night - last.night) + Math.abs(p.day - last.day)).toBeLessThan(0.02);
      p.light.forEach((v, i) => expect(Math.abs(v - last.light[i])).toBeLessThan(0.1)); last = p;
    }
    expect(Math.min(c.hour, 24 - c.hour)).toBeLessThan(0.05);
    expect(dark).toBeGreaterThan(DAY_SECONDS * 0.4); expect(noon).toBeLessThan(DAY_SECONDS * 0.22);
  });
  it('stops at the hour you choose', () => {
    for (const [mode, h] of [['dawn', 6.4], ['day', 12.5], ['dusk', 18.4], ['night', 0]] as const) { const c = new DayClock(23); c.mode = mode; for (let i = 0; i < 600; i++) c.advance(1 / 60); expect(Math.min(Math.abs(c.hour - h), 24 - Math.abs(c.hour - h))).toBeLessThan(0.01); }
  });
});

describe('the map', () => {
  it('has a model of every place, with lamps that exist', async () => {
    const { gunzipSync } = await import('node:zlib' as string), { readFileSync } = await import('node:fs' as string);
    const b = gunzipSync(readFileSync('src/assets/map.bin')), heads = JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()) as { id: string; tris: number; verts: number; index: number }[], base = 4 + b.readUInt32LE(0);
    expect(heads.map((h) => h.id).sort()).toEqual([...STAGE_IDS].sort());
    for (const h of heads) { expect(h.tris).toBeGreaterThan(500); let top = 0; for (let i = 0; i < h.tris * 3; i++) top = Math.max(top, b.readUInt32LE(base + h.index + i * 4)); expect(top).toBeLessThan(h.verts); }
  });
  it('leads from every place to every other', () => { for (const a of STAGE_IDS) for (const b of STAGE_IDS) if (a !== b) expect(route(a, b).size).toBeGreaterThan(0); });
  // Shortcuts in the sums must not move a stone: this number comes from the long way round. Change it only when the land itself is meant to change.
  it('keeps the lie of the land', () => { let sum = 0; for (let x = -160; x <= 160; x += 1.7) for (let z = -130; z <= 100; z += 1.7) sum = (sum * 31 + Math.round(height(x, z) * 1e6)) | 0; expect(sum).toBe(-314388112); });
});

describe('editing the stage', () => {
  const move = (x: number) => setItems('drag', (l) => l.map((i, k) => (k ? i : { ...i, p: [x, i.p[1], i.p[2]] })));
  it('a step of a drag that moves nothing leaves the show, the undo list and the redo list alone', () => {
    const s = ui(), x = s.doc.stage.items[0].p[0];
    move(x); expect(ui().doc).toBe(s.doc); expect(ui().past.length).toBe(0);
    move(x + 1); const moved = ui().doc; move(x + 1); move(x + 1); expect(ui().doc).toBe(moved); expect(ui().past.length).toBe(1);
    endGesture(); undo(); expect(ui().doc).toBe(s.doc); move(x); expect(ui().future.length).toBe(1);
  });
  it('a drag that waits between two steps is still one thing to undo', () => {
    const now = performance.now; let t = 1e6; performance.now = () => t;
    try {
      endGesture(); setUi({ past: [], future: [] }); const x = ui().doc.stage.items[0].p[0];
      move(x + 1); for (let i = 0; i < 5; i++) { t += 600; move(x + 1); } t += 600; move(x + 2); expect(ui().past.length).toBe(1);
    } finally { performance.now = now; }
  });
});
