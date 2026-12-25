import { CableSpeed, motorLevel } from './cables';
import type { SfxKind, StageId } from '../core/types';
import type { Venue } from '../stages';

type Environment = 'festival' | 'club' | 'rua' | 'cafe' | 'sea' | 'desert' | 'lagoon'
  | 'shaft' | 'ice' | 'forest' | 'arena' | 'pier' | 'canyon';
type Effect = SfxKind | 'burst' | 'chama' | 'step1' | 'step2' | 'grit1' | 'grit2' | 'pass' | 'door' | 'map' | 'cheer' | 'drop';
type Clip = Environment | Effect | 'pendulum';
const FADE = 2.5;
const levels: Record<Effect, number> = {
  flame: 0.8, chama: 0.8, co2: 0.55, spark: 0.45, confetti: 0.65, firework: 0.65, burst: 0.9,
  grit1: 0.28, grit2: 0.28, pass: 0.4,
  door: 0.55, map: 0.38, step1: 0.3, step2: 0.3, cheer: 0.38, drop: 0.5,
};

export function environment(v: Pick<Venue, 'id' | 'room'>): Environment {
  switch (v.id) {
    case 'street': return 'rua';
    case 'cafe': return 'cafe';
    case 'wave': return 'desert';
    case 'champagne': case 'bando': case 'dam': return 'sea';
    case 'salt': case 'lagoon': return 'lagoon';
    case 'arena': return 'arena';
    case 'warehouse': return 'pier';
    case 'well': return 'shaft';
    case 'shards': return 'ice';
    case 'paperbark': return 'forest';
    case 'wicker': return 'canyon';
    default: return v.room ? 'club' : 'festival';
  }
}

function crowdBed(name: Environment) {
  return name === 'festival' || name === 'club' || name === 'arena' || name === 'pier';
}

export function attenuation(metres: number) {
  return 1 / Math.hypot(1, metres / 14);
}

/** Join the decoded ends, including any encoder padding. The wrap now lands
 * between consecutive samples in the original recording. */
export function joinLoop(buffer: AudioBuffer) {
  const overlap = Math.min(Math.floor(buffer.length / 4), Math.round(buffer.sampleRate * 2));
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < overlap; i++) {
      const a = i / (overlap - 1) * Math.PI / 2, j = data.length - overlap + i;
      data[j] = data[j] * Math.cos(a) + data[i] * Math.sin(a);
    }
  }
  return overlap / buffer.sampleRate;
}

interface Bed { name: Environment; source: AudioBufferSourceNode; fade: GainNode; distance: GainNode; level: number }

