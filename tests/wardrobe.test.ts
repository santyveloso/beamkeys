import { describe, expect, it } from 'vitest';
import {
  change,
  compatible,
  loadWardrobe,
  outfit,
  parts,
  presets,
  saveWardrobe,
  type Slot,
  styles,
  validLook,
  vibeAt,
} from '../src/core/wardrobe';
import { character } from '../src/render/character';
import { CROWD_POSES } from '../src/render/people';

describe('DJ wardrobe', () => {
  it('rejects conflicts in both directions', () => {
    const pick = (k: Slot, id: string) => parts[k].find((p) => p.id === id)!;
    expect(compatible(presets[2], 'hat', pick('hat', 'cap'))).toBe(false);
    const cap = change(presets[0], 'hat', pick('hat', 'cap'));
    expect(change(cap, 'hair', pick('hair', 'bun'))).toBe(cap);
    const harness = change(presets[1], 'top', pick('top', 'leather'));
    expect(compatible(harness, 'bag', pick('bag', 'waterpack'))).toBe(false);
    expect(compatible(harness, 'bag', pick('bag', 'sling'))).toBe(false);
  });
  it('repeats seats, varies outfits and shifts the mix by venue', () => {
    const looks = new Set<string>(), bodies = new Set<string>();
    let techno = 0, beach = 0;
    for (let n = 1; n <= 1000; n++) {
      const vibe = vibeAt('club', n), look = outfit(n, vibe);
      if (vibe === 'techno') techno++;
      if (vibeAt('lagoon', n) === 'beach') beach++;
      expect(validLook(look)).toBe(true);
      expect(outfit(n, vibe)).toEqual(look);
      looks.add(JSON.stringify(look));
      bodies.add(look.body);
    }
    expect(looks.size).toBeGreaterThan(990);
    expect(bodies.size).toBe(parts.body.length);
    expect(Math.min(techno, beach)).toBeGreaterThan(400);
  });
  it('round trips the active DJ and multiple saved looks, and handles broken storage', () => {
    let value = '';
    const storage = {
      getItem: () => value,
      setItem: (_: string, s: string) => {
        value = s;
      },
    };
    const data = { active: presets[1], saved: [...presets] };
    expect(saveWardrobe(data, storage)).toBe(true);
    expect(loadWardrobe(storage)).toEqual(data);
    value = JSON.stringify({ ...data, saved: [{ ...presets[2], hat: 'cap' }, presets[0]] });
    expect(loadWardrobe(storage).saved).toEqual([presets[0]]);
    value = '{';
    expect(loadWardrobe(storage).saved).toEqual([]);
    expect(saveWardrobe(data, {
      setItem: () => {
        throw Error();
      },
    })).toBe(false);
  });
  it('keeps both thighs under every shirt, including those covering the belt', () => {
    for (const top of parts.top) {
      const g = character(change(presets[2], 'top', top), 'idle', false);
      const vertices = g.getAttribute('position'), indices = g.index!.array;
      const sides = new Set<number>();
      for (let i = 0; i < indices.length; i += 3) {
        const a = indices[i], b = indices[i + 1], c = indices[i + 2];
        const heights = [vertices.getY(a), vertices.getY(b), vertices.getY(c)];
        if (Math.min(...heights) < .76 && Math.max(...heights) > .76) sides.add(Math.sign(vertices.getX(a)));
      }
      expect(sides.has(-1) && sides.has(1), top.id).toBe(true);
      g.dispose();
    }
  });
  it('builds finite geometry for each pose and role', () => {
    for (const [i, v] of styles.entries()) {
      const look = outfit(i, v, true);
      expect(validLook(look)).toBe(true);
      const g = character(look, CROWD_POSES[i] ?? 'dj', i >= 12);
      const count = g.getAttribute('position').count;
      expect(g.index!.array.every((k) => k < count)).toBe(true);
      for (const a of Object.values(g.attributes)) {
        expect(a.count).toBe(count);
        expect(a.array.every(Number.isFinite)).toBe(true);
      }
      g.dispose();
    }
  });
});
