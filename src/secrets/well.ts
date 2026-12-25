import type { Here, Secret } from './index';
import { clamp, pluck, smoothstep } from './kit';

/** Seconds from your last key until the answer. */
export const WAIT = 8;
const TOP = 51, CLIMB = 2.7, ROUNDS = 5;
export interface Note { at: number; long: number }
/** Presses as a rhythm that starts at zero. */
export const rhythm = (p: readonly { time: number; up: number | null }[]): Note[] => p.map((q) => ({ at: q.time - p[0].time, long: clamp((q.up ?? q.time + 0.3) - q.time, 0.12, 1.6) }));
/** The same rhythm, played by a person: every gap within a third of the average gap. */
export function same(a: readonly Note[], b: readonly Note[]) {
  if (a.length !== b.length || a.length < 2) return false;
  const la = a.at(-1)!.at, lb = b.at(-1)!.at; if (lb < la * 0.6 || lb > la * 1.7) return false;
  const near = Math.max(0.12, (la / (a.length - 1)) * 0.36); return a.every((n, i) => Math.abs(n.at - (b[i].at * la) / lb) < near);
}
/** One step harder: the rhythm goes on with its own first notes, later ones closer together. */
export function harder(n: readonly Note[], round: number): Note[] {
  const gap = n.length > 1 ? n.at(-1)!.at / (n.length - 1) : 0.5, end = n.at(-1)!.at + gap, k = round % 2 ? 1 : 0.5;
  return [...n, ...n.slice(0, 2).map((q, i) => ({ at: end + (i ? n[1].at * k : 0), long: Math.min(q.long, gap * 0.8) }))].slice(-9).map((q, _, all) => ({ ...q, at: q.at - all[0].at }));
}

