import { expect, it } from 'vitest';
import { DAM, fallTime, landing, onDam, radiusAt } from '../src/render/falls';
import { VENUES } from '../src/stages';

it('water falls as water does, and lands in the pool between the dam and the stage', () => {
  expect(fallTime(DAM.lip)).toBeCloseTo(5.53, 2);
  for (let i = 0; i < DAM.falls; i++) {
    const [x, , z] = landing(i), foot = onDam(((i - 5.5) * DAM.step), 0);
    expect(z).toBeGreaterThan(foot[2] + 8); // clear of the wall, which leans out towards its foot
    expect(z < -101 || Math.abs(x) > 70).toBe(true); // and never on the stage
  }
  expect(radiusAt(DAM.h)).toBe(DAM.r);
});
it('every seat on the spillway is higher than the one in front', () => {
  const steps = VENUES.dam.solid!.filter((o) => o.hx > 50).map((o) => o.top);
  for (let i = 1; i < steps.length; i++) { expect(steps[i]).toBeGreaterThan(steps[i - 1]); expect(steps[i] - steps[i - 1]).toBeLessThan(0.55); }
});
