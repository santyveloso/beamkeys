/**
 * Things the world does on its own account. One file per place, loaded only while you are there; between them they share
 * a memory, the last keys played, and four moments of the frame. Idle, all of it is a few comparisons per frame.
 */
import * as THREE from 'three';
import type { Atlas } from '../atlas/atlas';
import type { Sound } from '../audio/sound';
import type { StageId } from '../core/types';
import type { Walker } from '../explore/walker';
import type { Show } from '../show';
import { Memory } from './memory';

export interface Pressed { code: string; beat: number; time: number; up: number | null }
/** What a place left behind when you walked out with keys still locked. */
export interface Left { stage: StageId; codes: string[]; at: number }

export interface Here {
  readonly show: Show;
  readonly memory: Memory;
  readonly id: StageId;
  /** Null in the test bench. */
  readonly walker: Walker | null;
  readonly sound: Sound | null;
  dt: number;
  time: number;
  /** You are on your feet, not at the desk. */
  walking: boolean;
  /** Seconds since the last key went down, and since any light key was held. */
  idle: number;
  /** Seconds of blackout so far, 0 when it is off. */
  dark: number;
  /** The last live presses, newest last. */
  readonly played: Pressed[];
  /** Objects of this place; emptied when you leave. */
  readonly root: THREE.Group;
  travel(to: StageId): void;
}
export interface Secret {
  /** Before the mixer: watch the keys, or play some. */
  play?(h: Here): void;
  /** After the mixer: change what the lamps do. */
  mix?(h: Here): void;
  /** After every lamp has its place: move them, or add light. */
  pose?(h: Here): void;
  /** A live key went down or up. */
  key?(code: string, down: boolean, h: Here): void;
  /** Another name for a physical key. */
  code?(code: string): string;
  leave?(h: Here, to: StageId): void;
  dispose?(): void;
}
/** True when the newest presses are exactly these keys, in this order, each within `gap` seconds of the last. */
export function justPlayed(h: Here, codes: string[], gap = 3) {
  const p = h.played.slice(-codes.length);
  return p.length === codes.length && p.every((q, i) => q.code === codes[i] && (!i || q.time - p[i - 1].time <= gap));
}
export type Make = (h: Here) => Secret;

const PLACES: Partial<Record<StageId, () => Promise<{ make: Make }>>> = {
  arena: () => import('./arena'),
  bando: () => import('./bando'),
  cafe: () => import('./cafe'),
  cellar: () => import('./cellar'),
  champagne: () => import('./champagne'),
  club: () => import('./club'),
  dunes: () => import('./dunes'),
  eightball: () => import('./eightball'),
  festival: () => import('./festival'),
  helix: () => import('./helix'),
  lagoon: () => import('./lagoon'),
  lattice: () => import('./lattice'),
  loops: () => import('./loops'),
  monolith: () => import('./monolith'),
  paperbark: () => import('./paperbark'),
  salt: () => import('./salt'),
  shards: () => import('./shards'),
  street: () => import('./street'),
  warehouse: () => import('./warehouse'),
  wave: () => import('./wave'),
  well: () => import('./well'),
  wicker: () => import('./wicker'),
};
/** Things that do not belong to one place. */
export interface WorldSecret extends Secret { map?(h: Here, a: Atlas): void }
const WORLD: (() => Promise<{ make: (h: Here) => WorldSecret }>)[] = [() => import('./pass'), () => import('./extra'), () => import('./nobody'), () => import('./sea')];

export class Secrets implements Here {
  readonly memory = new Memory();
  readonly played: Pressed[] = [];
  readonly root = new THREE.Group();
  id: StageId;
  dt = 0; time = 0; walking = false; idle = 0; dark = 0;
  /** Resolves when the files of the current place are in. */
  ready: Promise<void> = Promise.resolve();
  private here: Secret | null = null;
  private world: WorldSecret[] = [];
  private turn = 0;

  constructor(readonly show: Show, readonly walker: Walker | null = null, readonly sound: Sound | null = null, private go: (to: StageId) => void = () => undefined) {
    this.id = show.doc.stage.id;
    show.engine.world.solids.add(this.root);
    show.engine.onPose = () => { this.here?.pose?.(this); for (const w of this.world) w.pose?.(this); if (this.root.children.length) this.root.updateMatrixWorld(true); };
    addEventListener('pagehide', this.keep);
    void Promise.all(WORLD.map((f) => f())).then((all) => { this.world = all.map((m) => m.make(this)); }).catch(() => undefined);
    this.enter();
  }
  private keep = () => this.memory.save();
  dispose() { removeEventListener('pagehide', this.keep); this.keep(); this.clear(); this.show.engine.onPose = null; }
  travel(to: StageId) { this.go(to); }

  private clear() {
    this.turn++;
    this.here?.dispose?.();
    this.here = null;
    this.root.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); if (o instanceof THREE.InstancedMesh) o.dispose(); } });
    this.root.clear();
  }
  /** Called after the show has loaded a place. */
  enter() {
    this.clear();
    this.id = this.show.doc.stage.id;
    this.dark = 0;
    const turn = this.turn, file = PLACES[this.id];
    if (file) this.ready = file().then((m) => { if (turn === this.turn) this.here = m.make(this); }).catch(() => undefined);
  }
  /** Called on the way out, while the keys you locked are still locked. */
  leave(to: StageId) {
    const codes = [...new Set(this.show.voices.voices.filter((v) => v.source === 'live' && !v.releasing).map((v) => v.code))];
    this.memory.set('left:' + this.id, { stage: this.id, codes, at: this.show.clock.beat } satisfies Left);
    this.here?.leave?.(this, to);
    for (const w of this.world) w.leave?.(this, to);
  }
  code(code: string) { return this.here?.code?.(code) ?? code; }
  key(code: string, down: boolean, source: string) {
    if (source !== 'live') return;
    if (down) {
      this.idle = 0;
      this.played.push({ code, beat: this.show.clock.beat, time: this.time, up: null });
      if (this.played.length > 64) this.played.shift();
    } else for (let i = this.played.length - 1; i >= 0; i--) if (this.played[i].code === code && this.played[i].up === null) { this.played[i].up = this.time; break; }
    this.here?.key?.(code, down, this);
    for (const w of this.world) w.key?.(code, down, this);
  }

  /** The first moment of the frame. */
  before(dt: number) {
    this.dt = dt; this.time += dt;
    this.walking = !!this.walker?.active;
    this.idle = this.show.voices.voices.some((v) => v.source === 'live' && !v.releasing) ? 0 : this.idle + dt;
    this.dark = this.show.isBlackout ? this.dark + dt : 0;
    if (!this.show.atlas) this.here?.play?.(this);
    for (const w of this.world) w.play?.(this);
  }
  mixed() { this.here?.mix?.(this); for (const w of this.world) w.mix?.(this); }
  map(a: Atlas) { for (const w of this.world) w.map?.(this, a); }
}
