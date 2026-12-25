/** Flames, CO₂, sparks, confetti and fireworks. Simulated on the CPU in fixed pools, drawn instanced. */
import * as THREE from 'three';
import { hexToLinear } from '../core/math';
import type { Item, RGB, SfxKind } from '../core/types';
import { LIGHTS_GLSL } from './glsl';
import type { Uniforms } from './lit';
import { Instances } from './sprites';

const PRE = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor } as const;

/** Soft sprites drawn into the half-resolution volume buffer: fire (kind 1) and smoke (kind 0). */
function puffMaterial(shared: Uniforms) {
  return new THREE.ShaderMaterial({
    uniforms: shared, ...PRE,
    vertexShader: /* glsl */ `
      ${LIGHTS_GLSL}
      attribute vec4 iPos, iInfo; // info: age 0..1, seed, kind, stretch
      varying vec2 vP; varying vec4 vI; varying vec3 vL; varying float vZ; varying vec3 vW;
      void main() {
        vec3 to = normalize(cameraPosition - iPos.xyz), r = normalize(cross(vec3(0, 1, 0), to)), u = mix(cross(to, r), vec3(0, 1, 0), step(0.5, iInfo.z));
        vW = iPos.xyz + (r * position.x + u * position.y * iInfo.w) * iPos.w;
        vP = position.xy; vI = iInfo; vL = vec3(0.0);
        if (iInfo.z < 0.5) {
          vec3 L, E; float shadow; vL = ambientAt(iPos.xyz) * 30.0 + uAmbient * 20.0;
          FOR_LIGHTS(iPos.xyz, if (spotAt(li, iPos.xyz, vec3(0.0), L, E, shadow)) vL += E * 0.5;)
          for (int i = 0; i < uPointCount; i++) vL += pointAt(i, vW, L) * 0.6;
          for (int i = 0; i < uScreenCount; i++) vL += screenAt(i, vW, vec3(0.0), L) * 0.8;
          // Dense vapour scatters light many times, so it saturates softly instead of burning out.
          vL *= 2.4 / (2.4 + max(vL.r, max(vL.g, vL.b)));
        }
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); vZ = distance(cameraPosition, vW);
      }`,
    fragmentShader: /* glsl */ `
      precision highp sampler3D; uniform sampler3D uNoise; uniform sampler2D uHalfDepth; uniform vec3 uCamForward; uniform float uUseDepth, uClipY, uTime;
      varying vec2 vP; varying vec4 vI; varying vec3 vL, vW; varying float vZ;
      void main() {
        float r2 = dot(vP, vP); if (r2 > 1.0 || vW.y < uClipY) discard;
        float soft = 1.0;
        if (uUseDepth > 0.5) {
          float z = texelFetch(uHalfDepth, ivec2(gl_FragCoord.xy), 0).r;
          float T = z / max(dot(normalize(vW - cameraPosition), uCamForward), 1e-4);
          soft = clamp((T - vZ) / 0.5, 0.0, 1.0);
        }
        float age = vI.x;
        // Hidden, burnt out or past the edge whatever the noise says: skip the noise.
        if (soft <= 0.0 || (vI.z < 0.5 && (1.0 - r2) * 1.9 - 0.3 - 0.3 * age < 0.05)) discard;
        if (vI.z > 0.5) {
          // Fire: noise eats the sprite away as it ages, and the colour cools from white to deep red.
          // Sampled in the air, not on the sprite, so neighbouring sprites melt into one body of flame.
          vec3 q = vW * vec3(0.62, 0.24, 0.62) - vec3(0.0, uTime * 2.3, 0.0);
          float n = texture(uNoise, q).r, m = texture(uNoise, q * 2.7 + n * 0.4).g;
          float body = (1.0 - r2) * 1.05 - (0.3 + 1.1 * age) * (1.95 - 1.75 * n - 1.05 * m);
          float a = smoothstep(0.1, 0.5, body) * soft, heat = clamp(body * 0.9 + 0.28 - age * 0.6 + (n - 0.5) * 2.1 + (m - 0.5) * 1.3, 0.0, 1.0);
          vec3 c = mix(vec3(0.9, 0.05, 0.004), vec3(1.0, 0.3, 0.035), smoothstep(0.0, 0.4, heat));
          c = mix(c, vec3(1.0, 0.6, 0.2), smoothstep(0.6, 1.0, heat));
          gl_FragColor = vec4(c * a * (0.12 + 1.5 * heat * heat * heat) * (1.0 - age * 0.55), a * 0.36);
        } else {
          vec3 q = vW * vec3(0.42, 0.26, 0.42) - vec3(0.0, uTime * 1.5, 0.0);
          float n = texture(uNoise, q).r, m = texture(uNoise, q * 1.9 + n * 0.35).g;
          float a = smoothstep(0.05, 0.6, (1.0 - r2) * (0.1 + 1.0 * n + 0.8 * m) - 0.3 - 0.3 * age) * (1.0 - age) * (1.0 - age) * (1.0 - age) * smoothstep(0.0, 0.04, age) * soft * 0.42;
          gl_FragColor = vec4(vL * (0.2 + 1.0 * m * m + 0.45 * n) * (0.75 + 0.25 * vP.y) * a, a);
        }
      }`,
  });
}
/** Sparks and firework stars: short streaks along their own velocity. */
function streakMaterial(shared: Uniforms) {
  return new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 iPos, iVel; attribute vec3 iColor; uniform float uPixel, uClipY; varying vec2 vP; varying vec3 vC;
      void main() {
        if (iPos.y < uClipY) { gl_Position = vec4(2.0); return; }
        vec3 to = cameraPosition - iPos.xyz; float dist = length(to), sp = length(iVel.xyz); vec3 d = iVel.xyz / max(sp, 1e-3);
        float w = max(iPos.w, dist * uPixel * 0.9), len = max(w, sp * iVel.w);
        vC = iColor * iPos.w / w; vP = position.xy;
        gl_Position = projectionMatrix * viewMatrix * vec4(iPos.xyz + d * (position.y - 0.8) * len + normalize(cross(d, to)) * position.x * w, 1.0);
      }`,
    fragmentShader: /* glsl */ `varying vec2 vP; varying vec3 vC; void main() { float t = vP.y * 0.5 + 0.5; gl_FragColor = vec4(vC * exp(-vP.x * vP.x * 4.0) * t * t * smoothstep(1.0, 0.85, t) * 1.6, 0.0); }`,
  });
}
function confettiMaterial(shared: Uniforms) {
  return new THREE.ShaderMaterial({
    uniforms: shared, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      ${LIGHTS_GLSL}
      attribute vec4 iPos; attribute vec3 iColor; varying vec3 vC, vW;
      void main() {
        float s = iPos.w, t = uTime * (5.0 + 5.0 * fract(s * 7.0)) + s * 40.0, u = uTime * 2.3 + s * 90.0;
        vec3 a = vec3(cos(u), 0.0, sin(u)), b = normalize(vec3(-sin(u) * cos(t), sin(t), cos(u) * cos(t))), n = cross(a, b);
        vW = iPos.xyz + a * position.x * 0.05 + b * position.y * 0.085;
        float shadow; vec3 L, E, l = ambientAt(iPos.xyz) + 0.004;
        FOR_LIGHTS(iPos.xyz, if (spotAt(li, iPos.xyz, vec3(0.0), L, E, shadow)) l += E * abs(dot(L, n));)
        for (int i = 0; i < uPointCount; i++) { E = pointAt(i, iPos.xyz, L); l += E * abs(dot(L, n)); }
        for (int i = 0; i < uScreenCount; i++) { E = screenAt(i, iPos.xyz, vec3(0.0), L); l += E * abs(dot(L, n)); }
        vC = iColor * l * 1.5; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
    fragmentShader: /* glsl */ `varying vec3 vC, vW; uniform float uClipY; void main() { if (vW.y < uClipY) discard; gl_FragColor = vec4(vC, 1.0); }`,
  });
}

/** Fixed-size particle pool, structure of arrays, swap-removal. */
class Pool {
  n = 0;
  readonly f: Float32Array;
  constructor(readonly cap: number) { this.f = new Float32Array(cap * 16); }
  /** Layout: x y z size, vx vy vz drag, age life seed kind, r g b gravity. */
  add(x: number, y: number, z: number, size: number, vx: number, vy: number, vz: number, drag: number, life: number, kind: number, r: number, g: number, b: number, gravity: number) {
    if (this.n >= this.cap) return;
    this.f.set([x, y, z, size, vx, vy, vz, drag, 0, life, Math.random(), kind, r, g, b, gravity], this.n++ * 16);
  }
  step(dt: number, floor: number) {
    const f = this.f;
    for (let i = 0; i < this.n; i++) {
      let o = i * 16;
      f[o + 8] += dt;
      if (f[o + 8] >= f[o + 9]) { this.n--; f.copyWithin(o, this.n * 16, this.n * 16 + 16); i--; continue; }
      const k = Math.exp(-f[o + 7] * dt);
      f[o + 4] *= k; f[o + 5] = f[o + 5] * k - f[o + 15] * dt; f[o + 6] *= k;
      f[o] += f[o + 4] * dt; f[o + 1] += f[o + 5] * dt; f[o + 2] += f[o + 6] * dt;
      if (f[o + 1] < floor && f[o + 5] < 0) { f[o + 1] = floor; f[o + 5] *= -0.25; f[o + 4] *= 0.6; f[o + 6] *= 0.6; }
    }
  }
}

interface Shell { x: number; y: number; z: number; vx: number; vy: number; vz: number; fuse: number; color: RGB; style: number; power: number }
export interface Emitter { x: number; y: number; z: number; dx: number; dy: number; dz: number; kind: SfxKind; s: number }
/** A light source created by an effect, handed to the renderer every frame. */
export interface PointLight { x: number; y: number; z: number; radius: number; r: number; g: number; b: number }

export class Particles {
  private puffs = new Pool(2200);
  private streaks = new Pool(7000);
  private paper = new Pool(3600);
  private shells: Shell[] = [];
  private flashes: (PointLight & { age: number; life: number })[] = [];
  private emitters: Emitter[] = [];
  /** Emission debt per emitter so rates do not depend on the frame rate. */
  private debt: Float32Array = new Float32Array(0);
  private flameLevel: Float32Array = new Float32Array(0);
  readonly puffDraw: Instances;
  readonly streakDraw: Instances;
  readonly paperDraw: Instances;
  /** Called when something should be heard. */
  onSound: ((kind: SfxKind | 'burst', x: number, z: number) => void) | null = null;
  private order: { i: number; d: number }[] = [];

  constructor(shared: Uniforms) {
    this.puffDraw = new Instances(2200, { iPos: 4, iInfo: 4 }, puffMaterial(shared));
    this.streakDraw = new Instances(7000, { iPos: 4, iVel: 4, iColor: 3 }, streakMaterial(shared));
    this.paperDraw = new Instances(3600, { iPos: 4, iColor: 3 }, confettiMaterial(shared));
  }
  setItems(items: readonly Item[], up: (i: Item) => [number, number, number]) {
    this.emitters = items.filter((i) => ['flame', 'co2', 'spark', 'confetti', 'firework'].includes(i.kind)).map((i) => {
      const d = up(i), h = i.kind === 'confetti' ? 0.95 : i.kind === 'co2' ? 0.6 : 0.42;
      return { x: i.p[0] + d[0] * h, y: i.p[1] + d[1] * h, z: i.p[2] + d[2] * h, dx: d[0], dy: d[1], dz: d[2], kind: i.kind as SfxKind, s: i.s[0] };
    });
    this.debt = new Float32Array(this.emitters.length);
    this.flameLevel = new Float32Array(this.emitters.length);
  }
  clear() {
    this.puffs.n = this.streaks.n = this.paper.n = 0;
    this.shells = [];
    this.flashes = [];
  }

  /** `level(kind, emitter index, side)` says how strongly each machine is firing right now (0..1). */
  update(dt: number, floor: number, level: (e: Emitter, i: number) => number, color: (i: number) => RGB) {
    const R = Math.random;
    this.emitters.forEach((e, i) => {
      const on = level(e, i), was = this.flameLevel[i];
      this.flameLevel[i] = on;
      if (on <= 0.01) { if (e.kind !== 'firework') this.debt[i] = 0; else this.debt[i] = Math.max(0, this.debt[i] - dt); return; }
      if (was <= 0.01) this.onSound?.(e.kind, e.x, e.z);
      if (e.kind === 'firework') {
        // One shell when the key goes down, then a steady volley while it is held.
        this.debt[i] -= dt;
        if (this.debt[i] <= 0) { this.debt[i] = 0.75 + R() * 0.7; this.launch(e, color(Math.floor(R() * 6))); }
        return;
      }
      const rate = { flame: 105, co2: 58, spark: 260, confetti: 260 }[e.kind];
      this.debt[i] += rate * dt * on;
      while (this.debt[i] >= 1) {
        this.debt[i]--;
        const j = (a: number) => (R() - 0.5) * a, back = R() * dt;
        const q = e.s;
        if (e.kind === 'flame') { const v = (12.5 + R() * 6 + 3.5 * Math.sin(i * 2.4) * Math.sin(this.puffs.n * 0.013 + i)) * q; this.puffs.add(e.x + e.dx * v * back, e.y + e.dy * v * back, e.z + e.dz * v * back, (0.2 + R() * 0.26) * (0.4 + 0.6 * q), e.dx * v + j(1.9), e.dy * v + j(5), e.dz * v + j(1.9), 1.9, 0.62 + R() * 0.3, 1, 0, 0, 0, -5); }
        else if (e.kind === 'co2') { const v = 21 + R() * 5; this.puffs.add(e.x + e.dx * v * back, e.y + e.dy * v * back, e.z + e.dz * v * back, 0.3, e.dx * v + j(1.6), e.dy * v + j(2), e.dz * v + j(1.6), 3.0, 1.2 + R() * 0.8, 0, 0, 0, 0, 0.8); }
        else if (e.kind === 'spark') { const v = (8.5 + R() * 6) * Math.sqrt(q), h = 2.6 + R() * 1.6; this.streaks.add(e.x, e.y, e.z, 0.024, e.dx * v + j(1.5), e.dy * v, e.dz * v + j(1.5), 0.5, 0.7 + R() * 0.7, 0, 1.9 * h, 1.05 * h, 0.42 * h, 7); }
        else { const v = (17 + R() * 17) * q, p = [[1, 0.12, 0.1], [1, 0.72, 0.15], [0.12, 0.45, 1], [0.95, 0.95, 0.95], [1, 0.2, 0.55], [0.15, 0.9, 0.35]][Math.floor(R() * 6)]; this.paper.add(e.x, e.y, e.z, 1, e.dx * v + j(9), e.dy * v + j(6), e.dz * v + j(9), 1.5, 6 + R() * 4, 0, p[0], p[1], p[2], 2.1); }
      }
    });
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      s.fuse -= dt; s.vy -= 9.8 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      this.streaks.add(s.x, s.y, s.z, 0.05, s.vx * 0.3, s.vy * 0.3, s.vz * 0.3, 1, 0.45, 0, 2.4, 1.3, 0.5, 2);
      if (s.fuse <= 0) { this.shells.splice(i, 1); this.burst(s); }
    }
    this.puffs.step(dt, 0.1);
    this.streaks.step(dt, floor);
    this.paper.step(dt, 0.02);
    for (let i = this.flashes.length - 1; i >= 0; i--) if ((this.flashes[i].age += dt) > this.flashes[i].life) this.flashes.splice(i, 1);
  }
  private launch(e: Emitter, color: RGB) {
    // Big shells do not climb as much higher as they open wider.
    const R = Math.random, q = e.s, lift = q > 1 ? Math.sqrt(q) * 0.8 + 0.2 : q, style = Math.floor(R() * 4);
    // Low ceilings get a small burst straight over the booth instead of a shell.
    if (q < 0.4) { this.burst({ x: e.x + (R() - 0.5) * 7, y: e.y + 2.6, z: e.z + R() * 5, vx: 0, vy: 0, vz: 0, fuse: 0, color, style, power: q }); return; }
    this.shells.push({ x: e.x, y: e.y, z: e.z, vx: ((R() - 0.5) * 9 + e.dx * 8) * lift, vy: (31 + R() * 7) * lift, vz: ((R() - 0.5) * 6 - 2) * lift, fuse: 1.55 + R() * 0.35, color, style, power: q });
  }
  private burst(s: Shell) {
    const big = Math.sqrt(Math.max(1, s.power)), n = Math.round(210 * Math.min(1.45, big)), R = Math.random, c = s.color, gold = hexToLinear('#ffcf7a');
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996, q = Math.sqrt(1 - y * y), inner = s.style === 1 && i % 3 === 0;
      let v = (15 + R() * 2.2) * (inner ? 0.5 : 1) * s.power, dy = y;
      if (s.style === 2) { v *= 0.72 + R() * 0.2; }
      if (s.style === 3) dy = y * 0.25;
      const k = inner || s.style === 2 ? gold : c, b = 9;
      this.streaks.add(s.x, s.y, s.z, 0.085 * (0.35 + 0.65 * s.power), Math.cos(a) * q * v + s.vx * 0.3, dy * v, Math.sin(a) * q * v, s.style === 2 ? 0.85 : 1.25, ((s.style === 2 ? 3 : 1.7) + R() * 0.5) * Math.sqrt(big), 1, k[0] * b + 0.4, k[1] * b + 0.4, k[2] * b + 0.4, s.style === 2 ? 4.2 : 3);
    }
    this.flashes.push({ x: s.x, y: s.y, z: s.z, radius: 6, r: (c[0] * 2600 + 700) * s.power ** 2, g: (c[1] * 2600 + 700) * s.power ** 2, b: (c[2] * 2600 + 700) * s.power ** 2, age: 0, life: 1.3 });
    this.onSound?.('burst', s.x, s.z);
  }

  /** Lights cast by fire, sparks and bursts. Neighbouring machines are merged so the list stays short. */
  collectLights(out: PointLight[], max: number, time: number) {
    for (const f of this.flashes) if (out.length < max) { const k = (1 - f.age / f.life) ** 2; out.push({ ...f, r: f.r * k, g: f.g * k, b: f.b * k }); }
    for (const kind of ['flame', 'spark'] as const) {
      const cells = new Map<number, { x: number; y: number; z: number; w: number }>();
      this.emitters.forEach((e, i) => {
        const l = this.flameLevel[i];
        if (e.kind !== kind || l < 0.02) return;
        const key = Math.round(e.x / 9), c = cells.get(key) ?? { x: 0, y: 0, z: 0, w: 0 };
        c.x += e.x * l; c.y += (e.y + e.dy * (kind === 'flame' ? 3.6 : 1.5)) * l; c.z += (e.z + e.dz * 3) * l; c.w += l;
        cells.set(key, c);
      });
      for (const [key, c] of cells) if (out.length < max) {
        const flicker = 0.82 + 0.18 * Math.sin(time * 31 + key * 5) * Math.sin(time * 17 + key), p = (kind === 'flame' ? 150 : 14) * c.w * flicker;
        out.push({ x: c.x / c.w, y: c.y / c.w, z: c.z / c.w, radius: 1.8, r: p, g: p * 0.36, b: p * 0.06 });
      }
    }
  }
  /** Rough brightness of everything burning, for the flash limiter. */
  glow() {
    let g = 0;
    for (const f of this.flashes) g += 0.12 * (1 - f.age / f.life);
    let flames = 0;
    this.emitters.forEach((e, i) => { if (e.kind === 'flame') flames += this.flameLevel[i]; });
    return Math.min(0.5, g + flames * 0.012);
  }

  upload(cam: THREE.Vector3) {
    const p = this.puffs, pd = this.puffDraw, ord = this.order;
    ord.length = p.n;
    for (let i = 0; i < p.n; i++) { const o = i * 16, e = (ord[i] ??= { i: 0, d: 0 }); e.i = i; e.d = (p.f[o] - cam.x) ** 2 + (p.f[o + 1] - cam.y) ** 2 + (p.f[o + 2] - cam.z) ** 2; }
    ord.sort((a, b) => b.d - a.d);
    for (let k = 0; k < p.n; k++) {
      const o = ord[k].i * 16, a = p.f[o + 8] / p.f[o + 9], fire = p.f[o + 11] > 0.5;
      const size = fire ? p.f[o + 3] * (0.8 + 3.1 * Math.pow(a, 0.75)) : p.f[o + 3] * (1 + 8.5 * Math.sqrt(a));
      pd.arrays.iPos.set([p.f[o], p.f[o + 1], p.f[o + 2], size], k * 4);
      pd.arrays.iInfo.set([a, p.f[o + 10], p.f[o + 11], fire ? 1.75 - 0.6 * a : 1], k * 4);
    }
    pd.count = p.n; pd.commit();
    const s = this.streaks, sd = this.streakDraw;
    for (let i = 0; i < s.n; i++) {
      const o = i * 16, a = s.f[o + 8] / s.f[o + 9], star = s.f[o + 11] > 0.5;
      let k = (1 - a) ** (star ? 1.2 : 1.6);
      if (star && a > 0.45) k *= 0.45 + 0.55 * Math.abs(Math.sin(s.f[o + 10] * 90 + a * 70));
      sd.arrays.iPos.set([s.f[o], s.f[o + 1], s.f[o + 2], s.f[o + 3]], i * 4);
      sd.arrays.iVel.set([s.f[o + 4], s.f[o + 5], s.f[o + 6], star ? 0.075 : 0.022], i * 4);
      sd.arrays.iColor.set([s.f[o + 12] * k, s.f[o + 13] * k, s.f[o + 14] * k], i * 3);
    }
    sd.count = s.n; sd.commit();
    const c = this.paper, cd = this.paperDraw;
    for (let i = 0; i < c.n; i++) {
      const o = i * 16;
      cd.arrays.iPos.set([c.f[o] + 0.25 * Math.sin(c.f[o + 8] * 2 + c.f[o + 10] * 30), c.f[o + 1], c.f[o + 2], c.f[o + 10]], i * 4);
      cd.arrays.iColor.set([c.f[o + 12], c.f[o + 13], c.f[o + 14]], i * 3);
    }
    cd.count = c.n; cd.commit();
  }
}
