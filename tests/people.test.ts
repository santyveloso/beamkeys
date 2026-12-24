import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadWardrobe, outfit, parts, presets, slots, styles, validLook } from '../src/core/wardrobe';
import { dance, suit } from '../src/render/crowd';
import { actor, bend, guest, loadPeople, person, silhouettes, solve, still } from '../src/render/model';
import { CROWD_POSES } from '../src/render/people';

const file = (n: string) => `src/assets/people/${n}.bin`;
beforeAll(async () => {
  vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync(file(/(female|male|crowd)\.bin/.exec(url)![1]))));
  await loadPeople();
});

describe('modelled people', () => {
  it('has a model for every piece in the wardrobe, on both bodies', () => {
    for (const sex of ['female', 'male']) {
      const raw = gunzipSync(readFileSync(file(sex))), head = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + raw.readUInt32LE(0)))) as { pieces: { slot: string; name: string }[] };
      const have = new Set(head.pieces.map((p) => p.slot + '/' + p.name));
      const missing = (['hair', 'beard', 'top', 'bottom', 'shoes', 'hat', 'eyes', 'bag', 'jewel', 'hand', 'ears', 'glitter'] as const).flatMap((k) => parts[k].filter((p) => p.id !== 'none' && !have.has(k + '/' + p.id)).map((p) => k + '/' + p.id));
      expect(missing).toEqual([]);
    }
  });
  it('stays under five megabytes', () => {
    expect(['female', 'male', 'crowd'].reduce((n, f) => n + statSync(file(f)).size, 0)).toBeLessThan(5e6);
  });
  it('dresses anybody, with no broken points', () => {
    for (let n = 0; n < 40; n++) {
      const g = person(outfit(n, styles[n % styles.length]), CROWD_POSES[n % 12], false)!, p = g.getAttribute('position').array, i = g.index!.array;
      expect(p.every(Number.isFinite)).toBe(true);
      expect(Math.max(...i)).toBeLessThan(p.length / 3);
      g.computeBoundingBox();
      expect(g.boundingBox!.min.y).toBeGreaterThan(-0.06);
      expect(g.boundingBox!.max.y).toBeLessThan(CROWD_POSES[n % 12] === 'idle' ? 2.3 : 3.4);
    }
  });
  it('still opens looks saved before the models existed', () => {
    const old = JSON.stringify({ active: presets[2], saved: presets }), w = loadWardrobe({ getItem: () => old });
    expect(w.saved.length).toBe(presets.length);
    for (const l of [w.active, ...w.saved]) expect(person(l, 'dj', true)!.index!.count).toBeGreaterThan(30000);
  });
  it('walks: the legs of a reflection swing in turn', () => {
    const g = person(presets[1], 'idle', false)!, p = g.getAttribute('position').array, feet = () => {
      const z = [0, 0], n = [0, 0];
      for (let i = 0; i < p.length; i += 3) if (p[i + 1] < 0.09) { const s = p[i] > 0 ? 0 : 1; z[s] += p[i + 2]; n[s]++; }
      return z[0] / n[0] - z[1] / n[1];
    };
    expect(Math.abs(feet())).toBeLessThan(0.05);
    bend(g, 'idle', { phase: Math.PI / 2, amount: 1 });
    const one = feet();
    bend(g, 'idle', { phase: -Math.PI / 2, amount: 1 });
    expect(Math.abs(one)).toBeGreaterThan(0.25);
    expect(Math.sign(feet())).toBe(-Math.sign(one));
  });
  it('dances with planted feet: only a jump leaves the floor', () => {
    const kit = person(presets[0], 'idle', false)!.userData.figure.kit, a = actor(kit, presets[0], 'idle'), out = new Float32Array(32 * 16), m = still();
    for (let t = 0; t < 6; t += 0.05) for (const s of [0.1, 0.45, 0.9]) {
      dance(m, 1, s, t, t * 2, 0.6);
      solve(a, m, out);
      for (const f of a.sides) {
        const h = a.heads[f.foot], j = f.foot * 16, y = out[j + 1] * h.x + out[j + 5] * h.y + out[j + 9] * h.z + out[j + 13], x = out[j] * h.x + out[j + 4] * h.y + out[j + 8] * h.z + out[j + 12];
        expect(Math.abs(y - h.y - m.rise)).toBeLessThan(0.03);
        expect(Math.abs(x - h.x)).toBeLessThan(0.03);
      }
    }
  });
  it('has figures for the back of the crowd, no heavier than before', () => {
    const f = silhouettes(CROWD_POSES)!;
    expect(f.length).toBe(CROWD_POSES.length);
    for (const l of f) expect(l.map((g, i) => g.index!.count / 3 <= [1700, 640, 320][i])).toEqual([true, true, true]);
  });
  it('gives nearby guests a skeleton for the graphics card', () => {
    const g = guest(presets[2], 'oneArm')!;
    expect(g.geometry.getAttribute('aBone').array.every((b) => b < 23)).toBe(true);
    const w = g.geometry.getAttribute('aWeight').array;
    for (let i = 0; i < w.length; i += 4) expect(w[i] + w[i + 1] + w[i + 2] + w[i + 3]).toBeCloseTo(1, 2);
  });
});
it('dresses the crowd like its figures without breaking the rules of the wardrobe', () => {
  const tops = new Set<string>(), looks = new Set<string>();
  for (let n = 0; n < 1500; n++) {
    const l = suit(outfit(n, styles[n % 11]), n % 12, n);
    expect(validLook(l), JSON.stringify(l)).toBe(true);
    tops.add(l.top); looks.add(slots.map((k) => l[k]).join());
  }
  expect(tops.size).toBeGreaterThan(7);
  expect(looks.size).toBeGreaterThan(1200);
});
