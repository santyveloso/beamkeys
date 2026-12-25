/** Small tools shared by the things in this folder. */
import * as THREE from 'three';
import { hexToLinear } from '../core/math';
export { smooth as smoothstep } from '../core/math';
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
import { AMBIENCES } from '../core/palettes';
import { Mixer } from '../core/mixer';
import type { RigInfo } from '../core/animations';
import type { Item, RGB, Take, TakeEvent } from '../core/types';
import { VoiceBank } from '../core/voices';
import type { Here } from './index';
import type { Sound } from '../audio/sound';
import { LIGHTS_GLSL } from '../render/glsl';
import type { Uniforms } from '../render/lit';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Colours of the current ambience, linear. */
export const tones = (ambience: number): RGB[] => AMBIENCES[ambience].colors.map(hexToLinear);
/** Moves a value towards another with weight: `s` is about how many seconds it takes. */
export const drift = (from: number, to: number, dt: number, s: number) => from + (to - from) * (1 - Math.exp((-dt * 3) / s));

/** Boxes that shine by themselves, each with its own place and colour. */
export class Glow {
  readonly mesh: THREE.InstancedMesh;
  readonly colors: Float32Array;
  constructor(n: number, shape: THREE.BufferGeometry = new THREE.BoxGeometry(1, 1, 1)) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', shape.getAttribute('position')); g.setIndex(shape.index);
    this.colors = new Float32Array(n * 3);
    g.setAttribute('iC', new THREE.InstancedBufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      vertexShader: 'attribute vec3 iC; varying vec3 vC; void main() { vC = iC; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.0); }',
    }), n);
    this.mesh.frustumCulled = false;
  }
  color(i: number, r: number, g: number, b: number) { this.colors[i * 3] = r; this.colors[i * 3 + 1] = g; this.colors[i * 3 + 2] = b; }
  commit() { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.geometry.getAttribute('iC').needsUpdate = true; }
}

/**
 * A ball of small flat mirrors. Every mirror shows one direction of the room: mostly dark, sometimes exactly a lamp.
 * Mirrors can be anywhere, so the same object can be a cloud of splinters and a ball.
 */
