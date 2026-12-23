import type { Take, TakeEvent } from './types';

/** Records key events in beats, so a take keeps its feel when the tempo changes. */
export class Recorder {
  recording = false;
  private startBeat = 0;
  private events: TakeEvent[] = [];
  private held = new Set<string>();

  start(beat: number) {
    this.recording = true;
    this.startBeat = beat;
    this.events = [];
    this.held.clear();
  }
  add(code: string, down: boolean, beat: number) {
    if (!this.recording || down === this.held.has(code)) return;
    if (down) this.held.add(code);
    else this.held.delete(code);
    this.events.push({ at: Math.max(0, beat - this.startBeat), code, down });
  }
  /** Closes the loop on a whole number of bars and lets go of anything still held. */
  stop(beat: number, id: string, name: string): Take | null {
    if (!this.recording) return null;
    this.recording = false;
    const played = beat - this.startBeat;
    if (!this.events.some((e) => e.down)) return null;
    const length = Math.max(4, Math.round(played / 4) * 4);
    const events = this.events.map((e) => ({ ...e, at: Math.min(e.at, length - 0.01) }));
    for (const code of this.held) events.push({ at: length - 0.005, code, down: false });
    return { id, name, length, events, muted: false };
  }
}

/** Plays takes in a loop. Every take keeps its own position. */
export class LoopPlayer {
  private pos = new Map<string, number>();

  /** Calls `emit` for every event crossed between two beats, in order, including across the loop point. */
  advance(takes: readonly Take[], from: number, to: number, emit: (take: Take, e: TakeEvent) => void) {
    for (const t of takes) {
      if (t.muted) {
        this.pos.delete(t.id);
        continue;
      }
      let start = this.pos.get(t.id);
      if (start === undefined) this.pos.set(t.id, (start = from));
      let a = from - start;
      const b = to - start;
      while (a < b) {
        const loop = Math.floor(a / t.length + 1e-9) * t.length, end = Math.min(b, loop + t.length);
        for (const e of t.events) if (loop + e.at >= a && loop + e.at < end) emit(t, e);
        a = end;
      }
    }
  }
  forget(id: string) {
    this.pos.delete(id);
  }
  /** Position inside the loop, 0..1, for the progress display. */
  progress(take: Take, beat: number) {
    const s = this.pos.get(take.id);
    return s === undefined ? 0 : ((beat - s) % take.length) / take.length;
  }
}
