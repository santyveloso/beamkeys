import { expect, it, vi } from 'vitest';
import { CableSpeed, motorLevel } from '../src/audio/cables';
import { Sound, attenuation, environment, joinLoop } from '../src/audio/sound';
import { VENUES } from '../src/stages';

it('does not open a device or fetch clips until enabled', () => {
  const request = vi.fn(), context = vi.fn();
  vi.stubGlobal('fetch', request);
  vi.stubGlobal('AudioContext', context);
  try {
    const sound = new Sound();
    sound.update(VENUES.street, { active: true, x: 0, z: 0, yaw: 0 }, 1);
    sound.step('street');
    const rig = new Float64Array(4);
    sound.cables(rig, 0.1);
    sound.cables(rig.fill(1), 0.1);
    sound.play('flame', 1, 2);
    sound.react(true);
    sound.tick(true);
    sound.disable();
    expect(context).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
  } finally { vi.unstubAllGlobals(); }
});

it('matches interiors, outdoor venues and landscapes', () => {
  expect([VENUES.cellar, VENUES.street, VENUES.cafe, VENUES.festival, VENUES.champagne, VENUES.wave, VENUES.lagoon, VENUES.bando, VENUES.dam]
    .map(environment)).toEqual(['club', 'rua', 'cafe', 'festival', 'sea', 'sea', 'desert', 'lagoon', 'sea']);
  expect(attenuation(0)).toBe(1);
  expect(attenuation(50)).toBeLessThan(attenuation(10));
});

it('wraps each channel onto consecutive samples after the overlapping intro', () => {
  const channels = [Float32Array.from({ length: 64 }, (_, i) => i), Float32Array.from({ length: 64 }, (_, i) => -i)];
  const start = joinLoop({ length: 64, sampleRate: 8, numberOfChannels: 2, getChannelData: (i: number) => channels[i] } as AudioBuffer);
  expect(start).toBe(2);
  for (const data of channels) {
    expect(data[48]).toBe(3 * data[16]);
    expect(Math.abs(data[63] - data[16])).toBe(1);
  }
});

it('measures simultaneous winding and unwinding, independent of frame time', () => {
  const meter = new CableSpeed(), rig = new Float64Array([10, 10, 10, 10]);
  expect(meter.measure(rig, 0.1)).toBe(0);
  rig.set([10.1, 9.9, 10.1, 9.9]);
  const slow = meter.measure(rig, 0.1);
  expect(slow).toBeCloseTo(1);
  rig.set([10.15, 9.85, 10.15, 9.85]);
  expect(meter.measure(rig, 0.05)).toBeCloseTo(slow);
  rig.fill(10);
  expect(motorLevel(meter.measure(rig, 0.05))).toBeGreaterThan(motorLevel(slow));
  expect(motorLevel(meter.measure(rig, 0.05))).toBe(0);
  expect(meter.measure(undefined, 0.05)).toBe(0);
  expect(meter.measure(rig.fill(8), 0.05)).toBe(0);
  expect(meter.measure(new Float64Array(4), 0.05)).toBe(0);
});

it('is heard at the speeds the heavy block really reaches', () => {
  expect(motorLevel(0.5)).toBeGreaterThan(0.4);
  expect(motorLevel(0.1)).toBeGreaterThan(0.1);
  expect(motorLevel(0.1)).toBeLessThan(0.2);
  expect(motorLevel(0.015)).toBe(0);
});

it('gives the shaft, freezer, woodland, arena, warehouse and canyon distinct ambience', () => {
  expect([VENUES.well, VENUES.shards, VENUES.paperbark, VENUES.arena, VENUES.warehouse, VENUES.wicker]
    .map(environment)).toEqual(['shaft', 'ice', 'forest', 'arena', 'pier', 'canyon']);
});
