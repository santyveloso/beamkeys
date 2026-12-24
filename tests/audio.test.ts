import { expect, it, vi } from 'vitest';
import { Sound, attenuation, environment, joinLoop } from '../src/audio/sound';
import { VENUES } from '../src/stages';

it('does not open a device or fetch clips until enabled', () => {
  const request = vi.fn(), context = vi.fn();
  vi.stubGlobal('fetch', request);
  vi.stubGlobal('AudioContext', context);
  try {
    const sound = new Sound();
    sound.update(VENUES.street, { active: true, x: 0, z: 0, yaw: 0 }, 1);
    sound.step();
    sound.play('flame', 1, 2);
    sound.react(true);
    sound.tick(true);
    sound.disable();
    expect(context).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
  } finally { vi.unstubAllGlobals(); }
});

it('matches interiors, outdoor venues and landscapes', () => {
  expect([VENUES.cellar, VENUES.street, VENUES.cafe, VENUES.festival, VENUES.champagne, VENUES.wave, VENUES.lagoon]
    .map(environment)).toEqual(['club', 'rua', 'cafe', 'festival', 'sea', 'desert', 'lagoon']);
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
