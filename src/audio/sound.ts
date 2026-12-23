/**
 * Optional effect sounds, synthesised with Web Audio. Nothing is created until `enable()` is called
 * from the "Turn sound on" button, so the app cannot make a sound by itself.
 * Adapted from the pyro synth of the author's earlier LightRig project.
 */
import type { SfxKind } from '../core/types';

export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  enabled = false;
  private volume = 0.5;
  setVolume(v: number) { this.volume = v; if (this.ctx && this.enabled) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02); }
  metronome = false;
  private last = new Map<string, number>();

  enable() {
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext()), limit = c.createDynamicsCompressor();
      limit.threshold.value = -14; limit.ratio.value = 12; limit.attack.value = 0.002;
      this.master = c.createGain();
      this.master.connect(limit).connect(c.destination);
      this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    this.master.gain.value = this.volume;
    this.enabled = true;
    void this.ctx.resume();
  }
  disable() { this.enabled = false; if (this.ctx) { this.master.gain.value = 0; void this.ctx.suspend(); } }

  tick(accent: boolean) {
    const c = this.ctx;
    if (!c || !this.enabled || !this.metronome) return;
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
    o.frequency.value = accent ? 1600 : 1050;
    g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.06);
  }
  /** `x` is metres from the centre: it pans the sound and thins out rows of identical machines. */
  play(kind: SfxKind | 'burst', x: number) {
    const c = this.ctx;
    if (!c || !this.enabled) return;
    const t = c.currentTime, side = `${kind}${Math.sign(Math.round(x / 12))}`;
    if (t - (this.last.get(side) ?? -1) < 0.09) return;
    this.last.set(side, t);
    const pan = c.createStereoPanner();
    pan.pan.value = Math.max(-0.8, Math.min(0.8, x / 28));
    pan.connect(this.master);
    if (kind === 'flame') this.hiss(pan, t, 1.1, 0.7, 520, 0.05);
    else if (kind === 'co2') this.hiss(pan, t, 1.0, 0.4, 3200, 0.02);
    else if (kind === 'spark') this.hiss(pan, t, 1.3, 0.09, 6500, 0.05);
    else if (kind === 'confetti') { this.thump(pan, t, 130, 60, 0.14, 0.6); this.hiss(pan, t, 0.5, 0.3, 1900, 0.01); }
    else if (kind === 'firework') this.thump(pan, t, 95, 40, 0.2, 0.7);
    else { this.thump(pan, t + 0.12, 80, 28, 0.7, 1); this.hiss(pan, t + 0.12, 1.3, 0.35, 700, 0.01); }
  }
  private hiss(out: AudioNode, t: number, dur: number, gain: number, freq: number, attack: number) {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; f.type = freq > 1500 ? 'highpass' : 'lowpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  private thump(out: AudioNode, t: number, from: number, to: number, dur: number, gain: number) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
}
