import { describe, expect, it } from 'vitest';
import { ANIM_BY_ID } from '../src/core/animations';
import { BarDrive, MORPH, aimOf, targetOf } from '../src/core/bar';
import { DROP_LAYERS, PLAY_KEYS, defaultKeyMap } from '../src/core/keymap';
import { Mixer, type MixInput } from '../src/core/mixer';
import { MAX_FLASHES } from '../src/core/strobe';
import { isFixture, isSfx } from '../src/core/types';
import { VoiceBank } from '../src/core/voices';
import { VENUES } from '../src/stages';
import { BAR, LAMPS, works } from '../src/stages/works';

const DT = 1 / 60, { items } = works.build(), lamps = items.filter((i) => i.group === 'bar').sort((a, b) => a.p[0] - b.p[0]).map((i) => ({ x: i.p[0], y: i.p[1], z: i.p[2] }));
const at = (i: number, t: number) => targetOf(BAR, lamps[i], t, { x: 0, y: 0, z: 0 }), room = works.room!, W = room.half * 2, H = room.height, D = room.front;
/** Unit direction of a lamp. */
const dir = (i: number, t: number) => { const a = { yaw: 0, pitch: 0 }; aimOf(BAR, lamps[i], t, a); const c = Math.cos(a.pitch); return [Math.sin(a.yaw) * c, Math.sin(a.pitch), Math.cos(a.yaw) * c]; };
const angle = (a: number[], b: number[]) => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180 / Math.PI;
const steps = Array.from({ length: 101 }, (_, k) => k / 100);

describe('the bar of The Works', () => {
  it('has 24 lamps, evenly spaced, 45% of the width, 60% of the height and 45% of the way back', () => {
    expect(lamps).toHaveLength(LAMPS); expect(LAMPS).toBe(24);
    expect(lamps[23].x - lamps[0].x).toBeCloseTo(0.45 * W, 2);
    for (let i = 1; i < 24; i++) expect(lamps[i].x - lamps[i - 1].x).toBeCloseTo((0.45 * W) / 23, 2);
    for (const l of lamps) { expect(l.y).toBeCloseTo(0.6 * H); expect(l.z).toBeCloseTo(0.45 * D); }
  });
  it('at 0 it ends on a line a tenth of the room wide, above the desk', () => {
    const p = lamps.map((_, i) => at(i, 0));
    expect(p[23].x - p[0].x).toBeCloseTo(0.1 * W, 2);
    for (const q of p) { expect(q.y).toBeCloseTo(0.35 * H); expect(q.z).toBeCloseTo(0); }
  });
  it('at 1 it fans out 70 degrees to each side of straight up, towards the back of the room', () => {
    lamps.forEach((l, i) => { const q = at(i, 1), u = l.x / BAR.half; expect((Math.atan2(q.x - l.x, q.y - l.y) * 180) / Math.PI).toBeCloseTo(70 * u, 2); expect(q.z).toBeGreaterThan(l.z + 20); });
    expect((Math.atan2(at(23, 1).x - lamps[23].x, at(23, 1).y - lamps[23].y) * 180) / Math.PI).toBeCloseTo(70, 1);
  });
  it('halfway it looks up, over the top of the bar, halfway between both widths', () => {
    lamps.forEach((_, i) => { expect(at(i, 0.5).x).toBeCloseTo((at(i, 0).x + at(i, 1).x) / 2); expect(dir(i, 0.5)[1]).toBeGreaterThan(0.85); });
  });
  it('is a mirror image of itself at every moment', () => {
    for (const t of steps) for (let i = 0; i < 12; i++) { const a = at(i, t), b = at(23 - i, t), p = dir(i, t), q = dir(23 - i, t); expect(a.x).toBeCloseTo(-b.x, 9); expect(a.y).toBeCloseTo(b.y, 9); expect(a.z).toBeCloseTo(b.z, 9); expect(p[0]).toBeCloseTo(-q[0], 9); expect(p[1]).toBeCloseTo(q[1], 9); expect(p[2]).toBeCloseTo(q[2], 9); }
  });
  it('lamps never trade places and no beam jumps', () => {
    for (const t of steps) for (let i = 1; i < 24; i++) expect(at(i, t).x).toBeGreaterThan(at(i - 1, t).x);
    for (let k = 1; k <= 100; k++) for (let i = 0; i < 24; i++) expect(angle(dir(i, steps[k]), dir(i, steps[k - 1]))).toBeLessThan(2.5);
  });
});

