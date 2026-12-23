/**
 * Turns key presses into voices, the way a synth does: each held key is a voice with an attack and a
 * release. Live keys, latched keys, loops and the opening demo all go through here.
 */
import { ANIM_BY_ID, type Animation } from './animations';
import { clamp } from './math';
import type { KeyBinding, Layer } from './types';

export interface Voice {
  code: string;
  source: string;
  layer: Layer;
  anim: Animation;
  /** Position of the layer inside the key, so live edits reach sounding voices. */
  index: number;
  /** Beats played, already multiplied by speed: changing the speed never makes a movement jump. */
  travel: number;
  /** Beat at which it starts (in the future when quantised). */
  startBeat: number;
  /** Seconds since start and since release. */
  age: number;
  releasedAge: number;
  releasing: boolean;
  env: number;
  /** Increases with every press: the newest voice wins colour. */
  order: number;
  seed: number;
}

const SHORTEST_NOTE = 0.05;

export class VoiceBank {
  voices: Voice[] = [];
  private order = 0;
  private lastBeat = 0;
  /** source:code -> is it down, and is it latched. */
  private down = new Set<string>();
  private latched = new Set<string>();
  constructor(private bindingFor: (code: string) => KeyBinding | undefined) {}

  isActive(code: string) {
    for (const v of this.voices) if (v.code === code && !v.releasing) return true;
    return false;
  }
  isLatched(code: string) {
    return this.latched.has(code);
  }

  /** Returns false for keys that do nothing. `latch` toggles the held state. */
  press(code: string, opts: { source?: string; latch?: boolean; startBeat: number }): boolean {
    const source = opts.source ?? 'live', id = `${source}:${code}`;
    if (source === 'live') {
      if (this.latched.has(code)) {
        // Any new press on a latched key lets it go.
        this.latched.delete(code);
        this.release(code, source, true);
        return true;
      }
      if (opts.latch) this.latched.add(code);
    }
    if (this.down.has(id)) return true;
    const binding = this.bindingFor(code);
    if (!binding || binding.layers.length === 0) return false;
    this.down.add(id);
    this.order++;
    // Re-pressing during the release: the old tail is dropped so voices never pile up.
    this.voices = this.voices.filter((v) => !(v.code === code && v.source === source));
    for (const [index, layer] of binding.layers.entries()) {
      const anim = ANIM_BY_ID.get(layer.anim);
      if (anim) this.voices.push({ code, source, layer, anim, index, travel: 0, startBeat: opts.startBeat, age: 0, releasedAge: 0, releasing: false, env: 0, order: this.order, seed: this.order % 97 });
    }
    return true;
  }

  /** Locks everything that is held right now, so it goes on without fingers. */
  latchHeld() { for (const id of this.down) if (id.startsWith('live:')) this.latched.add(id.slice(5)); }

  release(code: string, source = 'live', force = false) {
    if (source === 'live' && this.latched.has(code) && !force) return;
    this.down.delete(`${source}:${code}`);
    for (const v of this.voices) if (v.code === code && v.source === source) v.releasing = true;
  }

  /** Window blur, stage change, end of a loop: nothing may stay stuck. */
  releaseAll(source?: string) {
    if (!source || source === 'live') this.latched.clear();
    for (const id of [...this.down]) if (!source || id.startsWith(`${source}:`)) this.down.delete(id);
    for (const v of this.voices) if (!source || v.source === source) v.releasing = true;
  }

  /** Applies an edited binding to the voices that are sounding right now. */
  refresh(code: string) {
    const layers = this.bindingFor(code)?.layers ?? [];
    this.voices = this.voices.filter((v) => {
      if (v.code !== code) return true;
      const layer = layers[v.index], anim = layer && ANIM_BY_ID.get(layer.anim);
      if (!anim) return false;
      v.layer = layer;
      v.anim = anim;
      return true;
    });
  }

  update(dt: number, beat: number, speed = 1) {
    let dead = false;
    const passed = Math.max(0, beat - this.lastBeat);
    this.lastBeat = beat;
    for (const v of this.voices) {
      if (beat < v.startBeat) {
        // Let go before a quantised start: play the shortest possible note instead of losing it.
        continue;
      }
      v.age += dt;
      v.travel += Math.min(passed, beat - v.startBeat) * v.layer.speed * speed;
      const up = v.layer.attack > 0 ? clamp(v.age / v.layer.attack, 0, 1) : 1;
      if (v.releasing && v.age > SHORTEST_NOTE) v.releasedAge += dt;
      const down = v.releasedAge > 0 ? (v.layer.release > 0 ? clamp(1 - v.releasedAge / v.layer.release, 0, 1) : 0) : 1;
      v.env = up * down * down;
      if (down === 0) dead = true;
    }
    if (dead) this.voices = this.voices.filter((v) => !(v.releasedAge > 0 && v.releasedAge >= v.layer.release));
  }
}
