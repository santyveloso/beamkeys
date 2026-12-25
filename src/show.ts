/** The show: connects keys, time, mixer, loops and the picture. No React in here. */
import { BLACKOUT_KEY, DROP_KEY, DROP_LAYERS } from './core/keymap';
import { BeatClock, type Quantize } from './core/clock';
import { Mixer } from './core/mixer';
import { LoopPlayer, Recorder } from './core/recorder';
import type { ShowDoc, Take } from './core/types';
import { VoiceBank } from './core/voices';
import { Engine } from './render/engine';
import type * as THREE from 'three';
import type { DayClock } from './core/daytime';
import type { Atlas } from './atlas/atlas';
import type { Secrets } from './secrets';
import type { Settings } from './settings';

export interface PerfSample { cpu: number; frame: number }

export class Show {
  readonly clock: BeatClock;
  readonly mixer = new Mixer();
  readonly voices: VoiceBank;
  readonly recorder = new Recorder();
  readonly loops = new LoopPlayer();
  readonly engine: Engine;
  time = 0;
  ambience = 0;
  speed = 1;
  intensity = 1;
  safeStrobe = true;
  quantize: Quantize = 'off';
  playing = true;
  /** The day and the night of the whole world. Null leaves every place at its own hour. */
  day: DayClock | null = null;
  /** The map of the world, drawn instead of the venue while it is open. */
  atlas: Atlas | null = null;
  /** What the places do by themselves. Null in the film and the tests of a bare rig. */
  secrets: Secrets | null = null;
  /** The rig goes on through a blackout, for a mirror that does. */
  playsOn = false;
  private blackout = new Set<string>();
  /** Fired for every key event that is played live, for recording and sound. */
  onBeat: ((beat: number) => void) | null = null;

  constructor(canvas: HTMLCanvasElement, public doc: ShowDoc, /** Set before the first stage is built, or it would be built twice. */ picture?: Pick<Settings, 'graphics' | 'crowd'>) {
    this.clock = new BeatClock(doc.bpm);
    this.voices = new VoiceBank((code) => (code === DROP_KEY ? { layers: DROP_LAYERS } : this.doc.keys[code]));
    this.engine = new Engine(canvas);
    if (picture) { this.engine.setGraphics(picture.graphics); this.engine.crowdDensity = picture.crowd; }
    this.loadStage();
  }
  loadStage() {
    this.voices.releaseAll();
    this.engine.particles.clear();
    this.engine.world.leave();
    this.engine.setStage(this.doc.stage.id, this.doc.stage.items, this.mixer);
    this.engine.resetView();
    this.secrets?.enter();
  }
  /** Same venue, items changed by the editor. */
  refreshStage() { this.engine.setStage(this.doc.stage.id, this.doc.stage.items, this.mixer); }

  down(code: string, latch = false, source = 'live'): boolean {
    if (code === BLACKOUT_KEY) this.blackout.add(source);
    else if (code.startsWith('Digit')) this.ambience = (Number(code.slice(5)) + 9) % 10;
    else if (!this.voices.press(code, { source, latch, startBeat: source === 'live' ? this.clock.nextGrid(this.quantize) : this.clock.beat })) return false;
    if (source === 'live') this.recorder.add(code, true, this.clock.beat);
    this.secrets?.key(code, true, source);
    return true;
  }
  up(code: string, source = 'live') {
    if (code === BLACKOUT_KEY) this.blackout.delete(source);
    else this.voices.release(code, source);
    if (source === 'live' && !this.voices.isLatched(code)) this.recorder.add(code, false, this.clock.beat);
    this.secrets?.key(code, false, source);
  }
  /** Nothing may stay stuck when the window loses the keyboard. */
  allUp(source?: string) {
    this.voices.releaseAll(source);
    if (source) this.blackout.delete(source); else this.blackout.clear();
  }
  /** Leaving the desk: what is playing stays on. */
  keepPlaying() { this.voices.latchHeld(); this.blackout.delete('live'); }
  /** Lets go of held keys but keeps the ones latched on purpose. */
  releaseUnlatched() {
    for (const v of [...this.voices.voices]) if (v.source === 'live' && !this.voices.isLatched(v.code)) this.up(v.code);
    this.blackout.delete('live');
  }
  get isBlackout() { return this.blackout.size > 0; }

  frame(dt: number, output: THREE.WebGLRenderTarget | null = null) {
    const from = this.clock.beat;
    this.time += dt;
    this.clock.bpm = this.doc.bpm;
    this.clock.advance(dt);
    if (Math.floor(this.clock.beat) !== Math.floor(from)) this.onBeat?.(Math.floor(this.clock.beat));
    if (this.playing) this.loops.advance(this.doc.takes, from, this.clock.beat, (t: Take, e) => (e.down ? this.down(e.code, false, `loop:${t.id}`) : this.up(e.code, `loop:${t.id}`)));
    this.secrets?.before(dt);
    this.voices.update(dt, this.clock.beat, this.speed);
    if (this.day) { this.day.advance(dt); this.engine.hour = this.day.hour; }
    if (this.atlas) {
      const a = this.atlas, e = this.engine;
      a.update({ dt, time: this.time, beat: this.clock.beat, bpm: this.doc.bpm, voices: this.voices.voices, ambience: this.ambience, speed: this.speed, intensity: this.intensity, blackout: this.isBlackout, safeStrobe: this.safeStrobe, hour: e.hour }, e.width / e.height);
      this.secrets?.map(a);
      e.renderInstead((r, t) => a.render(r, t), dt, this.time, output);
      return;
    }
    this.mixer.update({ dt, time: this.time, beat: this.clock.beat, bpm: this.doc.bpm, voices: this.voices.voices, ambience: this.ambience, speed: this.speed, intensity: this.intensity * (1 - 0.9 * this.engine.workLight), blackout: this.isBlackout && !this.playsOn, safeStrobe: this.safeStrobe });
    this.secrets?.mixed();
    this.engine.render({ dt, time: this.time, beat: this.clock.beat, mixer: this.mixer, voices: this.voices.voices, ambience: this.ambience, intensity: this.intensity }, output);
  }
}
