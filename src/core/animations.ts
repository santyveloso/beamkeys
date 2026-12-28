/**
 * The animation library. Movements return a world-space aim for each light; light effects return a
 * level. They are pure functions of beat time and the light's place in the rig, so the same key always
 * looks the same and everything can be tested without a GPU.
 */
import type { Bar } from './bar';
import { TAU, clamp, frac, hash, smooth } from './math';
import type { FixtureKind, SfxKind } from './types';

/** Where a light sits, computed once per rig. */
export interface LightInfo {
  index: number;
  kind: FixtureKind;
  group: string;
  x: number;
  y: number;
  z: number;
  /** Rank from left to right, 0..1, and the same as -1..1. */
  u: number;
  s: number;
  /** Rank and size inside its own group. */
  gi: number;
  gn: number;
  homeYaw: number;
  homePitch: number;
}

export interface RigInfo {
  /** The point movements revolve around, above the middle of the deck. */
  cx: number;
  cy: number;
  cz: number;
  /** Height of the deck, where funnels touch down. */
  floor: number;
  /** Half the width of the rig. */
  halfWidth: number;
  /** How bright the heads stay when nothing is held, 0..1. Venues whose resting shape is the show use more. */
  rest?: number;
  /** Height of the highest lights, for effects that climb. */
  top?: number;
  /** A bar of lamps with two states and everything in between. */
  bar?: Bar;
  /** Groups that never go fully dark while others play, and how bright they stay, 0..1. */
  hold?: Record<string, number>;
  /** Groups that keep their aim whatever is played. */
  still?: string[];
  /** Movements that belong to some groups alone, so what they draw stands clean in the dark. */
  solo?: Record<string, string[]>;
  /** Lasers that draw a fan of their own: how many beams, degrees from the middle to the edge, and how far it leans, mirrored left and right. */
  fans?: Record<string, { beams: number; spread: number; lean: number }>;
}

export interface MoveOut {
  yaw: number;
  pitch: number;
  /** Brightness shaping that belongs to the movement, 0..1. */
  level: number;
}

export interface AnimContext {
  light: LightInfo;
  rig: RigInfo;
  /** Cycles since the key went down (beats × rate × speed). */
  cycle: number;
  /** Beats since the key went down. */
  beats: number;
  size: number;
  /** Changes on every press, for random effects. */
  seed: number;
}

export type AnimType = 'move' | 'light' | 'sfx' | 'special';
export interface Animation {
  id: string;
  en: string;
  pt: string;
  type: AnimType;
  /** Cycles per beat at speed 1. */
  rate: number;
  kinds: readonly FixtureKind[];
  attack: number;
  release: number;
  move?(c: AnimContext, o: MoveOut): void;
  level?(c: AnimContext): number;
  /** Zoom multiplier for the beam angle. */
  zoom?(c: AnimContext): number;
  sfx?: SfxKind;
  /** Whole-rig flashes per beat at speed 1; the strobe limiter slows these down. */
  flashes?: number;
  laser?: 'fan' | 'tunnel';
}

const HEADS = ['beam', 'spot', 'wash'] as const;
const NARROW = ['beam', 'spot'] as const;
const LIT = ['beam', 'spot', 'wash', 'strobe'] as const;

/** Aim at a point in the room. */
function lookAt(c: AnimContext, x: number, y: number, z: number, o: MoveOut) {
  const l = c.light, dx = x - l.x, dy = y - l.y, dz = z - l.z;
  o.yaw = Math.atan2(dx, dz);
  o.pitch = Math.atan2(dy, Math.hypot(dx, dz));
}
const side = (c: AnimContext) => (c.light.s < 0 ? -1 : 1);

