/**
 * Mixes every sounding voice into one state per light, once per frame, without allocating.
 *
 *  - movements add up (each as an offset from the resting aim), then hit the limits of a real head
 *  - intensity: the highest wins
 *  - colour: the newest key that carries a colour wins
 *  - blackout beats everything; the flash governor has the last word on brightness
 */
import type { AnimContext, LightInfo, MoveOut, RigInfo } from './animations';
import { BarDrive, aimOf } from './bar';
import { DEG, angleDelta, clamp, hexToLinear } from './math';
import { paletteColor } from './palettes';
import { FlashGovernor, safeRate } from './strobe';
import type { FixtureKind, Item, RGB } from './types';
import { isFixture } from './types';
import type { Voice } from './voices';

/** Limits of a fast moving head. */
export const MAX_YAW = 200 * DEG;
export const MAX_PITCH_UP = 88 * DEG;
export const MAX_PITCH_DOWN = -72 * DEG;
export const MAX_SPEED = 300 * DEG;
/** While a rhythm effect plays, movement steps back so the rhythm can be seen over it. */
const MOVE_LEVEL = 0.78;
const MOVE_LEVEL_UNDER_RHYTHM = 0.32;

export interface MixInput {
  dt: number;
  time: number;
  beat: number;
  bpm: number;
  voices: readonly Voice[];
  ambience: number;
  /** Master controls from the arrow keys. */
  speed: number;
  intensity: number;
  blackout: boolean;
  safeStrobe: boolean;
}

export class Mixer {
  lights: LightInfo[] = [];
  items: Item[] = [];
  rig: RigInfo = { cx: 0, cy: 10, cz: 0, floor: 0, halfWidth: 20 };
  yaw = new Float32Array(0);
  pitch = new Float32Array(0);
  level = new Float32Array(0);
  zoom = new Float32Array(0);
  color = new Float32Array(0);
  /** Mean output, 0..1, after safety. Drives exposure, crowd and screens. */
  total = 0;
  /** How energetic the current playing is, smoothed, 0..1. */
  energy = 0;
  /** Gain applied by blackout and the flash governor; screens and effects follow it too. */
  gate = 1;
  /** Extra brightness from pyro and screens, reported by the renderer side for the governor. */
  extraLight = 0;
  /** Groups that are switched off, and `strips` for the LED lines. */
  muted: ReadonlySet<string> = new Set();
  readonly bar = new BarDrive();

  private vYaw = new Float32Array(0);
  private vPitch = new Float32Array(0);
  private governor = new FlashGovernor();
  private perLight: FlashGovernor[] = [];
  private ctx: AnimContext = { light: null as unknown as LightInfo, rig: this.rig, cycle: 0, beats: 0, size: 1, seed: 0 };
  private mo: MoveOut = { yaw: 0, pitch: 0, level: 1 };
  private rgb: RGB = [0, 0, 0];

  setRig(all: readonly Item[], rig: RigInfo) {
    if (rig.bar !== this.rig.bar) this.bar.settle();
    const old = new Map(this.items.map((it, i) => [it.id, [this.yaw[i], this.pitch[i], this.level[i], ...this.color.subarray(i * 3, i * 3 + 3)]]));
    this.items = all.filter((i) => isFixture(i.kind));
    this.rig = this.ctx.rig = rig;
    const n = this.items.length;
    const order = this.items.map((it, index) => ({ it, index })).sort((a, b) => a.it.p[0] - b.it.p[0] || a.it.p[1] - b.it.p[1]);
    const groups = new Map<string, number>();
    const groupRank = new Map<number, number>();
    const rank = new Map<number, number>();
    order.forEach(({ it, index }, k) => {
      rank.set(index, k);
      const g = groups.get(it.group) ?? 0;
      groupRank.set(index, g);
      groups.set(it.group, g + 1);
    });
    this.lights = this.items.map((it, index) => {
      // Position along the rig comes from real metres, so mirrored lights move as mirror images.
      const s = clamp((it.p[0] - rig.cx) / rig.halfWidth, -1, 1);
      return {
        index, kind: it.kind as FixtureKind, group: it.group, x: it.p[0], y: it.p[1], z: it.p[2], s, u: (s + 1) / 2,
        gi: groupRank.get(index) ?? 0, gn: groups.get(it.group) ?? 1, homeYaw: (it.aim?.[0] ?? 0) * DEG, homePitch: (it.aim?.[1] ?? 0) * DEG,
      };
    });
    this.yaw = Float32Array.from(this.lights, (l) => l.homeYaw);
    this.pitch = Float32Array.from(this.lights, (l) => l.homePitch);
    this.vYaw = new Float32Array(n);
    this.vPitch = new Float32Array(n);
    this.level = new Float32Array(n);
    this.zoom = new Float32Array(n).fill(1);
    this.color = new Float32Array(n * 3);
    this.perLight = this.lights.map(() => new FlashGovernor());
    // Lights that were already there keep their pose, so editing the stage never makes them jump.
    this.items.forEach((it, i) => {
      const o = old.get(it.id);
      if (o) { this.yaw[i] = o[0]; this.pitch[i] = o[1]; this.level[i] = o[2]; this.color.set(o.slice(3), i * 3); }
    });
  }

