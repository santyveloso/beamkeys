import { HOLES, LID } from '../stages/street';
import { HOUSE } from '../stages';
import { FLOOR } from '../stages/kit';
import type { Here, Left, Secret } from './index';
import { Echo, smoothstep } from './kit';
import type { Item } from '../core/types';

/** What is still going on under the cover. */
export function make(h: Here): Secret {
  const left = h.memory.get<Left | null>('left:well', null), codes = (left?.codes ?? []).filter((c) => /^Key[Q-ZA-L]$/.test(c) && !'GZXCVBNM'.includes(c.slice(3)));
  if (!codes.length) return {};
  const items = HOLES.map(([x, z], i): Item => ({ id: `h${i}`, kind: 'beam', group: 'altar', p: [LID[0] + x, 0.05, LID[1] + z], r: FLOOR, s: [1, 1, 1], aim: [((Math.atan2(x, z) * 180) / Math.PI + 360) % 360 - 180, 74] }));
  const echo = new Echo(h, items, { cx: LID[0], cy: 10, cz: LID[1], floor: 0, halfWidth: 0.7 }, codes); let up = 0;
  return {
    pose() {
      const { extra, rig } = h.show.engine, c = rig.camera.position, d = Math.hypot(c.x - LID[0], c.z - LID[1]);
      up = Math.min(1, up + h.dt / 6); echo.update(h, HOUSE.well);
      const m = echo.mixer, rise = smoothstep(0, 1, up); let r = 0, g = 0, b = 0;
      for (let i = 0; i < items.length; i++) {
        const l = m.level[i] ** 2 * rise, o = i * 3, k = 5200 * l, p = items[i].p, cp = Math.cos(m.pitch[i]), y = Math.max(0.35, Math.sin(m.pitch[i]));
        r += m.color[o] * l; g += m.color[o + 1] * l; b += m.color[o + 2] * l;
        if (l > 0.002) extra.beams.push([p[0], 0.02, p[2], Math.sin(m.yaw[i]) * cp, y, Math.cos(m.yaw[i]) * cp, m.color[o] * k, m.color[o + 1] * k, m.color[o + 2] * k, 0.0065, 0, 0.25]);
      }
      const q = 2.4 / items.length; extra.lamps.push({ x: LID[0], y: 0.5, z: LID[1], radius: 0.6, r: r * q * 6, g: g * q * 6, b: b * q * 6 });
      if (d < 5 && up === 1) h.memory.find('street');
    },
  };
}