export const ANIMATIONS: Animation[] = [
  // ------------------------------------------------------------------ movement
  {
    id: 'tornado', en: 'Tornado', pt: 'Tornado', type: 'move', rate: 0.25, kinds: NARROW, attack: 0.15, release: 0.9,
    move(c, o) {
      // The rig itself is the wide top of the funnel: hung beams twist down to a narrow foot that wanders
      // over the deck, and floor beams corkscrew back up. Three bright arms spin around it.
      const l = c.light, spin = TAU * c.cycle, tall = c.rig.cy - c.rig.floor, x0 = c.rig.cx + Math.sin(spin * 0.23) * c.rig.halfWidth * 0.12, z0 = c.rig.cz + 5;
      const around = Math.atan2(l.x - x0, l.y - c.rig.floor), hung = l.y > c.rig.floor + tall * 0.25;
      const h = clamp((l.y - c.rig.floor) / (tall * 2), 0, 1), a = spin * 2 + around * 2, r = tall * (0.08 + 0.16 * h) * c.size;
      if (hung) lookAt(c, x0 + Math.cos(a) * r, c.rig.floor + tall * (0.04 + 0.22 * h), z0 + Math.sin(a) * r, o);
      else lookAt(c, x0 + Math.cos(a + 2) * tall * 0.75 * c.size, c.rig.floor + tall * 2.4, z0 + Math.sin(a + 2) * tall * 0.5, o);
      o.level = 0.3 + 0.7 * (0.5 + 0.5 * Math.cos(around * 3 - spin * 2 + h * 5)) ** 2;
    },
  },
  {
    id: 'swirl', en: 'Swirl', pt: 'Remoinho', type: 'move', rate: 0.25, kinds: HEADS, attack: 0.15, release: 0.9,
    move(c, o) {
      // Two mirrored whirlpools, one on each side, turning in opposite directions.
      const d = side(c), a = d * TAU * c.cycle + Math.abs(c.light.s) * TAU * 1.5;
      const r = 4.5 * c.size;
      lookAt(c, c.rig.cx + d * c.rig.halfWidth * 0.45 + Math.cos(a) * r, c.rig.cy + 1 + Math.sin(a) * r, c.rig.cz + 9, o);
    },
  },
  {
    id: 'sweepLeft', en: 'Sweep left', pt: 'Varrer à esquerda', type: 'move', rate: 0.25, kinds: HEADS, attack: 0.1, release: 0.7,
    move: (c, o) => sweep(c, o, -1),
  },
  {
    id: 'sweepRight', en: 'Sweep right', pt: 'Varrer à direita', type: 'move', rate: 0.25, kinds: HEADS, attack: 0.1, release: 0.7,
    move: (c, o) => sweep(c, o, 1),
  },
  {
    id: 'wave', en: 'Wave', pt: 'Onda', type: 'move', rate: 0.25, kinds: HEADS, attack: 0.15, release: 0.8,
    move(c, o) {
      // Pan stays still so the eye only reads the vertical wave rolling across the rig.
      const w = Math.sin(TAU * (c.cycle - c.light.u * 1.5));
      o.yaw = c.light.s * 0.1;
      o.pitch = 0.18 + 0.52 * w * c.size;
      o.level = 0.4 + 0.6 * (0.5 + 0.5 * w);
    },
  },
  {
    id: 'fan', en: 'Fan', pt: 'Leque', type: 'move', rate: 0.125, kinds: HEADS, attack: 0.15, release: 0.8,
    move(c, o) {
      const e = 0.62 + 0.38 * Math.cos(TAU * c.cycle);
      o.yaw = c.light.s * 1.15 * e * c.size;
      o.pitch = 0.2 + 0.55 * (1 - c.light.s * c.light.s) * e;
    },
  },
  {
    id: 'spiral', en: 'Spiral', pt: 'Espiral', type: 'move', rate: 0.25, kinds: HEADS, attack: 0.15, release: 0.9,
    move(c, o) {
      // A corkscrew that travels along the rig while its radius breathes.
      const a = TAU * (c.cycle - 2.5 * c.light.u), r = (0.18 + 0.34 * (0.5 + 0.5 * Math.sin(TAU * c.cycle * 0.25))) * c.size;
      o.yaw = c.light.s * 0.25 + r * Math.cos(a);
      o.pitch = 0.28 + r * Math.sin(a);
      o.level = 0.35 + 0.65 * smooth(-0.6, 0.8, Math.sin(a));
    },
  },
  {
    id: 'circle', en: 'Circle', pt: 'Círculo', type: 'move', rate: 0.25, kinds: HEADS, attack: 0.15, release: 0.8,
    move(c, o) {
      // Every light draws the same circle at the same time.
      const a = TAU * c.cycle;
      o.yaw = 0.5 * Math.cos(a) * c.size;
      o.pitch = 0.22 + 0.42 * Math.sin(a) * c.size;
    },
  },
  {
    id: 'cross', en: 'Cross', pt: 'Cruzar', type: 'move', rate: 0.125, kinds: HEADS, attack: 0.12, release: 0.8,
    move(c, o) {
      // Neighbours lean opposite ways and scissor through each other.
      const d = c.light.gi % 2 ? 1 : -1;
      o.yaw = d * (0.75 * Math.cos(TAU * c.cycle)) * c.size;
      o.pitch = 0.32;
    },
  },
  {
    id: 'breathe', en: 'Open / close', pt: 'Abrir e fechar', type: 'move', rate: 0.25, kinds: HEADS, attack: 0.12, release: 0.8,
    move(c, o) {
      // Snaps to a single point above the crowd, then bursts open.
      const k = 0.5 - 0.5 * Math.cos(TAU * c.cycle), open = k * k * (3 - 2 * k) * c.size;
      lookAt(c, c.rig.cx, c.rig.cy - 1, c.rig.cz + 12, o);
      o.yaw += (c.light.s * 1.3 - o.yaw) * open;
      o.pitch += (0.55 - o.pitch) * open;
      o.level = 0.45 + 0.45 * open;
    },
    zoom: (c) => 1 + 1.2 * (0.5 - 0.5 * Math.cos(TAU * c.cycle)),
  },
  // -------------------------------------------------------------------- light
  { id: 'strobe', en: 'Strobe', pt: 'Strobe', type: 'light', rate: 4, kinds: LIT, attack: 0, release: 0.08, flashes: 4, level: (c) => (frac(c.cycle) < 0.35 ? 1 : 0) },
  {
    id: 'randomStrobe', en: 'Random strobe', pt: 'Strobe aleatório', type: 'light', rate: 4, kinds: LIT, attack: 0, release: 0.08, flashes: 4,
    level: (c) => (hash(Math.floor(c.cycle), c.light.index + c.seed * 13) < 0.22 && frac(c.cycle) < 0.5 ? 1 : 0),
  },
  {
    id: 'chase', en: 'Chase', pt: 'Perseguição', type: 'light', rate: 0.5, kinds: LIT, attack: 0.02, release: 0.3,
    level: (c) => {
      const x = frac(c.cycle - c.light.u);
      return Math.exp(-x * 7) * smooth(0, 0.015, x);
    },
  },
  { id: 'pulse', en: 'Pulse', pt: 'Pulso', type: 'light', rate: 1, kinds: HEADS, attack: 0, release: 0.35, level: (c) => Math.exp(-frac(c.cycle) * 3.2) },
  { id: 'blinders', en: 'Blinders', pt: 'Blinders', type: 'light', rate: 1, kinds: ['blinder'], attack: 0.07, release: 0.7, level: () => 1 },
  {
    id: 'sparkle', en: 'Sparkle', pt: 'Cintilar', type: 'light', rate: 3, kinds: LIT, attack: 0.02, release: 0.4,
    level: (c) => {
      const t = c.cycle + hash(c.light.index, 3), k = hash(Math.floor(t), c.light.index + c.seed);
      return k < 0.3 ? Math.sin(Math.PI * frac(t)) ** 2 : 0;
    },
  },
  { id: 'oddEven', en: 'Odd / even', pt: 'Ímpar / par', type: 'light', rate: 0.5, kinds: LIT, attack: 0, release: 0.2, level: (c) => (Math.floor(c.cycle * 2) % 2 === c.light.gi % 2 ? 1 : 0) },
  {
    id: 'rise', en: 'Rise', pt: 'Subida', type: 'light', rate: 0.125, kinds: LIT, attack: 0.02, release: 0.25,
    // Fills the rig from the floor up over eight beats and stays full.
    level: (c) => smooth(0, 0.12, clamp(c.cycle, 0, 1) * 1.12 - clamp(c.light.y / (c.rig.top ?? 26), 0, 1)) * (0.4 + 0.6 * clamp(c.cycle, 0, 1)),
  },
  { id: 'hit', en: 'Light hit', pt: 'Golpe de luz', type: 'light', rate: 1, kinds: [...LIT, 'blinder'], attack: 0, release: 0.5, level: (c) => Math.exp(-c.beats * 1.7) },
  // ------------------------------------------------------------------ effects
  { id: 'laserFan', en: 'Laser fan', pt: 'Leque de laser', type: 'sfx', rate: 0.25, kinds: ['laser'], attack: 0.02, release: 0.25, laser: 'fan' },
  { id: 'laserTunnel', en: 'Laser tunnel', pt: 'Túnel de laser', type: 'sfx', rate: 0.25, kinds: ['laser'], attack: 0.02, release: 0.25, laser: 'tunnel' },
  { id: 'flames', en: 'Flames', pt: 'Chamas', type: 'sfx', rate: 1, kinds: [], attack: 0, release: 0.15, sfx: 'flame' },
  { id: 'co2', en: 'CO₂', pt: 'CO₂', type: 'sfx', rate: 1, kinds: [], attack: 0, release: 0.1, sfx: 'co2' },
  { id: 'sparks', en: 'Sparks', pt: 'Faíscas', type: 'sfx', rate: 1, kinds: [], attack: 0.1, release: 0.3, sfx: 'spark' },
  { id: 'confetti', en: 'Confetti', pt: 'Confetti', type: 'sfx', rate: 1, kinds: [], attack: 0, release: 0.1, sfx: 'confetti' },
  { id: 'fireworks', en: 'Fireworks', pt: 'Fogo de artifício', type: 'sfx', rate: 1, kinds: [], attack: 0, release: 0.1, sfx: 'firework' },
];

/** A wave of light that crosses the audience one way. Lights fly back in the dark, never all at once. */
function sweep(c: AnimContext, o: MoveOut, dir: 1 | -1) {
  const x = frac(c.cycle - dir * c.light.u * 0.55), go = clamp(x / 0.8, 0, 1), k = go * go * (3 - 2 * go), back = clamp((x - 0.8) / 0.2, 0, 1);
  const at = back > 0 ? 1 - back : k;
  o.yaw = dir * (at * 2 - 1) * 1.15 * c.size;
  o.pitch = 0.16 + 0.22 * Math.sin(Math.PI * at);
  o.level = smooth(0, 0.08, x) * (1 - smooth(0.72, 0.8, x)) * 0.94 + 0.06;
}

export const ANIM_BY_ID: ReadonlyMap<string, Animation> = new Map(ANIMATIONS.map((a) => [a.id, a]));
