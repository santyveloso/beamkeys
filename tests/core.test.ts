import { Quality } from '../src/core/quality';
import { describe, expect, it } from 'vitest';
import { ANIMATIONS, ANIM_BY_ID, type AnimContext, type MoveOut } from '../src/core/animations';
import { BeatClock, TapTempo } from '../src/core/clock';
import { PLAY_KEYS, defaultKeyMap } from '../src/core/keymap';
import { MAX_PITCH_UP, MAX_YAW, Mixer, type MixInput } from '../src/core/mixer';
import { LoopPlayer, Recorder } from '../src/core/recorder';
import { FlashGovernor, MAX_FLASHES } from '../src/core/strobe';
import type { Item, Take } from '../src/core/types';
import { VoiceBank } from '../src/core/voices';

const DT = 1 / 60;
function rig(n = 16): Item[] {
  return Array.from({ length: n }, (_, i) => ({ id: `b${i}`, kind: 'beam' as const, p: [i * 2 - n + 1, 12, 0], r: [0, 0, 0], s: [1, 1, 1], group: 'ribs', aim: [0, -10] as [number, number] }));
}
function setup() {
  const keys = defaultKeyMap(), bank = new VoiceBank((c) => keys[c]), mixer = new Mixer(), clock = new BeatClock(120);
  mixer.setRig(rig(), { cx: 0, cy: 10, cz: 0, floor: 0, halfWidth: 16 });
  let time = 0;
  const step = (o: Partial<MixInput> = {}) => {
    time += DT;
    clock.advance(DT);
    bank.update(DT, clock.beat);
    mixer.update({ dt: DT, time, beat: clock.beat, bpm: clock.bpm, voices: bank.voices, ambience: 0, speed: 1, intensity: 1, blackout: false, safeStrobe: true, ...o });
  };
  return { keys, bank, mixer, clock, step, now: () => time };
}

describe('voices', () => {
  it('starts on the next frame and ends after the release', () => {
    const { bank, clock, step, mixer } = setup();
    step();
    const before = mixer.level[3];
    bank.press('KeyT', { startBeat: clock.beat });
    step();
    expect(mixer.level[3]).not.toBe(before);
    bank.release('KeyT');
    for (let i = 0; i < 90; i++) step();
    expect(bank.voices).toHaveLength(0);
  });
  it('plays six keys together and leaves none stuck', () => {
    const { bank, clock, step } = setup();
    const six = ['KeyQ', 'KeyE', 'KeyD', 'KeyG', 'KeyZ', 'KeyC'];
    six.forEach((c) => bank.press(c, { startBeat: clock.beat }));
    step();
    expect(six.every((c) => bank.isActive(c))).toBe(true);
    six.forEach((c) => bank.release(c));
    for (let i = 0; i < 90; i++) step();
    expect(bank.voices).toHaveLength(0);
  });
  it('latches with shift and unlatches on the next press', () => {
    const { bank, clock, step } = setup();
    bank.press('KeyQ', { startBeat: clock.beat, latch: true });
    bank.release('KeyQ');
    step();
    expect(bank.isActive('KeyQ')).toBe(true);
    bank.press('KeyQ', { startBeat: clock.beat, latch: true });
    expect(bank.isActive('KeyQ')).toBe(false);
  });
  it('releases everything when the window loses focus', () => {
    const { bank, clock } = setup();
    bank.press('KeyQ', { startBeat: clock.beat, latch: true });
    bank.press('KeyA', { startBeat: clock.beat });
    bank.releaseAll();
    expect(bank.isActive('KeyQ') || bank.isActive('KeyA')).toBe(false);
  });
  it('still plays a quantised tap that was let go early', () => {
    const { bank, clock, step } = setup();
    clock.beat = 0.5;
    bank.press('KeyF', { startBeat: clock.nextGrid('beat') });
    bank.release('KeyF');
    let peak = 0;
    for (let i = 0; i < 60; i++) { step(); peak = Math.max(peak, ...bank.voices.map((v) => v.env)); }
    expect(peak).toBeGreaterThan(0.9);
    expect(bank.voices).toHaveLength(0);
  });
});