export class Mirrors {
  readonly mesh: THREE.InstancedMesh;
  /** Direction of each mirror from the middle of the ball. */
  readonly dirs: THREE.Vector3[] = [];
  readonly side: number;
  private u: Uniforms;
  private q = new THREE.Quaternion(); private m = new THREE.Matrix4(); private Z = V(0, 0, 1); private v = V(); private s = V();
  constructor(readonly n: number, readonly radius: number, shared: Uniforms) {
    for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996, q = Math.sqrt(1 - y * y); this.dirs.push(V(Math.sin(a) * q, y, Math.cos(a) * q)); }
    this.side = Math.sqrt((4 * Math.PI * radius * radius) / n) * 0.9;
    this.u = { ...shared, uTones: { value: [V(1, 1, 1), V(1, 1, 1), V(1, 1, 1)] }, uShow: { value: 1 } };
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.06), new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: 'varying vec3 vW, vN; varying vec2 vP; void main() { vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = p.xyz; vN = mat3(modelMatrix) * mat3(instanceMatrix) * normal; vP = position.xy; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: /* glsl */ `
        ${LIGHTS_GLSL}
        uniform vec3 uTones[3]; uniform float uShow, uClipY; varying vec3 vW, vN; varying vec2 vP;
        float spot(vec3 R, vec3 d, float k) { return pow(max(dot(R, normalize(d)), 0.0), k); }
        void main() {
          if (vW.y < uClipY) discard;
          vec3 N = normalize(vN), W = normalize(cameraPosition - vW), R = reflect(-W, N);
          // The room, seen in one flat mirror: a floor, a little haze, a row of lamps in each colour.
          vec3 c = vec3(0.012, 0.013, 0.017) + (ambientAt(vW) * 0.9 + 0.01) * (0.25 + 0.75 * smoothstep(-0.3, 0.7, R.y)) * (0.5 + texture(uNoise, R * 0.7).r);
          float ring = abs(R.y - 0.42); float lamp = smoothstep(0.92, 0.985, cos(atan(R.x, R.z) * 9.0)) * smoothstep(0.075, 0.02, ring), low = smoothstep(0.9, 0.98, cos(atan(R.x, R.z) * 5.0 + 1.0)) * smoothstep(0.1, 0.02, abs(R.y + 0.12));
          int k = int(mod(floor(atan(R.x, R.z) * 1.4324 + 4.5), 3.0));
          c += uTones[k] * lamp * 5.0 * uShow + uTones[(k + 1) % 3] * low * 1.6 * uShow + mix(uTones[0], vec3(1.0), 0.5) * spot(R, vec3(0.2, 0.9, 0.3), 60.0) * 4.0 * uShow;
          vec3 L; for (int i = 0; i < uPointCount; i++) { vec3 E = pointAt(i, vW, L); c += E * pow(max(dot(R, L), 0.0), 40.0) * 0.35; }
          vec2 e = abs(vP) * 2.0; float rim = smoothstep(1.0, 0.86, max(e.x, e.y));
          gl_FragColor = vec4(c * (0.35 + 0.65 * rim), 1.0);
        }`,
    }), n);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
  }
  light(ambience: number, level: number) { const t = tones(ambience); (this.u.uTones.value as THREE.Vector3[]).forEach((v, i) => v.set(...t[i % t.length])); this.u.uShow.value = level; }
  /** Puts mirror `i` at a point, facing a direction, `k` times its size. */
  set(i: number, at: THREE.Vector3, face: THREE.Vector3, k = 1) {
    this.q.setFromUnitVectors(this.Z, face); this.s.set(this.side * k, this.side * k, this.side * k);
    this.mesh.setMatrixAt(i, this.m.compose(at, this.q, this.s));
  }
  /** All of them on the ball. */
  ball() { this.dirs.forEach((d, i) => this.set(i, this.v.copy(d).multiplyScalar(this.radius), d)); this.commit(); }
  commit() { this.mesh.instanceMatrix.needsUpdate = true; }
}

/** One struck note, only while sound is on. */
export function pluck(sound: Sound | null, freq: number, gain = 0.2, len = 1.6, kind: OscillatorType = 'triangle', pan = 0) {
  const o = sound?.open; if (!o) return;
  const { ctx, out } = o, t = ctx.currentTime, g = ctx.createGain(), p = ctx.createStereoPanner();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(1e-4, t + len); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p).connect(out);
  for (const [k, a] of [[1, 1], [2.003, 0.28], [3.01, 0.1]]) { const s = ctx.createOscillator(), v = ctx.createGain(); s.type = kind; s.frequency.value = freq * k; v.gain.value = a; s.connect(v).connect(g); s.start(t); s.stop(t + len); }
}

/** A long, low sound whose loudness and height follow what is happening. Made on first need, gone with `stop`. */
export class Drone {
  private live: { ctx: AudioContext; g: GainNode; f: BiquadFilterNode; o: OscillatorNode[] } | null = null;
  constructor(private sound: Sound | null, private chord: number[] = [1, 1.498, 2.01], private kind: OscillatorType = 'sawtooth') {}
  set(gain: number, freq: number, bright = 400) {
    const w = this.sound?.open;
    if (!w || (gain < 1e-3 && !this.live)) { if (!w) this.stop(); return; }
    if (!this.live) {
      const { ctx } = w, g = ctx.createGain(), f = ctx.createBiquadFilter(); g.gain.value = 0; f.type = 'lowpass'; f.connect(g).connect(w.out);
      this.live = { ctx, g, f, o: this.chord.map((k, i) => { const o = ctx.createOscillator(); o.type = this.kind; o.detune.value = i * 5; o.frequency.value = freq * k; o.connect(f); o.start(); return o; }) };
    }
    const l = this.live, t = l.ctx.currentTime;
    l.g.gain.setTargetAtTime(gain / this.chord.length, t, 0.15); l.f.frequency.setTargetAtTime(bright, t, 0.15); l.o.forEach((o, i) => o.frequency.setTargetAtTime(freq * this.chord[i], t, 0.1));
  }
  stop() { const l = this.live; if (!l) return; this.live = null; const t = l.ctx.currentTime; l.g.gain.setTargetAtTime(0, t, 0.2); l.o.forEach((o) => { o.stop(t + 2); }); }
}

let hiss: AudioBuffer | null = null;
/** Moving air: noise through one band. Many wings, or wind. */
export class Air {
  private live: { ctx: AudioContext; s: AudioBufferSourceNode; f: BiquadFilterNode; g: GainNode } | null = null;
  constructor(private sound: Sound | null, private q = 0.7) {}
  set(gain: number, freq: number) {
    const w = this.sound?.open; if (!w || (gain < 1e-3 && !this.live)) { if (!w) this.stop(); return; }
    if (!this.live) {
      const { ctx } = w; if (!hiss || hiss.sampleRate !== ctx.sampleRate) { hiss = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate); const d = hiss.getChannelData(0); let a = 0; for (let i = 0; i < d.length; i++) { const x = Math.random() * 2 - 1; a = a * 0.86 + x * 0.14; d[i] = a * 2.4; } }
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = hiss; s.loop = true; f.type = 'bandpass'; f.Q.value = this.q; f.frequency.value = freq; g.gain.value = 0; s.connect(f).connect(g).connect(w.out); s.start(0, Math.random() * 2); this.live = { ctx, s, f, g };
    }
    const l = this.live, t = l.ctx.currentTime; l.g.gain.setTargetAtTime(gain, t, 0.12); l.f.frequency.setTargetAtTime(freq, t, 0.12);
  }
  stop() { const l = this.live; if (!l) return; this.live = null; const t = l.ctx.currentTime; l.g.gain.setTargetAtTime(0, t, 0.2); l.s.stop(t + 2); }
}

interface Disc { length: number; events: TakeEvent[] }
/** What there is to play: the last recording, or else the last bars you played. */
export function record(takes: readonly Take[], played: Here['played'], beat: number): Disc | null {
  const t = takes.at(-1); if (t) return t;
  const some = played.filter((q) => q.up !== null && beat - q.beat < 64).slice(-24); if (some.length < 3) return null;
  const from = some[0].beat, events = some.flatMap((q) => { const at = q.beat - from; return [{ at, code: q.code, down: true }, { at: at + Math.max(0.4, (q.up! - q.time) * 2), code: q.code, down: false }]; }).sort((a, b) => a.at - b.at);
  return { length: Math.max(4, Math.ceil((events.at(-1)!.at + 0.5) / 4) * 4), events };
}

/** Plays something you played before, in a loop, under a name of its own. */
export class Replay {
  private disc: Disc | null = null; private begin = 0; private last = 0;
  constructor(readonly source: string) {}
  get on() { return !!this.disc; }
  start(h: Here, disc: Disc | null) { this.stop(h); this.disc = disc; this.begin = this.last = h.show.clock.beat; return !!disc; }
  stop(h: Here) { if (this.disc) h.show.allUp(this.source); this.disc = null; }
  play(h: Here, onKey?: (code: string) => void) {
    const d = this.disc; if (!d) return;
    const a = this.last - this.begin, b = (this.last = h.show.clock.beat) - this.begin;
    for (const e of d.events) { const k = Math.ceil((a - e.at) / d.length); if (k < 0 || k * d.length + e.at >= b) continue; if (e.down) { h.show.down(e.code, false, this.source); onKey?.(e.code); } else h.show.up(e.code, this.source); }
  }
}

/** A few lamps somewhere else that go on doing what you left them doing. */
export class Echo {
  readonly mixer = new Mixer(); readonly voices: VoiceBank;
  constructor(h: Here, items: Item[], rig: RigInfo, readonly codes: readonly string[]) {
    this.voices = new VoiceBank((c) => h.show.doc.keys[c]); this.mixer.setRig(items, rig);
    for (const c of codes) this.voices.press(c, { startBeat: h.show.clock.beat });
  }
  update(h: Here, ambience: number) {
    const { show } = h; this.voices.update(h.dt, show.clock.beat, 1);
    this.mixer.update({ dt: h.dt, time: h.time, beat: show.clock.beat, bpm: show.doc.bpm, voices: this.voices.voices, ambience, speed: 1, intensity: 1, blackout: false, safeStrobe: true });
  }
}

/** Takes everything on the line a–b to the line a2–b2. */
export function span(a: THREE.Vector3, b: THREE.Vector3, a2: THREE.Vector3, b2: THREE.Vector3, out: THREE.Matrix4) {
  const d = b.clone().sub(a), e = b2.clone().sub(a2), l = d.length(), l2 = e.length(), Y = V(0, 1, 0), q = new THREE.Quaternion().setFromUnitVectors(Y, d.divideScalar(l)), q2 = new THREE.Quaternion().setFromUnitVectors(Y, e.divideScalar(l2)), one = V(1, 1, 1);
  return out.compose(a2, q2, V(1, l2 / l, 1)).multiply(new THREE.Matrix4().compose(a, q, one).invert());
}