function desk() {
  const keys = defaultKeyMap(), bank = new VoiceBank((c) => (c === 'Space' ? { layers: DROP_LAYERS } : keys[c])), mixer = new Mixer(); mixer.setRig(items, works.rig); mixer.bar.auto = false;
  let time = 0, beat = 0; const own = mixer.lights.filter((l) => l.group === 'bar').sort((a, b) => a.x - b.x).map((l) => l.index);
  const step = (n = 1, o: Partial<MixInput> = {}) => { for (let k = 0; k < n; k++) { time += DT; beat += (DT * 126) / 60; bank.update(DT, beat); mixer.update({ dt: DT, time, beat, bpm: 126, voices: bank.voices, ambience: 7, speed: 1, intensity: 1, blackout: false, safeStrobe: true, ...o }); } };
  const beam = (i: number) => { const c = Math.cos(mixer.pitch[i]); return [Math.sin(mixer.yaw[i]) * c, Math.sin(mixer.pitch[i]), Math.cos(mixer.yaw[i]) * c]; };
  return { bank, mixer, own, step, beam, press: (c: string) => bank.press(c, { startBeat: beat }) };
}
describe('playing it', () => {
  it('P held opens it, letting go closes it, without a jump on the way', () => {
    const d = desk(); d.step(30); expect(d.mixer.bar.t).toBe(0);
    let was = d.own.map(d.beam), worst = 0; const run = (n: number) => { for (let k = 0; k < n; k++) { d.step(); const now = d.own.map(d.beam); now.forEach((b, i) => (worst = Math.max(worst, angle(b, was[i])))); was = now; } };
    d.press('KeyP'); run(Math.round(MORPH * 30)); expect(d.mixer.bar.t).toBeGreaterThan(0.4); expect(d.mixer.bar.t).toBeLessThan(0.6);
    run(MORPH * 40); expect(d.mixer.bar.t).toBe(1);
    d.bank.release('KeyP'); run(MORPH * 25); d.press('KeyP'); run(20); d.bank.release('KeyP'); run(MORPH * 70); expect(d.mixer.bar.t).toBe(0);
    expect(worst).toBeLessThan(3.5);
  });
  it('is red closed and white open', () => {
    const d = desk(), o = d.own[0] * 3; d.step(60); expect(d.mixer.color[o]).toBeGreaterThan(d.mixer.color[o + 1] * 5);
    d.press('KeyP'); d.step(200); expect(d.mixer.color[o + 1]).toBeGreaterThan(0.95);
  });
  it('red and white never take turns more than three times a second, on any mix of keys', () => {
    for (const keys of [['KeyA'], ['Space'], ['KeyA', 'KeyS', 'KeyG'], ['KeyA', 'Space', 'KeyF']]) {
      const d = desk(); d.step(60); keys.forEach((k) => d.press(k)); const rises: number[] = []; let on = false;
      for (let k = 0; k < 300; k++) { d.step(); const w = d.mixer.bar.flash > 0.5; if (w && !on) rises.push(k * DT); on = w; }
      for (const r of rises) expect(rises.filter((q) => q >= r && q < r + 0.99).length, keys.join()).toBeLessThanOrEqual(MAX_FLASHES);
    }
  });
  it('each part can be switched off alone', () => {
    const lit = (g: string, d: ReturnType<typeof desk>) => d.mixer.lights.some((l) => l.group === g && d.mixer.level[l.index] > 0.05);
    for (const layer of works.layers!) { const d = desk(); d.mixer.muted = new Set(layer.groups); d.press('KeyO'); d.step(40); for (const g of ['bar', 'x', 'door', 'columns']) expect(lit(g, d), `${layer.id}: ${g}`).toBe(!layer.groups.includes(g)); }
  });
  it('every playable key does something here, within the light budget', () => {
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length); expect(items.filter((i) => isFixture(i.kind)).length).toBeLessThanOrEqual(254);
    for (const c of PLAY_KEYS) for (const l of defaultKeyMap()[c].layers) { const a = ANIM_BY_ID.get(l.anim)!; expect(items.some((i) => (a.sfx ? isSfx(i.kind) && i.kind === a.sfx : isFixture(i.kind) && a.kinds.includes(i.kind))), a.id).toBe(true); }
  });
  it('by itself it goes there and back in one loop, and hands over without a jump', () => {
    const b = { ...BAR, loop: 32 }, drive = new BarDrive(), q = { dt: DT, bpm: 120, speed: 1, safeStrobe: true, voices: [] }, seen: number[] = [];
    for (let beat = 0; beat <= 32; beat += DT * 2) { drive.update(b, { ...q, beat }); seen.push(drive.t); }
    expect(Math.max(...seen)).toBeGreaterThan(0.99); expect(seen.at(-1)).toBeLessThan(0.01);
    for (let i = 1; i < seen.length; i++) expect(Math.abs(seen[i] - seen[i - 1])).toBeLessThan(0.02);
  });
  it('leaves every other place as it was', () => { for (const v of Object.values(VENUES)) if (v.id !== 'works') { expect(v.rig.bar).toBeUndefined(); expect(v.rig.still).toBeUndefined(); for (const i of v.build().items) if (['beam', 'spot', 'wash'].includes(i.kind)) expect(i.s[0], `${v.id} ${i.id}`).toBe(1); } });
});