describe('mixer', () => {
  it('keeps heads inside their mechanical limits with every movement held', () => {
    const { bank, clock, step, mixer } = setup();
    PLAY_KEYS.slice(0, 10).forEach((c) => bank.press(c, { startBeat: clock.beat }));
    for (let i = 0; i < 600; i++) {
      step();
      for (let k = 0; k < mixer.yaw.length; k++) {
        expect(Math.abs(mixer.yaw[k])).toBeLessThan(MAX_YAW + 0.15);
        expect(mixer.pitch[k]).toBeLessThan(MAX_PITCH_UP + 0.15);
      }
    }
  });
  it('adds two movements together', () => {
    const run = (codes: string[]) => {
      const { bank, clock, step, mixer } = setup();
      codes.forEach((c) => bank.press(c, { startBeat: clock.beat }));
      for (let i = 0; i < 50; i++) step();
      return [mixer.yaw[2], mixer.pitch[2]];
    };
    const both = run(['KeyY', 'KeyT']), fan = run(['KeyY']);
    expect(Math.abs(both[1] - fan[1])).toBeGreaterThan(0.05);
  });
  it('gives colour to the newest key that has one', () => {
    const { keys, bank, clock, step, mixer } = setup();
    keys.KeyQ.layers[0].color = '#ff0000';
    keys.KeyT.layers[0].color = '#0000ff';
    bank.press('KeyQ', { startBeat: clock.beat });
    bank.press('KeyT', { startBeat: clock.beat });
    for (let i = 0; i < 60; i++) step();
    expect(mixer.color[2]).toBeGreaterThan(0.95);
    expect(mixer.color[0]).toBeLessThan(0.05);
  });
  it('lets blackout beat everything', () => {
    const { bank, clock, step, mixer } = setup();
    ['KeyQ', 'KeyL', 'KeyA'].forEach((c) => bank.press(c, { startBeat: clock.beat }));
    step({ blackout: true });
    expect(Math.max(...mixer.level)).toBe(0);
  });
});

describe('strobe safety', () => {
  /** Independent count of flashes: a rise and a fall of at least 10%. */
  const worstSecond = (levels: number[]) => {
    const rises: number[] = [];
    let ext = levels[0], up = false;
    levels.forEach((v, i) => {
      if (!up) { ext = Math.min(ext, v); if (v >= ext + 0.1) { up = true; ext = v; rises.push(i * DT); } }
      else { ext = Math.max(ext, v); if (v <= ext - 0.1) { up = false; ext = v; } }
    });
    return Math.max(0, ...rises.map((r) => rises.filter((x) => x >= r && x < r + 1 - 1e-6).length));
  };
  it('limits any input to three flashes a second', () => {
    const g = new FlashGovernor(), out: number[] = [];
    for (let i = 0; i < 1200; i++) out.push(g.limit(Math.floor(i / 2) % 2, i * DT));
    expect(worstSecond(out)).toBeLessThanOrEqual(MAX_FLASHES);
    expect(Math.max(...out)).toBe(1);
  });
  it('holds for the sum of all flashing keys while they are being mashed', () => {
    const { bank, clock, step, mixer } = setup(), out: number[] = [];
    const mash = ['KeyA', 'KeyS', 'KeyF', 'KeyL', 'KeyJ', 'KeyD'];
    for (let i = 0; i < 1200; i++) {
      const c = mash[i % mash.length];
      if (i % 5 === 0) bank.press(c, { startBeat: clock.beat });
      if (i % 5 === 3) bank.release(mash[(i - 3) % mash.length]);
      step();
      out.push(mixer.total);
    }
    expect(worstSecond(out)).toBeLessThanOrEqual(MAX_FLASHES);
  });
  it('can flash faster only when the user turns the limit off', () => {
    const { bank, clock, step, mixer } = setup(), out: number[] = [];
    bank.press('KeyA', { startBeat: clock.beat });
    for (let i = 0; i < 300; i++) { step({ safeStrobe: false }); out.push(mixer.total); }
    expect(worstSecond(out)).toBeGreaterThan(MAX_FLASHES);
  });
});

