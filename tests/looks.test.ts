import { describe, expect, it } from 'vitest';
import { ANIM_BY_ID } from '../src/core/animations';
import { DROP_LAYERS, PLAY_KEYS, defaultKeyMap } from '../src/core/keymap';
import { LookDrive, MORPH, type Looks } from '../src/core/looks';
import { Mixer, type MixInput } from '../src/core/mixer';
import { MAX_FLASHES } from '../src/core/strobe';
import { isFixture, isSfx } from '../src/core/types';
import { VoiceBank } from '../src/core/voices';
import { VENUES } from '../src/stages';
import { DOORS } from '../src/stages/doors';
import { LOOKS, ROW, works } from '../src/stages/works';
import { LAND, SHOTS, pixel, seen } from '../src/stages/works.looks';

const DT = 1 / 60, { items } = works.build(), row = items.filter((i) => i.group === 'row').sort((a, b) => a.p[0] - b.p[0]);
const angle = (a: ArrayLike<number>, b: ArrayLike<number>) => (Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180) / Math.PI;

describe('the looks of The Works', () => {
  it('has a row of 24 lamps, evenly spaced around the middle', () => {
    expect(row).toHaveLength(24); expect(row[0].p[0]).toBeCloseTo(-row[23].p[0], 6);
    for (let i = 1; i < 24; i++) expect(row[i].p[0] - row[i - 1].p[0]).toBeCloseTo((2 * ROW.half) / 23, 2);
  });
  it('the curtain ends on the row over the crowd, lamp by lamp and in order', () => {
    let was = -Infinity;
    for (const it of row) {
      const { dir } = LOOKS.set.curtain.lamps[it.id], s = (LAND.z - it.p[2]) / dir[2], x = it.p[0] + dir[0] * s;
      expect(it.p[1] + dir[1] * s).toBeCloseTo(LAND.y, 4); expect(Math.abs(x)).toBeLessThanOrEqual(LAND.half + 1e-6); expect(x).toBeGreaterThan(was); was = x;
    }
  });
  it('puts a point of the room back on the pixel it came from', () => {
    for (const { view } of Object.values(SHOTS)) for (const [u, w] of [[100, 80], [640, 300], [1200, 650]]) { const p = pixel(view, seen(view, u, w)); expect(p[0]).toBeCloseTo(u, 3); expect(p[1]).toBeCloseTo(w, 3); }
  });
  it('every lamp named in a look exists and points somewhere', () => {
    const ids = new Set(items.map((i) => i.id));
    for (const [name, look] of Object.entries(LOOKS.set)) for (const [id, l] of Object.entries(look.lamps)) { expect(ids.has(id), `${name} ${id}`).toBe(true); expect(Math.hypot(...l.dir)).toBeCloseTo(1, 6); }
    for (const to of [LOOKS.rest, ...Object.values(LOOKS.keys), ...(LOOKS.tour?.names ?? [])]) expect(LOOKS.set[to], to).toBeDefined();
  });
  it('the heads are a mirror image, left and right, in every look', () => {
    for (const [name, look] of Object.entries(LOOKS.set)) for (const it of items) {
      if (it.p[0] >= 0 || !['x', 'columns', 'glow'].includes(it.group)) continue;
      const twin = items.find((o) => o.group === it.group && Math.abs(o.p[0] + it.p[0]) < 1e-6 && o.p[1] === it.p[1] && o.p[2] === it.p[2])!, a = look.lamps[it.id], b = look.lamps[twin.id];
      expect(!a, `${name} ${it.id}`).toBe(!b);
      if (a) { expect(a.dir[0]).toBeCloseTo(-b.dir[0], 9); expect(a.dir[1]).toBeCloseTo(b.dir[1], 9); expect(a.dir[2]).toBeCloseTo(b.dir[2], 9); expect(a.level).toBe(b.level); }
    }
  });
});

