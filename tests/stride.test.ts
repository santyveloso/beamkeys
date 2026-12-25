import { readFileSync } from 'node:fs';
import { beforeAll, expect, it, vi } from 'vitest';
import { cycle, even } from '../src/explore/folk';
import { outfit } from '../src/core/wardrobe';
import { guest, loadPeople, solve, still } from '../src/render/model';
beforeAll(async () => { vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync(`src/assets/people/${/(female|male|crowd)\.bin/.exec(url)![1]}.bin`))); await loadPeople(); });
it('a foot that carries stays where it was put', () => {
  for (const amount of [1, 0.6]) {
    const { actor, matrices } = guest(outfit(3, 'summer' as never), 'idle' as never)!, foot = actor.kit.bones.flatMap((b, i) => (/^foot/.test(b.name) ? [i] : [])), N = 200, step = cycle(amount) / N, tr: number[][][] = [];
    for (let i = 0; i <= N; i++) { const m = still(); m.amount = amount; m.phase = even((i / N) * Math.PI * 2); solve(actor, m, matrices); tr.push(foot.map((b) => { const h = actor.kit.bones[b].tail, e = matrices.subarray(b * 16, b * 16 + 16); return [e[1] * h[0] + e[5] * h[1] + e[9] * h[2] + e[13], e[2] * h[0] + e[6] * h[1] + e[10] * h[2] + e[14] + i * step]; })); }
    // The first foot carries from just after a quarter of the stride to just before three quarters, the other one half a stride later.
    for (const c of [0, 1]) {
      const held = Array.from({ length: Math.round(N * 0.42) }, (_, i) => tr[(Math.round(N * (0.29 + c * 0.5)) + i) % N][c]).map(([y, z], i, all) => [y, i && z < all[0][1] - 0.5 ? z + cycle(amount) : z]), z = held.map((p) => p[1]), y = held.map((p) => p[0]);
      expect(Math.max(...z) - Math.min(...z)).toBeLessThan(0.05); expect(Math.max(...y) - Math.min(...y)).toBeLessThan(0.02);
      expect(Math.max(...tr.map((q) => q[c][0]))).toBeGreaterThan(Math.max(...y) + 0.03); // and the other one is lifted
    }
  }
});