describe('animations', () => {
  it('has a real animation behind every playable key', () => {
    const map = defaultKeyMap();
    for (const c of PLAY_KEYS) expect(ANIM_BY_ID.has(map[c].layers[0].anim)).toBe(true);
    expect(new Set(PLAY_KEYS.map((c) => map[c].layers[0].anim)).size).toBe(PLAY_KEYS.length);
  });
  it('gives every movement a clearly different path', () => {
    const mixer = new Mixer();
    mixer.setRig(rig(), { cx: 0, cy: 10, cz: 0, floor: 0, halfWidth: 16 });
    const moves = ANIMATIONS.filter((a) => a.move);
    const path = (id: string) => {
      const a = ANIM_BY_ID.get(id)!, pts: number[] = [];
      for (let k = 0; k < 24; k++) for (const light of mixer.lights) {
        const o: MoveOut = { yaw: 0, pitch: 0, level: 1 };
        const c: AnimContext = { light, rig: mixer.rig, cycle: k / 24, beats: k / 24 / a.rate, size: 1, seed: 1 };
        a.move!(c, o);
        pts.push(o.yaw, o.pitch);
      }
      return pts;
    };
    for (const a of moves) for (const b of moves) if (a.id < b.id) {
      const pa = path(a.id), pb = path(b.id);
      expect(Math.sqrt(pa.reduce((s, v, i) => s + (v - pb[i]) ** 2, 0) / pa.length), `${a.id} vs ${b.id}`).toBeGreaterThan(0.15);
    }
  });
});

describe('clock and recording', () => {
  it('finds the tempo from taps and forgets after a pause', () => {
    const t = new TapTempo();
    [0, 0.5, 1, 1.5].forEach((s) => t.tap(s));
    expect(t.tap(2)).toBe(120);
    expect(t.tap(10)).toBeNull();
  });
  it('quantises to the next beat but forgives a slightly late press', () => {
    const c = new BeatClock();
    expect(c.nextGrid('beat', 3.4)).toBe(4);
    expect(c.nextGrid('beat', 4.05)).toBe(4.05);
    expect(c.nextGrid('bar', 5)).toBe(8);
  });
  it('closes loops on whole bars and releases held keys', () => {
    const r = new Recorder();
    r.start(10);
    r.add('KeyQ', true, 11);
    r.add('KeyQ', false, 12);
    r.add('KeyA', true, 13);
    const take = r.stop(17.6, 't', 'Take 1')!;
    expect(take.length).toBe(8);
    expect(take.events.filter((e) => e.down).length).toBe(take.events.filter((e) => !e.down).length);
  });
  it('replays every event exactly once per loop, whatever the frame rate', () => {
    const take: Take = { id: 't', name: '', length: 4, muted: false, events: [{ at: 0, code: 'KeyQ', down: true }, { at: 3.99, code: 'KeyQ', down: false }] };
    for (const step of [0.013, 0.4, 5.3]) {
      const p = new LoopPlayer();
      let n = 0;
      for (let b = 0; b < 40 - 1e-9; b += step) p.advance([take], b, Math.min(40, b + step), () => n++);
      expect(n).toBe(20);
    }
  });
});

