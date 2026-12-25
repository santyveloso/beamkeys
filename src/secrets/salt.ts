import { HALF, foot, wallSolids } from '../stages/salt';
import type { Here, Secret } from './index';
import { Drone, Replay, record, smoothstep } from './kit';

const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
/** Seconds after a blackout in which you can still stand up. */
const STAND = 25;
/** The same key on the other side of the glass. */
export function across(code: string): string {
  const c = code.startsWith('Key') ? code.slice(3) : '', row = ROWS.find((r) => c && r.includes(c));
  return row ? 'Key' + row[row.length - 1 - row.indexOf(c)] : code;
}

export function make(h: Here): Secret {
  const w = h.walker, { engine } = h.show, drone = new Drone(h.sound, [1, 1.335, 2.004], 'sine');
  /** You are inside. */
  let through = false, open = false, near = 0, since = 99, stay = false, on = false;
  const alone = new Replay('loop:glass');
  const glass = (x: number) => foot(Math.max(-1, Math.min(1, x / HALF)))[1];
  const doors = (on: boolean) => {
    if (!w || open === on) return; open = on;
    w.solid = on ? w.solid.filter((o) => !wallSolids.includes(o)) : [...w.solid, ...wallSolids.filter((o) => !w.solid.includes(o))];
    if (h.show.engine.venue.walk) { const b = h.show.engine.venue.walk; w.bounds = on ? [b[0], -14.5, b[2], b[3]] : b; }
  };
  const air = engine.shared.uHaze.value as number;
  const turn = (on: boolean) => { through = on; engine.shared.uHaze.value = on ? Math.max(0.05, air * 6) : air; engine.mirrored = on; if (w) w.mirrored = on; };
  return {
    code: (c) => (through ? across(c) : c),
    play() {
      // Whoever stands up soon after a blackout finds this side still dark; the glass goes on.
      since = h.show.isBlackout ? 0 : h.idle > 0 || h.walking ? since + h.dt : 99;
      if (h.walking && !on) stay = since < STAND; else if (!h.walking) stay = false;
      on = h.walking;
      const dark = h.show.isBlackout || stay;
      // With nobody at the keys it repeats what you played last.
      if ((dark || through) && h.idle > 0.8) { if (!alone.on) alone.start(h, record(h.show.doc.takes, h.played, h.show.clock.beat)); } else alone.stop(h);
      alone.play(h);
      h.show.playsOn = dark || through;
      engine.mirrorShow = through ? (dark ? 1 : 2) : dark ? 1 : 0;
      if (!w) return;
      if (h.walking && w.solid.length) {
        doors(dark || through);
        const d = w.z - glass(w.x); near = Math.abs(w.x) < HALF ? smoothstep(5, 0.6, d) : 0;
        if (open && Math.abs(w.x) < HALF - 0.4 && d < 0.42) {
          // One step: the same spot seen from behind the glass.
          w.yaw = Math.PI - w.yaw; w.z = glass(w.x) + 0.5; (w as unknown as { vz: number }).vz *= -1;
          turn(!through); stay = false; since = 99; if (through) h.memory.find('salt'); else { h.show.playsOn = h.show.isBlackout; }
        } else if (open && d < 0.3) w.z = Math.max(w.z, glass(w.x) + 0.3);
      } else { doors(false); near = 0; }
      drone.set(open ? 0.02 + 0.14 * near : 0, 82 + 28 * near, 300 + 900 * near);
    },
    leave() { turn(false); },
    dispose() { alone.stop(h); turn(false); doors(false); engine.mirrorShow = 0; h.show.playsOn = false; drone.stop(); },
  };
}
