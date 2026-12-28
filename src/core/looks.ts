/**
 * Whole pictures of light. Where a place has looks, the movement keys do not swing the lamps: each one calls a picture, and
 * the entire rig travels there together on one number, `t`, from 0 to 1. Nothing jumps, not even when a key interrupts the trip.
 */
import type { AnimContext, RigInfo } from './animations';
import { clamp, hexToLinear, smooth } from './math';
import { FlashGovernor, safeRate } from './strobe';
import type { Item, Vec3 } from './types';
import type { Voice } from './voices';

/** One lamp in one look. A lamp that is not named is dark. */
export interface Lamp { dir: Vec3; level: number; color: string; zoom?: number }
/** A thread of light that is not a lamp of its own: the beams of a laser with several, or a glowing tube. */
export interface Thread { group: string; from: Vec3; to: Vec3; color: string; level: number }
/** Smoke lit around a source: a soft ball of colour. */
export interface Glow { group: string; at: Vec3; size: number; color: string; level: number; /** Height where the smoke thins out to nothing. */ top: number }
/** A lamp out of sight that only colours people and walls. */
export interface Fill { at: Vec3; color: string; level: number }
export interface Look { lamps: Record<string, Lamp>; threads: Thread[]; glows: Glow[]; lights: Fill[]; /** What the smoke glows with, all over the room, and how much. */ air?: [string, number]; /** Height the smoke hangs under. */ top?: number; wide?: number; /** How fast its threads thin out per metre; below zero they grow brighter instead. */ fade?: number }
export interface Looks {
  /** The group whose lamps are drawn as threads, with a dot where each one sits. */
  row: string;
  /** Another row of dots nearer the audience, where threads that pass through it end. */
  land: { half: number; y: number; z: number };
  set: Record<string, Look>;
  /** Nothing held. */
  rest: string;
  /** Which movement calls which look; two at once are written `a+b`. */
  keys: Record<string, string>;
  /** Plays these by itself, one every so many beats, until somebody touches a key. */
  tour?: { names: string[]; beats: number };
}

/** Seconds from one look to the next: with a key, and on the drop. */
export const MORPH = 2.2, SNAP = 0.7;
const RED = hexToLinear('#ff1e08');

export class LookDrive {
  /** The look it is in, or on its way to. */
  name = '';
  /** How far along the way, 0..1. */
  t = 1;
  /** Lets the tour run. Off while somebody is at the desk. */
  auto = true;
  /** Share of the row that has its colour swapped, 0..1; the flash limiter has to know. */
  flash = 0;
  dir = new Float32Array(0); level = new Float32Array(0); zoom = new Float32Array(0); rgb = new Float32Array(0);
  /** How present the threads and glows of each look are. */
  readonly share = new Map<string, number>();
  private from = { dir: this.dir, level: this.level, zoom: this.zoom, rgb: this.rgb, share: new Map<string, number>() };
  private poses = new Map<string, { dir: Float32Array; level: Float32Array; zoom: Float32Array; rgb: Float32Array }>();
  private p = 1;
  private time = 0;
  private governor = new FlashGovernor();
  private ctx: AnimContext = { light: null as never, rig: null as unknown as RigInfo, cycle: 0, beats: 0, size: 1, seed: 0 };