describe('quality', () => {
  const FULL = 2560 * 1440, run = (q: Quality, s: number, dt: number) => { for (let t = 0; t < s; t += dt) q.update(dt); };
  it('ignores single hiccups', () => { const q = new Quality(FULL); for (let i = 0; i < 20; i++) { run(q, 1.2, 1 / 60); q.update(0.3); } expect(q.pixels).toBe(FULL); });
  it('drops quickly when frames keep missing and comes back when it is calm', () => {
    const q = new Quality(FULL); run(q, 0.6, 1 / 30); expect(q.pixels).toBeLessThan(FULL);
    run(q, 60, 1 / 60); expect(q.pixels).toBe(FULL);
  });
  it('does not judge a venue while it loads', () => { const q = new Quality(FULL); q.pause(2.5); run(q, 2.4, 1 / 20); run(q, 5, 1 / 60); expect(q.pixels).toBe(FULL); });
  it('waits longer after going back up too early', () => {
    const q = new Quality(FULL), ups: number[] = []; let t = 0, was = q.pixels;
    // This computer only keeps up below 80% of the pixels.
    for (; t < 120; t += 1 / 60) { q.update(q.pixels > FULL * 0.85 ? 1 / 30 : 1 / 60); if (q.pixels > was) ups.push(t); was = q.pixels; }
    expect(ups.length).toBeGreaterThan(1); expect(ups.length).toBeLessThan(6);
  });
  it('gives the pixels back when fewer do not help', () => { const q = new Quality(FULL); run(q, 20, 1 / 30); expect(q.pixels).toBe(FULL); });

  // A pretend computer: 10 ms whatever the size, the rest by the pixels really drawn, shown at the next refresh of a 60 Hz display.
  const FLOOR = 1280 * 720;
  const computer = (canvas: number, atFull: number, seconds: number, fixed = 0.01) => {
    const q = new Quality(FULL); q.fit(canvas);
    const top = Math.min(canvas, FULL), cost = (px: number) => Math.max(1, Math.ceil((fixed + ((atFull - fixed) * px) / top) * 60)) / 60;
    let t = 0, frames = 0, floorAt = Infinity, least = top;
    while (t < seconds) { const dt = cost(q.pixels); t += dt; frames++; q.update(dt); least = Math.min(least, q.pixels); if (q.pixels === FLOOR) floorAt = Math.min(floorAt, t); }
    return { q, fps: frames / seconds, best: 1 / cost(FLOOR), floorAt, least };
  };
  it.each([['Retina', 1440 * 900 * 4], ['1080p', 1920 * 1080], ['1366x768', 1366 * 768], ['phone', 390 * 844 * 9]])('goes straight to the smallest size on a very slow computer, and stays: %s', (_, canvas) => {
    for (const ms of [250, 410, 900]) { const r = computer(canvas, ms / 1000, 180); expect(r.floorAt).toBeLessThan(6.5); expect(r.q.pixels).toBe(FLOOR); expect(r.fps).toBeGreaterThan(r.best * 0.9); }
  });
  it('does not go lower than needed when it is only a little late', () => {
    // On time from 74% of the pixels down.
    const r = computer(FULL, 0.019, 60); expect(r.least).toBeCloseTo(FULL * 0.64, -1);
  });
  it('starts from the canvas when it is smaller than the most allowed', () => {
    const q = new Quality(FULL), canvas = 1920 * 1080; q.fit(canvas); expect(q.pixels).toBe(canvas);
    run(q, 0.42, 1 / 30); expect(q.pixels).toBeCloseTo(canvas * 0.8, 0);
    q.fit(FULL * 2); expect(q.pixels).toBeCloseTo(canvas * 0.8, 0); run(q, 60, 1 / 60); expect(q.pixels).toBe(FULL);
  });
  it('leaves a canvas below the smallest size alone', () => { const q = new Quality(FULL); q.fit(800 * 600); run(q, 30, 0.4); expect(q.pixels).toBe(800 * 600); });
  it('ignores one very long gap, and does not count it as the wait after loading', () => {
    const q = new Quality(FULL); q.update(20); run(q, 5, 1 / 60); expect(q.pixels).toBe(FULL);
    q.pause(2.5); q.update(4); run(q, 1.9, 1 / 20); run(q, 5, 1 / 60); expect(q.pixels).toBe(FULL);
  });
  it('gives the pixels back when a slow processor is the problem', () => { for (const s of [0.05, 0.12, 0.4]) { const r = computer(FULL, s, 30, s - 0.001); expect(r.q.pixels).toBe(FULL); } });
  it('remembers how slow the full size was when the slowness came suddenly', () => {
    const q = new Quality(FULL); run(q, 3, 1 / 60); for (let t = 0; t < 40;) { const dt = q.pixels > FULL / 2 ? 0.1 : 1 / 30; t += dt; q.update(dt); } expect(q.pixels).toBe(FLOOR);
  });
});
