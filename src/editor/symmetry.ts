/** Mirrored editing across the centre line of the stage. */
import type { Item } from '../core/types';

export const round = (v: number) => Math.round(v * 1000) / 1000;
/** The same item reflected across the centre line of the stage. */
export const mirrored = (i: Item): Item => ({ ...i, p: [round(-i.p[0]), i.p[1], i.p[2]], r: [i.r[0], round(-i.r[1]), round(-i.r[2])], ...(i.aim ? { aim: [round(-i.aim[0]), i.aim[1]] as [number, number] } : {}) });

/** The item standing at the mirror position, if the stage has one. */
export function partnerOf(items: readonly Item[], it: Item): Item | undefined {
  if (Math.abs(it.p[0]) < 0.05) return undefined;
  return items.find((o) => o.id !== it.id && o.kind === it.kind && Math.abs(o.p[0] + it.p[0]) < 0.06 && Math.abs(o.p[1] - it.p[1]) < 0.06 && Math.abs(o.p[2] - it.p[2]) < 0.06);
}
/** Changes the given items and, when symmetry is on, reflects the result onto their partners. */
export function applyWithSymmetry(items: Item[], ids: readonly string[], symmetry: boolean, change: (i: Item) => Item): Item[] {
  const next = new Map<string, Item>(), byId = new Map(items.map((i) => [i.id, i]));
  for (const id of [...ids].reverse()) {
    const it = byId.get(id);
    if (!it || next.has(id)) continue;
    const pal = symmetry ? partnerOf(items, it) : undefined, out = change(it);
    next.set(id, out);
    if (pal) { const m = mirrored(out); next.set(pal.id, { ...m, id: pal.id, group: pal.group, ...(pal.content !== undefined || m.content !== undefined ? { content: m.content } : {}) }); }
  }
  return items.map((i) => next.get(i.id) ?? i);
}

