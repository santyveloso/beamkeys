import { describe, expect, it } from 'vitest';
import { body, Toys } from '../src/explore/toys';
import { DOORS } from '../src/stages/doors';
import { HOUSE_DOORS, ISLES, PIER, SEA, land, town, toys } from '../src/stages/town';

const solid = town.solid!, bounds = town.bounds;
/** Walks a list of points like a player would, and gives back where it got to. */
const walk = (pts: [number, number][]) => { const t = new Toys(toys.ground), b = body(...pts[0]); b.y = 0.5; b.down = false; let wet = 0; for (const [x, z] of pts.slice(1)) for (let i = 0; i < 400; i++) { const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz); if (d < 0.5) break; t.move(b, solid, bounds, (dx / d) * 4, (dz / d) * 4, 1 / 60); if (b.wet) wet++; } return { b, wet }; };

describe('the festival isles', () => {
  it('has level, dry ground in the middle of each island', () => { for (const i of ISLES) expect(land(i.x, i.z)).toBeGreaterThan(-0.4); expect(land(0, 45)).toBeLessThan(SEA - 1.5); });
  it('can be walked along every stretch of the pier, both ways, with dry feet', () => {
    for (let run = 0; run < 8; run++) for (const back of [false, true]) { const pts = PIER.filter((p) => p.run === run).map((p) => [p.x, p.z] as [number, number]); if (back) pts.reverse(); const { b, wet } = walk(pts), end = pts[pts.length - 1]; expect(Math.hypot(b.x - end[0], b.z - end[1]), `stretch ${run}${back ? ' back' : ''}`).toBeLessThan(1); expect(wet, `stretch ${run}`).toBe(0); }
  });
  it('joins each stretch of the pier to dry land', () => { for (let run = 0; run < 8; run++) { const r = PIER.filter((p) => p.run === run); for (const p of [r[0], r[r.length - 1]]) expect(land(p.x, p.z), `stretch ${run} at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`).toBeGreaterThan(-0.5); } });
  it('puts every door on dry ground with room in front', () => { for (const d of DOORS.town) { const n = (d.n * Math.PI) / 180, x = d.x + Math.sin(n) * 2, z = d.z + Math.cos(n) * 2, { b } = walk([[x, z], [d.x + Math.sin(n) * 1, d.z + Math.cos(n) * 1]]); expect(b.y, d.to).toBeGreaterThan(-0.6); expect(Math.hypot(b.x - d.x, b.z - d.z), d.to).toBeLessThan(1.7); } });
  it('has the doors of the houses where the houses are', () => { for (const h of HOUSE_DOORS) { const d = DOORS.town.find((q) => q.to === h.to)!; expect(Math.hypot(d.x - h.x, d.z - h.z), h.to).toBeLessThan(0.1); } });
  it('keeps its boats afloat, and lets them out under the pier', () => { const t = new Toys(toys.ground); t.boats.forEach((q, i) => { const x = q.x, z = q.z, b = body(x, z); b.y = -2; expect(land(x, z), `boat ${i}`).toBeLessThan(SEA - 0.5); t.use(b, solid); let far = 0; for (let k = 0; k < 240; k++) { t.move(b, solid, bounds, 0, 0, 1 / 60, 0, 1); far = Math.max(far, Math.hypot(q.x - x, q.z - z)); } expect(far, `boat ${i}`).toBeGreaterThan(8); t.use(b, solid); }); });
});
