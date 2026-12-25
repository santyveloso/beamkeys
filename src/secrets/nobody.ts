import { PLAY_KEYS } from '../core/keymap';
import type { Here, WorldSecret } from './index';
import { clamp } from './kit';

/** How your hands move: every press with the time since the last one and how long it was held. */
export interface Stroke { code: string; gap: number; hold: number }
export interface Habits { strokes: Stroke[]; slip: [string, string] | null }
const KEEP = 220, WAIT = 300, HINT = 150;
/** The eight strokes you repeat the most: the run of keys that comes back most often, at the pace you played it. */
export function phrase(strokes: readonly Stroke[], seed = 0): Stroke[] {
  if (strokes.length < 6) return strokes.map((s) => ({ ...s })); const score = new Map<string, number>(), one = new Map<string, number>(); strokes.forEach((s, i) => { one.set(s.code, (one.get(s.code) ?? 0) + 1); if (i) { const k = strokes[i - 1].code + s.code; score.set(k, (score.get(k) ?? 0) + 1); } });
  let best = -1, at = 0; for (let i = 0; i + 8 <= strokes.length || i === 0; i++) { let s = 0; for (let k = i; k < Math.min(i + 8, strokes.length); k++) s += one.get(strokes[k].code)! + (k > i ? 3 * score.get(strokes[k - 1].code + strokes[k].code)! : 0) - (strokes[k].gap > 6 ? 8 : 0); s += (((i * 37 + seed * 61) % 17) / 17) * 6; if (s > best) { best = s; at = i; } }
  return strokes.slice(at, at + 8).map((s, i) => ({ code: s.code, gap: i ? clamp(s.gap, 0.12, 2.4) : 0, hold: clamp(s.hold, 0.12, 3.2) }));
}
/** A slip: a key hit for an instant and at once its neighbour, held. */
export function slipOf(a: Stroke, b: Stroke): [string, string] | null {
  if (a.hold > 0.16 || b.gap > 0.4 || b.hold < 0.25) return null; for (const n of [1, 9, 10]) if (Math.abs(PLAY_KEYS.indexOf(a.code) - PLAY_KEYS.indexOf(b.code)) === n) return [a.code, b.code]; return null;
}

export function make(h: Here): WorldSecret {
  const mine: Habits = h.memory.get<Habits>('habits', { strokes: [], slip: null }), down = new Map<string, number>(), held: { code: string; until: number }[] = []; if (!Array.isArray(mine.strokes)) mine.strokes = [];
  let last = -9, on = false, line: { at: number; code: string; hold: number }[] = [], next = 0, round = 0, hinted = false, wrong = false;
  const free = () => !h.show.atlas && !h.walking && !h.show.isBlackout && !h.show.doc.takes.some((t) => !t.muted);
  const press = (code: string, hold: number) => { if (h.show.down(code, false, 'nobody')) held.push({ code, until: h.time + hold }); };
  const compose = () => {
    const p = phrase(mine.strokes, round); let t = h.time + (round ? 2.2 : 0.4), again = round ? 2 : 1; line = []; wrong = false;
    // The first keys come slowly, like somebody trying the door.
    for (let r = 0; r < again; r++) { p.forEach((s, i) => { t += (r || i ? Math.max(s.gap, 0.12) : 0) * (round ? 1 : 1.8 - i * 0.1) + (r && !i ? 0.6 : 0); if (mine.slip && round && !wrong && s.code === mine.slip[1]) { wrong = true; line.push({ at: t, code: mine.slip[0], hold: 0.09 }); t += 0.24; } line.push({ at: t, code: s.code, hold: s.hold }); }); }
    // A mistake of yours belongs in it, even when this phrase has no place for it.
    if (mine.slip && round === 1 && !wrong) { const l = line[line.length - 1]; line.push({ at: l.at + 0.8, code: mine.slip[0], hold: 0.09 }, { at: l.at + 1.04, code: mine.slip[1], hold: 0.9 }); }
    next = 0; round++;
  };
  return {
    key(code, isDown) {
      if (!PLAY_KEYS.includes(code)) { if (isDown) { on = false; hinted = false; } return; }
      if (isDown) {
        // You are back: it takes its hands away and leaves you the rest of the phrase.
        if (on) { on = false; line = []; for (const x of held) x.until = Math.min(x.until, h.time + 0.35); } hinted = false; round = 0; down.set(code, h.time); return;
      }
      const t = down.get(code); if (t === undefined) return; down.delete(code); const s: Stroke = { code, gap: Math.round(Math.max(0, t - last) * 100) / 100, hold: Math.round((h.time - t) * 100) / 100 }, before = mine.strokes.at(-1); last = t; if (before) mine.slip = slipOf(before, s) ?? mine.slip; mine.strokes.push(s); if (mine.strokes.length > KEEP) mine.strokes.splice(0, mine.strokes.length - KEEP); h.memory.set('habits', mine);
    },
    leave() { on = false; line = []; held.length = 0; },
    play() {
      for (let i = held.length - 1; i >= 0; i--) if (held[i].until <= h.time) { const { code } = held[i]; held.splice(i, 1); if (!held.some((x) => x.code === code)) h.show.up(code, 'nobody'); }
      if (h.idle < HINT || mine.strokes.length < 4) return; if (!free()) { if (on) { on = false; line = []; } h.idle = Math.min(h.idle, HINT); return; }
      if (!hinted) { hinted = true; press(mine.strokes.at(-1)!.code, 0.14); }
      if (h.idle < WAIT) return; if (!on) { on = true; round = 0; compose(); h.memory.find('nobody'); }
      while (next < line.length && line[next].at <= h.time) { press(line[next].code, line[next].hold); next++; }
      if (next >= line.length && !held.length) compose();
    },
  };
}