function desk() {
  const keys = defaultKeyMap(), bank = new VoiceBank((c) => (c === 'Space' ? { layers: DROP_LAYERS } : keys[c])), mixer = new Mixer(); mixer.setRig(items, works.rig); mixer.looks.auto = false;
  let time = 0, beat = 0;
  const step = (n = 1, o: Partial<MixInput> = {}) => { for (let k = 0; k < n; k++) { time += DT; beat += (DT * 126) / 60; bank.update(DT, beat); mixer.update({ dt: DT, time, beat, bpm: 126, voices: bank.voices, ambience: 7, speed: 1, intensity: 1, blackout: false, safeStrobe: true, ...o }); } };
  return { bank, mixer, step, press: (c: string) => bank.press(c, { startBeat: beat }) };
}
describe('playing it', () => {
  it('a key held takes the whole rig to its look and letting go brings it back, t from 0 to 1', () => {
    const d = desk(); d.step(30); expect([d.mixer.looks.name, d.mixer.looks.t]).toEqual(['curtain', 1]);
    d.press('KeyP'); d.step(Math.round(MORPH * 30)); expect(d.mixer.looks.name).toBe('burst'); expect(d.mixer.looks.t).toBeGreaterThan(0.4); expect(d.mixer.looks.t).toBeLessThan(0.6);
    d.step(Math.round(MORPH * 40)); expect(d.mixer.looks.t).toBe(1);
    d.bank.release('KeyP'); d.step(Math.round(MORPH * 70)); expect([d.mixer.looks.name, d.mixer.looks.t]).toEqual(['curtain', 1]);
  });
  it('no lit lamp jumps, in direction or brightness, even when keys interrupt each other', () => {
    const d = desk(), L = d.mixer.looks; d.step(5); let dir = L.dir.slice(), level = L.level.slice(), turn = 0, pop = 0;
    const run = (n: number) => { for (let k = 0; k < n; k++) { d.step(); for (let i = 0; i < level.length; i++) { pop = Math.max(pop, Math.abs(L.level[i] - level[i])); if (level[i] > 0.05 && L.level[i] > 0.05) turn = Math.max(turn, angle(L.dir.subarray(i * 3, i * 3 + 3), dir.subarray(i * 3, i * 3 + 3))); } dir = L.dir.slice(); level = L.level.slice(); } };
    const codes = ['KeyP', 'KeyY', 'KeyW', 'KeyT', 'KeyO', 'KeyU', 'KeyQ', 'KeyI', 'KeyE', 'KeyR', 'KeyZ', 'KeyX'];
    for (const c of codes) { d.press(c); run(140); d.bank.release(c); run(35); }
    expect(pop).toBeLessThan(0.05); expect(turn).toBeLessThan(6);
  });
  it('you can reach the way out from inside', () => { const [x0, z0, x1, z1] = works.walk!; for (const d of DOORS.works) { expect(d.x).toBeGreaterThan(x0); expect(d.x).toBeLessThan(x1); expect(d.z).toBeGreaterThan(z0); expect(d.z - z1).toBeLessThan(0.15); } });
  it('the curtain is red and the burst is white', () => {
    const d = desk(), o = d.mixer.lights.find((l) => l.group === 'row')!.index * 3; d.step(60); expect(d.mixer.color[o]).toBeGreaterThan(d.mixer.color[o + 1] * 5);
    d.press('KeyP'); d.step(200); expect(d.mixer.color[o + 1]).toBeGreaterThan(0.7);
  });
  it('red and white never take turns more than three times a second, on any mix of keys', () => {
    for (const keys of [['KeyA'], ['Space'], ['KeyA', 'KeyS', 'KeyG'], ['KeyA', 'Space', 'KeyF']]) {
      const d = desk(); d.step(60); keys.forEach((k) => d.press(k)); const rises: number[] = []; let on = false;
      for (let k = 0; k < 300; k++) { d.step(); const w = d.mixer.looks.flash > 0.5; if (w && !on) rises.push(k * DT); on = w; }
      if (keys[0] === 'KeyA') expect(rises.length).toBeGreaterThan(2);
      for (const r of rises) expect(rises.filter((q) => q >= r && q < r + 0.99).length, keys.join()).toBeLessThanOrEqual(MAX_FLASHES);
    }
  });
  it('each part can be switched off alone', () => {
    const lit = (g: string, d: ReturnType<typeof desk>) => d.mixer.lights.some((l) => l.group === g && d.mixer.level[l.index] > 0.05);
    for (const layer of works.layers!) { const d = desk(); d.mixer.muted = new Set(layer.groups); d.press('KeyO'); d.step(150); for (const g of ['row', 'x', 'columns']) expect(lit(g, d), `${layer.id}: ${g}`).toBe(!layer.groups.includes(g)); }
  });
  it('every playable key does something here, within the light budget', () => {
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length); expect(items.filter((i) => isFixture(i.kind)).length).toBeLessThanOrEqual(254);
    for (const c of PLAY_KEYS) for (const l of defaultKeyMap()[c].layers) { const a = ANIM_BY_ID.get(l.anim)!; expect(!!LOOKS.keys[a.id] || items.some((i) => (a.sfx ? isSfx(i.kind) && i.kind === a.sfx : isFixture(i.kind) && a.kinds.includes(i.kind))), a.id).toBe(true); }
  });
  it('a tour plays the looks by itself and stops when somebody is at the desk', () => {
    const looks: Looks = { ...LOOKS, tour: { names: ['curtain', 'burst'], beats: 8 } }, drive = new LookDrive(), q = { dt: DT, bpm: 120, speed: 1, safeStrobe: true, voices: [] }, seen = new Set<string>();
    drive.load(looks, items);
    for (let beat = 0; beat < 32; beat += DT * 2) { drive.update(looks, { ...q, beat }); seen.add(drive.name); }
    expect([...seen]).toEqual(['curtain', 'burst']); drive.auto = false; drive.update(looks, { ...q, beat: 9 }); expect(drive.name).toBe('curtain');
  });
  it('leaves every other place as it was', () => { for (const v of Object.values(VENUES)) if (v.id !== 'works') expect(v.rig.looks, v.id).toBeUndefined(); });
});