export function make(h: Here): Secret & { phrase(): Note[]; state(): string } {
  /** Lights on their way: when they left, how long they are, up or down, and which voice. */
  let sent: { t: number; long: number; down: boolean; who: number }[] = [], open: { t: number; code: string; note: (typeof sent)[number] }[] = [];
  let phrase: Note[] = [], round = 0, state: 'listen' | 'answer' | 'yours' | 'end' = 'listen', at = 0, from = 0, glint = 0;
  const NOTES = [523.25, 392, 659.25, 349.23], since = () => h.played.filter((p) => p.time >= from);
  const say = (notes: Note[], delay = 0) => { state = 'answer'; at = h.time + delay; for (const n of notes) for (let w = 0; w < Math.min(round, 4); w++) sent.push({ t: at + n.at + w * 0.09, long: n.long, down: true, who: w }); };
  const quiet = () => { sent = []; open = []; phrase = []; round = 0; state = 'listen'; };
  return {
    phrase: () => phrase, state: () => state,
    key(code, down) {
      if (h.dark <= 0 || code === 'Backspace' || code.startsWith('Digit')) return;
      if (down) { const note = { t: h.time, long: 9, down: false, who: 0 }; sent.push(note); open.push({ t: h.time, code, note }); pluck(h.sound, 196, 0.09, 2.6, 'sine'); }
      else { const i = open.findIndex((q) => q.code === code); if (i >= 0) { open[i].note.long = clamp(h.time - open[i].t, 0.12, 1.6); open.splice(i, 1); } }
    },
    play() {
      if (h.dark <= 0) { if (sent.length || state !== 'listen') quiet(); from = h.time; glint += h.dt; return; }
      const mine = since(), last = mine.at(-1), rest = last ? h.time - (last.up ?? h.time) : 0;
      if (state === 'listen' && mine.length >= 2 && last!.up !== null && h.time - last!.time > WAIT - CLIMB) { phrase = rhythm(mine.slice(-4)); round = 1; h.memory.find('well'); say(phrase); }
      else if (state === 'answer' && h.time > at + phrase.at(-1)!.at + CLIMB) { state = 'yours'; from = h.time; }
      else if (state === 'yours' && mine.length && last!.up !== null && (mine.length >= phrase.length ? rest > 0.5 : rest > 3.2)) {
        if (same(phrase, rhythm(mine))) { round++; if (round > ROUNDS) { state = 'end'; at = h.time + 1; } else { phrase = harder(phrase, round); say(phrase, 1.6); } }
        else say(phrase, 1.8);
        from = h.time;
      } else if (state === 'yours' && !mine.length && h.time - from > 14) { say(phrase); from = h.time; }
      else if (state === 'end' && h.time > at + 30) quiet();
      for (const s of sent) if (s.down && h.time - s.t >= 0 && h.time - s.t < h.dt) pluck(h.sound, NOTES[s.who], 0.065, 3, 'sine', Math.sin(s.who * 2.1) * 0.5);
      sent = sent.filter((s) => h.time - s.t < CLIMB + Math.min(s.long, 9) + 0.4);
    },
    pose() {
      const { extra } = h.show.engine;
      // Somebody is up there, even when nothing is going on.
      if (h.dark <= 0) { const g = Math.max(0, Math.sin(glint * 0.33)) ** 40 * smoothstep(0, 4, h.idle); if (g > 0.01) extra.flares.push([1.2, TOP, -0.8, g * 3, g * 1.9, g * 0.8, 0.8]); return; }
      let floor = 0, sky = 0;
      const turn = h.time * 0.22;
      for (const s of sent) {
        const age = h.time - s.t; if (age < 0) continue;
        // A packet of light: its head has climbed this far, its tail left when the key came up.
        const go = (x: number) => TOP * smoothstep(0, 1, clamp(x / CLIMB)), head = go(age), tail = go(age - s.long); if (head - tail < 0.05) continue;
        const r = s.down ? 0.5 + 1.1 * s.who : 0, a = turn * (s.who % 2 ? -1 : 1) + s.who * 2.4, x = Math.sin(a) * r, z = Math.cos(a) * r - 0.6, c = s.down ? [1, 0.55, 0.2] : [0.75, 0.88, 1], k = (s.down ? 13000 : 9000) * (s.who ? 0.7 : 1);
        if (s.down) extra.beams.push([x, TOP - tail, z, 0, -1, 0, c[0] * k, c[1] * k, c[2] * k, 0.006 + 0.002 * s.who, Math.max(0.1, head - tail), 0.3]); else extra.beams.push([x, tail + 0.4, z, 0, 1, 0, c[0] * k, c[1] * k, c[2] * k, 0.007, Math.max(0.1, head - tail), 0.3]);
        extra.flares.push([x, s.down ? TOP - head : head, z, c[0] * 2.4, c[1] * 2.4, c[2] * 2.4, 0.5]);
        if (s.down) { floor = Math.max(floor, smoothstep(0.75, 1, head / TOP) * smoothstep(0, 0.3, 1 - tail / TOP)); sky = Math.max(sky, 1 - smoothstep(0, 0.4, age - s.long)); } else { floor = Math.max(floor, 0.4 * (1 - smoothstep(0, 0.5, age - s.long))); }
      }
      if (floor > 0.01) extra.lamps.push({ x: 0, y: 1.6, z: -0.6, radius: 1, r: 60 * floor, g: 36 * floor, b: 17 * floor });
      if (sky > 0.01) { extra.flares.push([0.4, TOP, -0.6, 7 * sky, 4.2 * sky, 1.7 * sky, 2.4]); extra.lamps.push({ x: 0, y: TOP - 3, z: 0, radius: 1.6, r: 160 * sky, g: 90 * sky, b: 34 * sky }); }
      if (state !== 'end') return;
      // The whole shaft joins in: the rhythm walks down from ring to ring.
      const T = h.time - at, long = phrase.at(-1)!.at + 1.4, fade = smoothstep(0, 1, T) * (1 - smoothstep(26, 30, T));
      for (let n = 0; n < 6; n++) {
        let l = 0; const t = T - (5 - n) * 0.42; if (t > 0) for (const q of phrase) { const u = (t % long) - q.at; if (u >= 0) l = Math.max(l, u < q.long ? 1 : Math.exp(-(u - q.long) * 4)); }
        l *= fade; if (l < 0.01) continue;
        const y = 6.9 + n * 7.2; extra.lamps.push({ x: 0, y, z: 0, radius: 2, r: 150 * l, g: 84 * l, b: 32 * l });
        for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, x = Math.sin(a) * 10, z = Math.cos(a) * 10, w = 0.9 * l, lean = 0.5; extra.beams.push([x, y, z, -Math.sin(a + lean) * 0.94, -0.34, -Math.cos(a + lean) * 0.94, 2600 * w, 1450 * w, 560 * w, 0.0115, 0, 0.1]); extra.flares.push([x, y, z, 3 * l, 1.7 * l, 0.65 * l, 0.6]); }
      }
    },
  };
}