  load(looks: Looks | undefined, items: readonly Item[]) {
    this.poses.clear(); this.share.clear(); this.governor.reset(); this.flash = 0; this.name = '';
    if (!looks) return;
    const n = items.length;
    for (const [name, look] of Object.entries(looks.set)) {
      const q = { dir: new Float32Array(n * 3), level: new Float32Array(n), zoom: new Float32Array(n).fill(1), rgb: new Float32Array(n * 3).fill(1) };
      items.forEach((it, i) => { const l = look.lamps[it.id]; if (l) { q.dir.set(l.dir, i * 3); q.level[i] = l.level; q.zoom[i] = l.zoom ?? 1; q.rgb.set(hexToLinear(l.color), i * 3); } else q.dir.set([0, -1, 0], i * 3); });
      this.poses.set(name, q);
    }
    this.dir = new Float32Array(n * 3); this.level = new Float32Array(n); this.zoom = new Float32Array(n); this.rgb = new Float32Array(n * 3);
    this.go(looks.rest); this.p = this.t = 1; this.apply();
  }
  private go(name: string) {
    this.name = name; this.p = 0;
    this.from = { dir: this.dir.slice(), level: this.level.slice(), zoom: this.zoom.slice(), rgb: this.rgb.slice(), share: new Map(this.share) };
    // A lamp that is dark takes its place first and only then lights up; one that goes dark does it where it is.
    const to = this.poses.get(name)!;
    for (let i = 0; i < this.level.length; i++) if (this.level[i] < 0.02) { this.from.dir.set(to.dir.subarray(i * 3, i * 3 + 3), i * 3); this.from.rgb.set(to.rgb.subarray(i * 3, i * 3 + 3), i * 3); this.from.zoom[i] = to.zoom[i]; }
  }
  private apply() {
    const a = this.from, b = this.poses.get(this.name)!, t = this.t;
    for (let i = 0; i < this.level.length; i++) {
      const o = i * 3, off = b.level[i] < 0.001, k = off ? 0 : t;
      // Along the shortest arc at an even pace: in a straight line, lamps that turn right round would whip past the middle.
      const arc = Math.acos(clamp(a.dir[o] * b.dir[o] + a.dir[o + 1] * b.dir[o + 1] + a.dir[o + 2] * b.dir[o + 2], -1, 1)), s = Math.sin(arc), p = s > 1e-3 ? Math.sin(arc * (1 - k)) / s : 1 - k, q = s > 1e-3 ? Math.sin(arc * k) / s : k;
      let x = a.dir[o] * p + b.dir[o] * q, y = a.dir[o + 1] * p + b.dir[o + 1] * q, z = a.dir[o + 2] * p + b.dir[o + 2] * q;
      const n = Math.hypot(x, y, z) || 1; x /= n; y /= n; z /= n;
      this.dir[o] = x; this.dir[o + 1] = y; this.dir[o + 2] = z;
      this.level[i] = a.level[i] + (b.level[i] - a.level[i]) * t;
      this.zoom[i] = a.zoom[i] + (b.zoom[i] - a.zoom[i]) * k;
      for (let c = 0; c < 3; c++) this.rgb[o + c] = a.rgb[o + c] + (b.rgb[o + c] - a.rgb[o + c]) * t;
    }
    for (const name of this.poses.keys()) { const was = a.share.get(name) ?? 0; this.share.set(name, was + ((name === this.name ? 1 : 0) - was) * t); }
  }
  /** Colour of a lamp of the row while red and white take turns. */
  swap(i: number, out: number[]) {
    const o = i * 3, white = this.rgb[o + 1] > 0.5;
    for (let c = 0; c < 3; c++) out[c] = this.rgb[o + c] + ((white ? RED[c] : 1) - this.rgb[o + c]) * this.flash;
  }
  update(looks: Looks, q: { dt: number; beat: number; bpm: number; speed: number; safeStrobe: boolean; voices: readonly Voice[] }) {
    let want = looks.rest, order = -1, quick = false, flash = 0, mine = false;
    const held: Voice[] = [];
    for (const v of q.voices) {
      if (v.env <= 0) continue;
      if (v.source !== 'opening') mine = true;
      if (looks.keys[v.anim.id] && !v.releasing) { held.push(v); if (v.order > order) { order = v.order; want = looks.keys[v.anim.id]; quick = v.code === 'Space'; } }
      // Red and white take turns on the strobe key, and once a beat on the drop.
      if (v.anim.id === 'strobe') { this.ctx.cycle = v.travel * v.anim.rate * (q.safeStrobe ? safeRate(v.anim.flashes ?? 1, v.layer.speed * q.speed, q.bpm) * 0.97 : 1); flash = Math.max(flash, v.anim.level!(this.ctx) * v.env); }
      else if (v.anim.id === 'hit') { const c = v.travel * (q.safeStrobe ? safeRate(1, v.layer.speed * q.speed, q.bpm) : 1); if (c - Math.floor(c) < 0.35) flash = 1; }
    }
    for (const a of held) for (const b of held) want = looks.keys[`${a.anim.id}+${b.anim.id}`] ?? want;
    if (looks.tour && this.auto && !mine) want = looks.tour.names[Math.floor(q.beat / looks.tour.beats) % looks.tour.names.length];
    // Changing to saturated red and back counts as a flash of its own, whatever keys cause it.
    this.time += q.dt;
    this.flash = q.safeStrobe ? this.governor.limit(flash, this.time) : flash;
    if (want !== this.name) this.go(want);
    this.p = clamp(this.p + q.dt / (quick ? SNAP : MORPH), 0, 1);
    this.t = smooth(0, 1, this.p);
    this.apply();
  }
}