  update(q: MixInput) {
    const { voices, dt } = q, ctx = this.ctx, mo = this.mo, { bar, hold, still, solo } = this.rig;
    if (bar) this.bar.update(bar, q);
    let rhythm = 0, busy = 0;
    for (const v of voices) {
      if (v.anim.type === 'light' && v.anim.id !== 'blinders' && !(bar && (v.anim.id === 'strobe' || v.anim.id === 'hit'))) rhythm = Math.max(rhythm, v.env);
      busy = Math.max(busy, v.anim.type === 'sfx' ? 0 : v.env);
    }
    const moveLevel = MOVE_LEVEL + (MOVE_LEVEL_UNDER_RHYTHM - MOVE_LEVEL) * rhythm;
    let sum = 0;
    for (let i = 0; i < this.lights.length; i++) {
      const l = this.lights[i], head = l.kind === 'beam' || l.kind === 'spot' || l.kind === 'wash', onBar = l.group === bar?.group, fast = onBar || !!still?.includes(l.group), stays = onBar ? bar!.hold : hold?.[l.group];
      let dYaw = 0, dPitch = 0, level = 0, zoom = this.items[i].s[0], colorOrder = -1, fixed: string | null = null;
      ctx.light = l;
      for (const v of voices) {
        if (v.env <= 0 || !v.anim.kinds.includes(l.kind) || (v.layer.groups.length > 0 && !v.layer.groups.includes(l.group))) continue;
if (solo?.[v.anim.id] && !solo[v.anim.id].includes(l.group)) continue;
        const speed = v.layer.speed * q.speed;
        const safe = q.safeStrobe && v.anim.flashes ? safeRate(v.anim.flashes, speed, q.bpm) : 1;
        ctx.beats = Math.max(0, q.beat - v.startBeat);
        ctx.cycle = v.travel * v.anim.rate * safe;
        ctx.size = v.layer.size;
        ctx.seed = v.seed;
        if (v.anim.move) {
          mo.yaw = l.homeYaw;
          mo.pitch = l.homePitch;
          mo.level = 1;
          v.anim.move(ctx, mo);
          if (!fast) { dYaw += angleDelta(l.homeYaw, mo.yaw) * v.env; dPitch += (mo.pitch - l.homePitch) * v.env; }
          level = Math.max(level, mo.level * v.env * moveLevel);
          if (v.anim.zoom && !fast) zoom *= 1 + (v.anim.zoom(ctx) - 1) * v.env;
        } else if (v.anim.level) level = Math.max(level, v.anim.level(ctx) * v.env);
        if (v.layer.color && v.order > colorOrder) {
          colorOrder = v.order;
          fixed = v.layer.color;
        }
      }
      // Under a rhythm what stays on steps back, so the rhythm can be seen over it.
      if (stays !== undefined) level = Math.max(level, stays * (1 - 0.75 * rhythm));
      if (onBar) {
        // Mirrors, not motors: the beam is where the shape needs it, on every frame.
        aimOf(bar!, l, this.bar.t, mo);
        this.yaw[i] = mo.yaw; this.pitch[i] = mo.pitch;
      } else if (fast) { this.yaw[i] = l.homeYaw; this.pitch[i] = l.homePitch; }
      else if (head) {
        // At rest the rig glows softly and drifts, so the stage never looks switched off.
        level = Math.max(level, (l.kind === 'wash' ? 0.2 : (this.rig.rest ?? 0.2)) * (1 - busy));
        const drift = (this.rig.rest ? 0.012 : 0.05) * (1 - busy);
        dYaw += drift * Math.sin(q.time * 0.31 + l.s * 4);
        dPitch += drift * Math.sin(q.time * 0.23 + l.gi);
        this.steer(i, clamp(l.homeYaw + dYaw, -MAX_YAW, MAX_YAW), clamp(l.homePitch + dPitch, MAX_PITCH_DOWN, MAX_PITCH_UP), dt);
      }
      if (q.safeStrobe) level = this.perLight[i].limit(level, q.time);
      if (this.muted.has(l.group)) level = 0;
      this.level[i] = level * q.intensity;
      this.zoom[i] = zoom;
      sum += this.level[i] * (l.kind === 'strobe' || l.kind === 'blinder' ? 2 : 1);

      const item = this.items[i], c = fixed ?? item.color;
      const t = this.rgb;
      if (l.kind === 'blinder') t[0] = 1, t[1] = 0.62, t[2] = 0.3;
      else if (c) { const h = hexToLinear(c); t[0] = h[0]; t[1] = h[1]; t[2] = h[2]; }
      else if (l.kind === 'strobe') t[0] = 0.92, t[1] = 0.96, t[2] = 1;
      else paletteColor(q.ambience, colorPhase(l) + q.beat * 0.008, t);
      if (onBar && !fixed) for (let ch = 0; ch < 3; ch++) t[ch] += (1 - t[ch]) * this.bar.white;
      const k = 1 - Math.exp(-dt * 16);
      for (let ch = 0; ch < 3; ch++) this.color[i * 3 + ch] += (t[ch] - this.color[i * 3 + ch]) * k;
    }
    const raw = clamp((sum / Math.max(1, this.lights.length)) * 1.15 + this.extraLight + (bar ? this.bar.flash * 0.2 : 0), 0, 1);
    let gate = q.blackout ? 0 : 1;
    if (q.safeStrobe) {
      const allowed = this.governor.limit(raw * gate, q.time);
      if (raw > 1e-3) gate = Math.min(gate, allowed / raw);
    }
    this.gate = gate;
    for (let i = 0; i < this.level.length; i++) this.level[i] *= gate;
    this.total = raw * gate;
    this.energy += (clamp(raw * 1.6 + voices.length * 0.06, 0, 1) - this.energy) * (1 - Math.exp(-dt * 1.4));
  }

  /** Critically damped motor with a top speed: it answers on the next frame but cannot teleport. */
  private steer(i: number, yaw: number, pitch: number, dt: number) {
    const w = 15, steps = dt > 0.02 ? 2 : 1, h = dt / steps;
    for (let k = 0; k < steps; k++) {
      this.vYaw[i] = clamp(this.vYaw[i] + (w * w * (yaw - this.yaw[i]) - 2 * w * this.vYaw[i]) * h, -MAX_SPEED, MAX_SPEED);
      this.vPitch[i] = clamp(this.vPitch[i] + (w * w * (pitch - this.pitch[i]) - 2 * w * this.vPitch[i]) * h, -MAX_SPEED, MAX_SPEED);
      this.yaw[i] += this.vYaw[i] * h;
      this.pitch[i] += this.vPitch[i] * h;
    }
  }
}

/** Neighbouring zones get different palette colours; lights inside a zone stay together. */
function colorPhase(l: LightInfo): number {
  let h = 0;
  for (let i = 0; i < l.group.length; i++) h = (h * 31 + l.group.charCodeAt(i)) % 997;
  return (h % 3) / 3 + Math.abs(l.s) * 0.22;
}