/** All paths end at the same volume control. Only a user action creates the context. */
export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private background!: GainNode;
  private volume = 0.5;
  private cache = new Map<Clip, Promise<AudioBuffer | null>>();
  private active = new Set<AudioScheduledSourceNode>();
  private last = new Map<string, number>();
  private bed?: Bed;
  private revision = 0;
  private retryAt = 0;
  private wanted?: Environment;
  private listener?: { x: number; z: number; yaw: number };
  private crowd = 1;
  private session = 0;
  private foot = false;
  private secondFlame = false;
  private speed = new CableSpeed();
  private motor?: { source: AudioBufferSourceNode; gain: GainNode };
  private stageGain = 1;
  private motorLoading = false;
  private motorOffset = 0;
  private motorTarget = 0;
  enabled = false;
  metronome = false;
  /** Where a made-up sound can go, or null while sound is off. */
  get open() { return this.ctx && this.enabled ? { ctx: this.ctx, out: this.master } : null; }

  setVolume(v: number) {
    this.volume = v;
    if (this.ctx && this.enabled) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  }
  enable() {
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext()), limit = c.createDynamicsCompressor();
      limit.threshold.value = -14; limit.ratio.value = 12; limit.attack.value = 0.002;
      this.master = c.createGain();
      this.background = c.createGain();
      this.background.gain.value = 0.16;
      this.background.connect(this.master);
      this.master.connect(limit).connect(c.destination);
    }
    this.master.gain.cancelScheduledValues(0);
    this.master.gain.value = this.volume;
    this.enabled = true;
    void this.ctx.resume();
  }
  disable() {
    this.enabled = false;
    this.session++;
    this.speed.measure(undefined, 0);
    this.motor = undefined;
    this.motorTarget = 0;
    this.revision++;
    this.wanted = this.bed = undefined;
    this.last.clear();
    if (!this.ctx) return;
    this.master.gain.cancelScheduledValues(0);
    this.master.gain.value = 0;
    this.background.gain.cancelScheduledValues(0);
    this.background.gain.value = 0.16;
    for (const source of this.active) source.stop();
    this.active.clear();
    void this.ctx.suspend();
  }
  private track(source: AudioScheduledSourceNode) {
    this.active.add(source);
    source.onended = () => this.active.delete(source);
  }
  private load(name: Clip) {
    let pending = this.cache.get(name);
    if (!pending) {
      const c = this.ctx!;
      pending = fetch(`./sounds/${name}.mp3`).then(r => {
        if (!r.ok) throw Error(r.statusText);
        return r.arrayBuffer();
      }).then(bytes => c.decodeAudioData(bytes)).then(buffer => {
        if (name === 'pendulum') this.motorOffset = joinLoop(buffer);
        return buffer;
      }).catch(() => {
        this.cache.delete(name);
        return null;
      });
      this.cache.set(name, pending);
    }
    return pending;
  }

  update(venue: Venue, walker: { active: boolean; x: number; z: number; yaw: number }, density: number) {
    if (!this.enabled) return;
    this.listener = walker.active ? walker : undefined;
    const distance = this.listener ? Math.hypot(walker.x - venue.rig.cx, walker.z - venue.rig.cz) : 0;
    this.stageGain = attenuation(distance);
    this.crowd = venue.place ? 0 : Math.min(1, density) * this.stageGain;
    const name = environment(venue);
    const c = this.ctx!;
    if (this.wanted !== name || c.currentTime >= this.retryAt) {
      this.wanted = name;
      this.retryAt = Infinity;
      this.revision++;
      if (this.bed?.name !== name) void this.change(name, this.revision);
    }
    const bed = this.bed;
    if (bed && bed.name === name && crowdBed(name) && bed.level !== this.crowd) {
      bed.level = this.crowd;
      bed.distance.gain.setTargetAtTime(this.crowd, c.currentTime, 0.12);
    }
  }

  private async change(name: Environment, revision: number) {
    const buffer = await this.load(name);
    // Keep only short effects cached. A retiring source retains its own buffer.
    this.cache.delete(name);
    if (revision !== this.revision) return;
    if (!buffer) { this.retryAt = this.ctx!.currentTime + 10; return; }
    const offset = joinLoop(buffer);
    const c = this.ctx!, t = c.currentTime, old = this.bed;
    if (old) {
      const g = old.fade.gain, current = g.value;
      g.cancelScheduledValues(t);
      g.setValueAtTime(current, t);
      g.linearRampToValueAtTime(0, t + FADE);
      old.source.stop(t + FADE);
    }
    const source = c.createBufferSource(), fade = c.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = offset;
    source.loopEnd = buffer.duration;
    const distance = c.createGain(), level = crowdBed(name) ? this.crowd : 1;
    distance.gain.value = level;
    source.connect(fade).connect(distance).connect(this.background);
    fade.gain.setValueAtTime(0, t);
    fade.gain.linearRampToValueAtTime(1, t + FADE);
    this.track(source);
    source.start(t, source.loopStart);
    this.bed = { name, source, fade, distance, level };
  }

  /** One loop for the whole rig. A short ramp removes clicks at either end. */
  cables(lengths: Float64Array | undefined, dt: number) {
    const c = this.ctx;
    if (!this.enabled || !c) return;
    this.motorTarget = motorLevel(this.speed.measure(lengths, dt)) * this.stageGain;
    if (!this.motor) {
      if (this.motorTarget && !this.motorLoading && this.ready('motor', 0.25)) void this.startMotor();
      return;
    }
    const { source, gain } = this.motor, t = c.currentTime;
    // If the tab stops rendering, the motor must not run on indefinitely.
    gain.gain.cancelScheduledValues(t);
    gain.gain.setTargetAtTime(this.motorTarget, t, 0.045);
    gain.gain.setTargetAtTime(0, t + 0.18, 0.045);
    if (!this.motorTarget) {
      source.stop(t + 0.23);
      this.motor = undefined;
    }
  }

  private async startMotor() {
    this.motorLoading = true;
    const buffer = await this.load('pendulum');
    this.motorLoading = false;
    if (!buffer || !this.enabled || !this.motorTarget) return;
    const c = this.ctx!, source = c.createBufferSource(), gain = c.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = this.motorOffset;
    source.loopEnd = buffer.duration;
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(this.motorTarget, c.currentTime, 0.045);
    gain.gain.setTargetAtTime(0, c.currentTime + 0.18, 0.045);
    source.connect(gain).connect(this.master);
    this.track(source);
    source.start(c.currentTime, source.loopStart);
    this.motor = { source, gain };
  }

  tick(accent: boolean) {
    const c = this.ctx;
    if (!c || !this.enabled || !this.metronome) return;
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
    o.frequency.value = accent ? 1600 : 1050;
    g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    this.track(o);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.06);
  }

  private ready(key: string, interval: number) {
    const t = this.ctx!.currentTime;
    if (t - (this.last.get(key) ?? -Infinity) < interval) return false;
    this.last.set(key, t);
    return true;
  }
  preparePass() { if (this.enabled) void this.load('pass'); }

  step(stage: StageId) {
    this.foot = !this.foot;
    const gravel = stage === 'wave' || stage === 'wicker' || stage === 'paperbark';
    void this.effect(gravel ? (this.foot ? 'grit1' : 'grit2') : (this.foot ? 'step1' : 'step2'));
  }
  react(drop: boolean) {
    if (!this.enabled || !this.crowd || !this.ready(drop ? 'drop' : 'cheer', drop ? 5 : 8)) return;
    if (!drop && this.ctx!.currentTime - (this.last.get('drop') ?? -Infinity) < 5) return;
    void this.effect(drop ? 'drop' : 'cheer', this.crowd);
  }
  play(kind: SfxKind | 'burst', x: number, z: number) {
    if (!this.enabled || !this.ready(kind + Math.sign(Math.round(x / 12)), 0.12)) return;
    const w = this.listener, dx = x - (w?.x ?? 0), dz = z - (w?.z ?? 0);
    const pan = w ? (dx * Math.cos(w.yaw) - dz * Math.sin(w.yaw)) / 12 : x / 28;
    const name = kind === 'flame' && (this.secondFlame = !this.secondFlame) ? 'chama' : kind;
    void this.effect(name, w ? attenuation(Math.hypot(dx, dz)) : 1, pan);
    if (kind === 'burst') this.react(false);
  }

  async effect(name: Effect, level = 1, pan = 0) {
    const c = this.ctx, session = this.session;
    if (!c || !this.enabled) return;
    const started = c.currentTime, buffer = await this.load(name);
    if (!buffer || this.session !== session || c.currentTime - started > 0.8) return;
    const source = c.createBufferSource(), gain = c.createGain(), p = c.createStereoPanner();
    source.buffer = buffer;
    source.playbackRate.value = name === 'pass' ? 1 : 0.9 + Math.random() * 0.2;
    gain.gain.value = levels[name] * level * (0.85 + Math.random() * 0.15);
    p.pan.value = Math.max(-0.85, Math.min(0.85, pan));
    source.connect(gain).connect(p).connect(this.master);
    if (level > 0.25 && !name.startsWith('step') && !name.startsWith('grit')) {
      const t = c.currentTime, bed = this.background.gain;
      bed.cancelScheduledValues(t);
      bed.setTargetAtTime(0.08, t, 0.025);
      bed.setTargetAtTime(0.16, t + Math.min(buffer.duration, 1.5), 0.4);
    }
    this.track(source);
    source.start();
  }
}
