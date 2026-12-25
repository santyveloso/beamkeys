/**
 * The world on M: every stage of the game as a small model on its own piece of land, playing along with your keys.
 * Neutral dark stone in between, so the light and the ground of each place stand out.
 */
import * as THREE from 'three';
import { VoiceBank, type Voice } from '../core/voices';
import { Mixer } from '../core/mixer';
import { phaseOf } from '../core/daytime';
import { AMBIENCES } from '../core/palettes';
import { aimToDir, clamp, hash, hexToLinear, lerp, smooth } from '../core/math';
import type { Item, RGB, ShowDoc, StageId } from '../core/types';
import { Instances } from '../render/sprites';
import { BARE, HOUSE, STAGE_IDS, VENUES } from '../stages';
import file from '../assets/map.bin?url';
import { ROADS, SPOTS, WORLD, height, roadLine, route } from './land';

interface Head { id: StageId; min: RGB; size: number; verts: number; tris: number; lamps: Item[]; pos: number; look: number; index: number }
interface Place { id: StageId; mesh: THREE.Mesh; mixer: Mixer; lamps: Item[]; k: number; origin: THREE.Vector3; u: Record<string, THREE.IUniform>; delay: number; warm: number }
export interface AtlasFrame { dt: number; time: number; beat: number; bpm: number; voices: readonly Voice[]; ambience: number; speed: number; intensity: number; blackout: boolean; safeStrobe: boolean; hour: number | null }
const N = STAGE_IDS.length, COLS = 5, ROWS = 5, TILE = 720;
/** Milliseconds without a single byte before the download of the map counts as dead. */
const PATIENCE = 15000;
const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;

/** Pieces of the world that can sink on their own: which piece a vertex belongs to (-1: none) and how far it is from the cut. Off, it costs one comparison. */
export const PIECES = N + 20;
/** Everything there is to find leaves one hole in the pass. */
export const PIERCED = N - BARE.length + 3;
const SINK = /* glsl */ `
  attribute vec2 aCell; uniform float uBack, uPress[${PIECES}]; varying float vEdge, vFar;
  float sink() { vEdge = aCell.y; vFar = aCell.x < -0.5 ? 1.0 : 0.0; return uBack <= 0.0 ? 0.0 : vFar > 0.5 ? uBack * uBack * 190.0 : uPress[int(aCell.x + 0.5)]; }`;
const CUT = /* glsl */ `
  varying float vEdge, vFar; uniform float uBack;
  void cut() { if (uBack > 0.0 && (vEdge < 1.5 * smoothstep(0.0, 0.3, uBack) || (vFar > 0.5 && uBack > 0.62))) discard; }
  float gone() { return uBack > 0.0 && vFar > 0.5 ? 1.0 - smoothstep(0.1, 0.6, uBack) : 1.0; }`;
/** Light on every surface: a weak moon over everything, and one hard coloured light with its own shadows per place. */
export const MOON = new THREE.Vector3(-0.72, 0.42, 0.5).normalize();
export const LIGHT = /* glsl */ `
  uniform vec4 uCard; uniform vec3 uCardL, uCardX, uCardY, uHole[${PIERCED}];
  /** A pierced card held up to a light: how much it hides, and what its holes let through. */
  vec2 card(vec3 p) {
    if (uCard.w <= 0.0) return vec2(0.0); vec3 n = cross(uCardX, uCardY), d = p - uCardL; float t = dot(uCard.xyz - uCardL, n) / dot(d, n); if (t <= 0.0 || t >= 0.999) return vec2(0.0);
    vec3 q = uCardL + d * t - uCard.xyz; vec2 c = vec2(dot(q, uCardX), dot(q, uCardY)), e = abs(c) - vec2(108.0, 163.0); float a = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - 12.0; if (a > 14.0) return vec2(0.0);
    float o = 0.0; for (int i = 0; i < ${PIERCED}; i++) { vec2 h = abs(c - uHole[i].xy); float k = max(max(h.x, h.y), length(h) * 0.86) - uHole[i].z; o += uHole[i].z > 0.0 ? smoothstep(1.7, -1.2, k) + 0.16 * exp(-max(k, 0.0) * 0.22) : 0.0; }
    return vec2(smoothstep(10.0, -4.0, a), o) * uCard.w;
  }
  #define MOON vec3(${MOON.toArray().map((v) => v.toFixed(4)).join(', ')})
  uniform vec4 uAt[${N}]; uniform vec3 uSun[${N}], uTone[${N}]; uniform mat4 uCast[${N}]; uniform sampler2D uShade;
  float shadeAt(int i, vec3 p) {
    vec4 q = uCast[i] * vec4(p, 1.0); vec3 c = q.xyz * 0.5 + 0.5; if (min(c.x, c.y) < 0.004 || max(c.x, c.y) > 0.996) return 1.0;
    vec2 o = vec2(float(i % ${COLS}), float(i / ${COLS})), px = vec2(1.0 / ${(COLS * TILE).toFixed(1)}, 1.0 / ${(ROWS * TILE).toFixed(1)}), uv = (o + c.xy) / vec2(${COLS}.0, ${ROWS}.0); float s = 0.0;
    for (int k = 0; k < 4; k++) s += step(c.z - 0.0035, texture2D(uShade, uv + (vec2(float(k & 1), float(k >> 1)) - 0.5) * px).r); return s * 0.25;
  }
  /** Distance from a place, 1 at the rim of its land. The rim wanders, like a coast. */
  float rim(int i, vec2 p) { vec2 q = p - uAt[i].xy; float a = atan(q.y, q.x), k = float(i) * 1.9; return length(q) / uAt[i].z * (1.0 + 0.055 * sin(a * 3.0 + k) + 0.045 * sin(a * 5.0 - k * 2.0) + 0.03 * sin(a * 9.0 + k) + 0.014 * sin(a * 17.0 - k)); }
  uniform mat4 uMoon; uniform vec3 uAir, uKey;
  float moonShade(vec3 p) { vec3 c = (uMoon * vec4(p, 1.0)).xyz * 0.5 + 0.5; vec2 px = vec2(1.0 / ${(COLS * TILE).toFixed(1)}, 1.0 / ${(ROWS * TILE).toFixed(1)}), uv = (vec2(${COLS - 1}.0, ${ROWS - 1}.0) + clamp(c.xy, 0.002, 0.998)) / vec2(${COLS}.0, ${ROWS}.0); float s = 0.0; for (int k = 0; k < 4; k++) s += step(c.z - 0.004, texture2D(uShade, uv + (vec2(float(k & 1), float(k >> 1)) - 0.5) * px).r); return s * 0.25; }
  vec3 lightAt(vec3 p, vec3 n) {
    float moon = max(dot(n, MOON), 0.0); vec3 sum = uAir * (0.65 + 0.35 * n.y) + uKey * moon * (moon > 0.0 ? moonShade(p + n * 0.8) : 0.0);
    for (int i = 0; i < ${N}; i++) {
      if (distance(p.xz, uAt[i].xy) > uAt[i].z * 2.2) continue; float d = rim(i, p.xz);
      // The pool has a hard rim, like a followspot, and a little light that spills over it.
      float pool = 1.0 - smoothstep(0.93, 0.985, d), spill = 0.075 * exp(-max(d - 0.93, 0.0) * 4.5), nl = max(dot(n, uSun[i]), 0.0);
      float s = nl > 0.0 && pool > 0.0 ? shadeAt(i, p + n * 0.05) : 0.0;
      sum += uTone[i] * (pool * (nl * s + 0.1 + 0.08 * n.y) + spill * (0.4 + 0.6 * n.y));
    }
    vec2 q = card(p); return uCard.w > 0.0 ? sum * (1.0 - 0.9 * q.x) + vec3(2.6, 2.2, 1.55) * q.y * max(0.35, n.y) : sum;
  }`;
const SOLID_FRAG = /* glsl */ `
  varying vec3 vW, vC; varying float vK, vPar, vH; uniform vec3 uPal[3]; uniform float uBeat, uEnergy, uGate, uTotal, uTime, uLift;
  ${LIGHT}
  ${CUT}
  vec3 pal(float x) { x = fract(x) * 3.0; int i = int(x); return mix(uPal[i], uPal[(i + 1) % 3], smoothstep(0.0, 1.0, fract(x))); }
  void main() {
    cut(); vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); int k = int(vK + 0.5); vec3 base = vC * vC, c;
    vec3 l = lightAt(vW, n);
    // Grey things in the game are nearly black; on the map they need to read as shapes.
    vec3 body = k == 0 || k == 8 ? base * 1.5 + 0.035 : base;
    c = body * l;
    if (k == 2) { float t = vPar / 16.0, x = t * 0.8 - uBeat * 0.5, w = exp(-(1.0 - fract(x)) * 5.0); c = pal(t * 0.3 + uBeat * 0.02) * uGate * (0.7 + 0.5 * uEnergy + 3.2 * uEnergy * w); }
    else if (k == 3) { vec2 p = vC.xy; float a = p.x * 3.0 + p.y * 1.5 - uBeat * 0.25, b = sin(a * 6.283) * sin((p.y * 2.0 - p.x + uBeat * 0.125) * 6.283); c = pal(a * 0.33) * (0.18 + 1.5 * smoothstep(0.0, 0.9, b)) * uGate * (0.6 + 0.9 * uTotal); }
    else if (k == 4) c = base * (0.25 + vPar / 60.0);
    else if (k == 5) c += body * pal(0.1) * (vPar / 120.0) * (0.35 + 0.9 * uTotal) * uGate;
    else if (k == 6) c = mix(vec3(0.95, 0.42, 0.5), vec3(0.2, 0.2, 0.62), clamp(vH * 1.6, 0.0, 1.0)) * (0.5 + 0.5 * abs(n.x)) + pal(vW.x * 0.03 + uBeat * 0.05) * uTotal * 0.6;
    else if (k == 7) { vec3 d = vPar > 0.5 ? pal(vPar / 200.0) : base; c = d * (l * 1.3 + 0.12 + 0.35 * uTotal * uGate); }
    gl_FragColor = vec4(c * uLift, 1.0);
  }`;

/** Ground between and under the places. The colour of each soil ends where its light ends. */
const LAND_FRAG = /* glsl */ `
  varying vec3 vW; uniform vec3 uSoil[${N}]; uniform float uTime;
  ${LIGHT}
  ${CUT}
  float h2(vec2 p) { return fract(sin(dot(floor(p), vec2(12.99, 78.23))) * 43758.5); }
  void main() {
    cut(); vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); if (n.y < 0.0) n = -n;
    vec3 stone = vec3(0.135, 0.134, 0.136) * (0.82 + 0.3 * h2(vW.xz * 2.1 + vW.y * 7.0)); float best = 9.0; int id = 0;
    for (int i = 0; i < ${N}; i++) { float d = rim(i, vW.xz); if (d < best) { best = d; id = i; } }
    vec3 soil = uSoil[id] * (0.86 + 0.28 * h2(vW.xz * 3.7)), a = mix(soil, stone, smoothstep(0.93, 0.985, best));
    // Cut faces of the slabs show bare stone everywhere.
    a = mix(mix(stone, soil, 0.35 * (1.0 - smoothstep(0.93, 1.0, best))), a, smoothstep(0.35, 0.8, n.y));
    gl_FragColor = vec4(a * lightAt(vW, n) * gone(), 1.0);
  }`;
export const SEA_FRAG = /* glsl */ `
  varying vec3 vW; uniform float uTime; uniform vec4 uTop;
  ${LIGHT}
  ${CUT}
  void main() {
    cut(); if (uBack > 0.0 && vFar > 0.5 && vW.x > uTop.x && vW.x < uTop.y && vW.z > uTop.z && vW.z < uTop.w) discard;
    // Long flat swells; every light on the shore draws a broken line towards you.
    float s = sin(vW.z * 1.9 + sin(vW.x * 0.21 + uTime * 0.25) * 2.2 + uTime * 0.5) * sin(vW.x * 0.33 - vW.z * 0.4 + uTime * 0.2); vec3 c = vec3(0.005, 0.0095, 0.015) + uKey * vec3(0.012, 0.03, 0.045) * max(uKey.r - 0.42, 0.0) + uAir * vec3(0.29, 0.5, 0.55) * smoothstep(0.55, 0.9, s);
    for (int i = 0; i < ${N}; i++) { vec2 d = vW.xz - uAt[i].xy; float r = uAt[i].z; if (d.y < -r || abs(d.x) > r * 1.4 || d.y > r * 4.0) continue; c += uTone[i] * exp(-pow(abs(d.x) / (r * 0.42), 2.0)) * smoothstep(-r, 0.0, d.y) * exp(-max(d.y, 0.0) / (r * 0.9)) * (0.012 + 0.16 * smoothstep(0.35, 0.85, s)); }
    vec2 q = card(vW); c = c * (1.0 - 0.9 * q.x) + vec3(0.42, 0.37, 0.28) * q.y;
    gl_FragColor = vec4(c * gone(), 1.0);
  }`;
export const PLAIN_VERT = SINK + ' varying vec3 vW; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vW = p.xyz; p.y -= sink(); gl_Position = projectionMatrix * viewMatrix * p; }';

export class Atlas {
  readonly camera = new THREE.PerspectiveCamera(24, 16 / 9, 4, 700);
  /** Where the name of each place goes, in parts of the picture (0..1), and how wide the place looks. */
  readonly labels = Object.fromEntries(STAGE_IDS.map((id) => [id, { x: 0, y: 0, top: 0, w: 0 }])) as Record<StageId, { x: number; y: number; top: number; w: number }>;
  onLayout: (() => void) | null = null;
  over: StageId | null = null;
  /** Pointer, -1..1. */
  pointer = { x: 0, y: 0 };
  calm = false;
  /** Pushed against the far end of the zoom, and how far beyond it the camera has gone, 0..1. */
  strain = 0; back = 0;
  /** Two fingers are still pulling, so it does not spring back. */
  pull = false;
  /** Set while something under the pointer can be struck: takes a point of the picture (-1..1), gives the key that plays it. */
  strike: ((x: number, y: number) => string | null) | null = null;
  /** The pointer is holding something. */
  grip = false;
  sea!: THREE.Mesh;
  /** Adds light of its own to the frame, before it is sent. */
  more: ((beams: Instances, flares: Instances) => void) | null = null;
  readonly scene = new THREE.Scene();
  readonly places: Place[] = [];
  shared: Record<string, THREE.IUniform>;
  private shade = new THREE.WebGLRenderTarget(COLS * TILE, ROWS * TILE, { depthTexture: new THREE.DepthTexture(COLS * TILE, ROWS * TILE, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  private shaded = false;
  land!: THREE.Mesh;
  private grid!: { widthSegments: number; heightSegments: number };
  beams: Instances;
  flares: Instances;
  roads: { road: (typeof ROADS)[number]; u: THREE.IUniform<number>; want: number }[] = [];
  private past: { t: number; voices: Voice[] }[] = [];
  private demo: VoiceBank;
  private demoOf: string | null = null;
  private opened = -1;
  private here: StageId = 'festival';
  private diving: { to: StageId; t: number } | null = null;
  private eye = new THREE.Vector3();
  private look = new THREE.Vector3();
  private zoom = 1;

  static async load(doc: () => ShowDoc): Promise<Atlas> {
    // Slow is fine, silent is not: when nothing arrives for a while it gives up, and opening the map again starts afresh.
    const stop = new AbortController(); let quiet = 0; const heard = () => { clearTimeout(quiet); quiet = window.setTimeout(() => stop.abort(), PATIENCE); };
    let buffer: ArrayBuffer; heard();
    try { buffer = await new Response((await fetch(file, { signal: stop.signal })).body!.pipeThrough(new TransformStream<BufferSource, BufferSource>({ transform(part, out) { heard(); out.enqueue(part); } })).pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); } finally { clearTimeout(quiet); }
    const n = new DataView(buffer).getUint32(0, true);
    return new Atlas(JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, n))) as Head[], buffer, 4 + n, doc);
  }

  private constructor(heads: Head[], buffer: ArrayBuffer, base: number, doc: () => ShowDoc) {
    const u = (value: unknown) => ({ value }), at = STAGE_IDS.map((id) => SPOTS[id]);
    this.demo = new VoiceBank((code) => doc().keys[code]);
    this.shared = {
      uAt: u(at.map((s) => new THREE.Vector4(s.x, s.z, s.r, s.y))), uSun: u(at.map((s) => new THREE.Vector3(...s.from).normalize())), uTone: u(at.map((s) => new THREE.Vector3(...s.light))), uSoil: u(at.map((s) => new THREE.Vector3(...s.soil))),
      uCast: u(at.map(() => new THREE.Matrix4())), uMoon: u(new THREE.Matrix4()), uAir: u(new THREE.Vector3()), uKey: u(new THREE.Vector3()), uShade: u(this.shade.depthTexture), uTime: u(0), uBeat: u(0),
      uBack: u(0), uPress: u(new Float32Array(PIECES)), uTop: u(new THREE.Vector4()), uCard: u(new THREE.Vector4(0, 0, 0, 0)), uCardL: u(new THREE.Vector3()), uCardX: u(new THREE.Vector3()), uCardY: u(new THREE.Vector3()), uHole: u(Array.from({ length: PIERCED }, () => new THREE.Vector3())),
    };
    this.ways = ROADS.map((road) => this.lay(road));
    this.buildLand();
    this.buildCity();
    this.buildRoads();
    for (const h of heads) this.addPlace(h, buffer, base);
    this.beams = new Instances(420, { iFrom: 3, iTo: 3, iColor: 3, iWide: 2 }, new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide,
      vertexShader: 'attribute vec3 iFrom, iTo, iColor; attribute vec2 iWide; varying vec2 vP; varying vec3 vC; void main() { float t = position.y * 0.5 + 0.5; vec3 d = normalize(iTo - iFrom), p = mix(iFrom, iTo, t), to = normalize(cameraPosition - p); float w = mix(iWide.x, iWide.y, t); vP = vec2(position.x, t); vC = iColor * mix(1.0, iWide.x / w, 0.75); gl_Position = projectionMatrix * viewMatrix * vec4(p + normalize(cross(d, to)) * position.x * w, 1.0); }',
      fragmentShader: 'varying vec2 vP; varying vec3 vC; void main() { float e = 1.0 - vP.x * vP.x; gl_FragColor = vec4(vC * e * e * (1.0 - vP.y) * (1.0 - 0.4 * vP.y), 0.0); }' }));
    this.flares = new Instances(420, { iPos: 4, iColor: 3 }, new THREE.ShaderMaterial({ ...ADD,
      vertexShader: 'attribute vec4 iPos; attribute vec3 iColor; varying vec2 vP; varying vec3 vC; void main() { vP = position.xy; vC = iColor; vec4 p = viewMatrix * vec4(iPos.xyz, 1.0); p.xy += position.xy * iPos.w; p.z += 0.4; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying vec2 vP; varying vec3 vC; void main() { float r = dot(vP, vP); if (r > 1.0) discard; gl_FragColor = vec4(vC * (exp(-r * 26.0) * 5.0 + exp(-r * 5.0) * 0.35) * (1.0 - r), 0.0); }' }));
    this.beams.mesh.renderOrder = 10; this.flares.mesh.renderOrder = 11;
    this.scene.add(this.beams.mesh, this.flares.mesh);
  }

  private solid(own: Record<string, THREE.IUniform>, vertexShader: string) { return new THREE.ShaderMaterial({ uniforms: { ...this.shared, ...own }, vertexShader, fragmentShader: SOLID_FRAG, side: THREE.DoubleSide }); }
  private tones(ambience: number) { const c = AMBIENCES[ambience].colors.map((x) => hexToLinear(x)); return [0, 1, 2].map((i) => new THREE.Vector3(...c[Math.floor((i * c.length) / 3)])); }

  private addPlace(h: Head, buffer: ArrayBuffer, base: number) {
    const s = SPOTS[h.id], src = new Uint16Array(buffer, base + h.pos, h.verts * 3), look = new Uint8Array(buffer, base + h.look, h.verts * 5), pos = new Uint16Array(h.verts * 4), col = new Uint8Array(h.verts * 4);
    let zMax = 0, xMax = 0;
    for (let i = 0, a = 0, b = 0, o = 0; i < h.verts; i++, a += 3, b += 5, o += 4) { const x = src[a], z = src[a + 2]; if (x > xMax) xMax = x; if (z > zMax) zMax = z; pos[o] = x; pos[o + 1] = src[a + 1]; pos[o + 2] = z; pos[o + 3] = look[b + 4]; col[o] = look[b]; col[o + 1] = look[b + 1]; col[o + 2] = look[b + 2]; col[o + 3] = look[b + 3]; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 4)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 4)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(buffer, base + h.index, h.tris * 3), 1));
    // The model sits with the middle of its footprint on the spot.
    const q = h.size / 65535, k = s.w / (xMax * q), origin = new THREE.Vector3(s.x - (h.min[0] + (xMax * q) / 2) * k, s.y + 0.04, s.z - (h.min[2] + (zMax * q) / 2) * k);
    const u = { uMin: { value: new THREE.Vector3(...h.min).multiplyScalar(k).add(origin) }, uK: { value: q * k }, uPal: { value: this.tones(HOUSE[h.id]) }, uEnergy: { value: 0 }, uGate: { value: 1 }, uTotal: { value: 0 }, uLift: { value: 1 }, uDrop: { value: 0 } };
    const mesh = new THREE.Mesh(g, this.solid(u, /* glsl */ `
      attribute vec4 aCol; uniform vec3 uMin; uniform float uK, uBeat, uEnergy, uDrop; varying float vEdge, vFar; varying vec3 vW, vC; varying float vK, vPar, vH;
      void main() { vC = aCol.rgb / 255.0; vK = aCol.a; vPar = position4.w; vH = position4.y / 65535.0; vec3 p = position4.xyz * uK + uMin; if (aCol.a > 7.5) p.y += 0.16 * uEnergy * abs(sin(3.1416 * uBeat + p.x * 1.7 + p.z)); vW = p; vEdge = 9.0; vFar = 0.0; p.y -= uDrop; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`.replaceAll('position4', 'aPos').replace('attribute vec4 aCol;', 'attribute vec4 aCol, aPos;')));
    g.setAttribute('aPos', g.getAttribute('position'));
    mesh.frustumCulled = false; this.scene.add(mesh);
    const mixer = new Mixer(); mixer.setRig(h.lamps, VENUES[h.id].rig);
    this.places.push({ id: h.id, mesh, mixer, lamps: h.lamps, k, origin, u, delay: 0, warm: 0 });
  }

  private buildLand() {
    const step = 0.72, nx = Math.round((WORLD.x1 - WORLD.x0) / step), nz = Math.round((WORLD.z1 - WORLD.z0) / step), g = new THREE.PlaneGeometry(WORLD.x1 - WORLD.x0, WORLD.z1 - WORLD.z0, nx, nz).rotateX(-Math.PI / 2).translate((WORLD.x0 + WORLD.x1) / 2, 0, (WORLD.z0 + WORLD.z1) / 2), p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
    // Cut or fill the ground under every road, so it climbs evenly; over the sea it stays a bridge.
    const near = new Map<number, [number, number]>();
    for (const { line, y } of this.ways) line.forEach(([x, z], k) => { const cx = Math.round((x - WORLD.x0) / step), cz = Math.round((z - WORLD.z0) / step); for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const at = (cz + j) * (nx + 1) + cx + i, d = Math.hypot(p.getX(at) - x, p.getZ(at) - z), b = near.get(at); if (!b || d < b[0]) near.set(at, [d, y[k]]); } });
    for (const [at, [d, y]] of near) if (p.getY(at) > 0.2) p.setY(at, lerp(y - 0.1, p.getY(at), smooth(0.9, 2.7, d)));
    g.deleteAttribute('normal'); g.deleteAttribute('uv'); this.grid = g.parameters;
    this.land = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.shared, vertexShader: PLAIN_VERT, fragmentShader: LAND_FRAG }));
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 700).rotateX(-Math.PI / 2).translate(-200, 0, -120), new THREE.ShaderMaterial({ uniforms: this.shared, vertexShader: PLAIN_VERT, fragmentShader: SEA_FRAG }));
    this.land.frustumCulled = sea.frustumCulled = false; this.sea = sea;
    sea.geometry.setAttribute('aCell', new THREE.Float32BufferAttribute([-1, 9, -1, 9, -1, 9, -1, 9], 2));
    this.scene.add(this.land, sea);
  }

  /** Blank concrete blocks between the city's venues. */
  private buildCity() {
    const v: number[] = [], box = new THREE.BoxGeometry(1, 1, 1).toNonIndexed().getAttribute('position'), S = STAGE_IDS.map((id) => SPOTS[id]), lines = ROADS.map(roadLine);
    let n = 0;
    for (let x = -36; x < 52; x += 3.4) for (let z = -33; z < 20; z += 3.4) {
      n++; const w = 1.6 + 1.5 * hash(n, 1), d = 1.6 + 1.5 * hash(n, 2), px = x + hash(n, 3), pz = z + hash(n, 4);
      if (hash(n, 5) < 0.2 || S.some((s) => Math.hypot(px - s.x, pz - s.z) < s.r * 0.98 + 1.6) || lines.some((l) => l.some((q) => Math.hypot(q[0] - px, q[1] - pz) < 2)) || Math.abs(height(px, pz) - 5.75) > 0.6 || (Math.abs(px) < 8.5 && pz > -20 && pz < 12)) continue;
      const h = 0.7 + 4.6 * hash(n, 6) ** 2.4; for (let i = 0; i < box.count; i++) v.push(px + box.getX(i) * w, 5.7 + (box.getY(i) + 0.5) * h, pz + box.getZ(i) * d);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    const m = new THREE.Mesh(g, this.solid({ uPal: { value: this.tones(9) }, uEnergy: { value: 0 }, uGate: { value: 1 }, uTotal: { value: 0 }, uLift: { value: 1 } }, SINK + ' varying vec3 vW, vC; varying float vK, vPar, vH; void main() { vC = vec3(0.46, 0.462, 0.475); vK = 1.0; vPar = 0.0; vH = 0.0; vW = position; vec3 p = position; p.y -= sink(); vEdge = 9.0; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }'));
    m.frustumCulled = false; this.scene.add(m); this.city = m;
  }
  city!: THREE.Mesh;

  private ways: { road: (typeof ROADS)[number]; line: [number, number][]; y: number[] }[] = [];
  /** A road cut into short pieces, with a height that rises gently. */
  private lay(road: (typeof ROADS)[number]) {
    const line: [number, number][] = []; roadLine(road).forEach((p, i, all) => { if (!i) { line.push(p); return; } const o = all[i - 1], n = Math.max(1, Math.ceil(Math.hypot(p[0] - o[0], p[1] - o[1]) / 0.6)); for (let k = 1; k <= n; k++) line.push([lerp(o[0], p[0], k / n), lerp(o[1], p[1], k / n)]); });
    let y = line.map(([x, z]) => Math.max(0.5, height(x, z)));
    for (let r = 0; r < 60; r++) y = y.map((h, i) => (i && i < y.length - 1 ? (y[i - 1] + 2 * h + y[i + 1]) / 4 : h));
    return { road, line, y: y.map((h) => h + 0.1) };
  }
  private buildRoads() {
    for (const { road, line: fine, y } of this.ways) {
      const v: number[] = [], t: number[] = [], ix: number[] = []; let run = 0;
      fine.forEach((p, i) => { const a = fine[Math.max(0, i - 1)], b = fine[Math.min(fine.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; if (i) run += Math.hypot(p[0] - fine[i - 1][0], p[1] - fine[i - 1][1]); for (const s of [-1, 1]) { v.push(p[0] + nx * s * 0.27, y[i], p[1] + nz * s * 0.27); t.push(run, s); } if (i) { const o = i * 2; ix.push(o - 2, o - 1, o, o, o - 1, o + 1); } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('aRun', new THREE.Float32BufferAttribute(t, 2)); g.setIndex(ix);
      const u = { value: 0 }, m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uOn: u, uTime: this.shared.uTime, uBack: this.shared.uBack, uPress: this.shared.uPress }, vertexShader: SINK + ' attribute vec2 aRun; varying vec2 vR; void main() { vR = aRun; vec3 p = position; p.y -= sink(); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
        fragmentShader: CUT + ' varying vec2 vR; uniform float uOn, uTime; void main() { cut(); float f = fract(vR.x * 0.11 - uTime * 0.22), car = exp(-f * 16.0) * step(abs(vR.y), 0.6); vec3 c = mix(vec3(0.12, 0.115, 0.11), vec3(1.7, 1.45, 1.1), uOn) + vec3(1.6, 1.1, 0.6) * car * (0.5 + uOn); gl_FragColor = vec4(c, 1.0); }' }));
      m.frustumCulled = false; this.scene.add(m); this.roads.push({ road, u, want: 0 });
    }
  }

  /** Leaves out of a shadow picture what cannot be in it: models outside its frame, and the rows of land before and behind it. */
  private frame(cam: THREE.OrthographicCamera, low: number, high: number) {
    const seen = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), size = new THREE.Vector3(), box = new THREE.Box3();
    for (const p of this.places) { const k = p.u.uK.value * 65535 + 0.1; box.min.copy(p.u.uMin.value).addScalar(-0.1); box.max.copy(p.u.uMin.value).add(size.set(k, k, k)); p.mesh.visible = seen.intersectsBox(box); }
    // The four edges of the frame, followed along the light from the lowest ground to the highest.
    const [, ry, rz, , , uy, uz, , , dy, dz] = cam.matrixWorld.elements, c = cam.position; let z0 = Infinity, z1 = -Infinity;
    for (const a of [cam.left, cam.right]) for (const b of [cam.bottom, cam.top]) for (const y of [low, high]) { const z = c.z + a * rz + b * uz + ((y - c.y - a * ry - b * uy) / dy) * dz; z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const { heightSegments: nz, widthSegments: nx } = this.grid, row = (z: number) => clamp(((z - WORLD.z0) / (WORLD.z1 - WORLD.z0)) * nz, 0, nz), from = Math.max(0, Math.floor(row(z0)) - 1), to = Math.min(nz, Math.ceil(row(z1)) + 1);
    this.land.geometry.setDrawRange(from * nx * 6, (to - from) * nx * 6);
  }
  /** The shadows never move, so they are drawn once: one square of the sheet per place. */
  private renderShade(r: THREE.WebGLRenderer) {
    const cam = new THREE.OrthographicCamera(), mat = (m: THREE.Mesh) => m.material as THREE.ShaderMaterial, all = [this.land, this.city, ...this.places.map((p) => p.mesh)];
    const hidden = this.scene.children.filter((c) => !all.includes(c as THREE.Mesh) && c.visible); hidden.forEach((c) => (c.visible = false));
    r.setRenderTarget(this.shade); r.setClearColor(0, 1); this.shade.scissorTest = false; this.shade.viewport.set(0, 0, COLS * TILE, ROWS * TILE); r.clear(true, true, false);
    const real = all.map(mat), flat = all.map((m) => { const q = mat(m).clone(); q.uniforms = mat(m).uniforms; q.fragmentShader = 'void main() { gl_FragColor = vec4(1.0); }'; q.colorWrite = false; q.side = THREE.DoubleSide; return q; });
    all.forEach((m, i) => (m.material = flat[i])); this.land.geometry.computeBoundingBox(); const { min, max } = this.land.geometry.boundingBox!;
    STAGE_IDS.forEach((id, i) => {
      const s = SPOTS[id], R = s.r * 1.12, d = new THREE.Vector3(...s.from).normalize(); cam.left = cam.bottom = -R; cam.right = cam.top = R; cam.near = 1; cam.far = 130;
      cam.position.set(s.x, s.y + 3, s.z).addScaledVector(d, 60); cam.lookAt(s.x, s.y + 3, s.z); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      this.shade.viewport.set((i % COLS) * TILE, Math.floor(i / COLS) * TILE, TILE, TILE); this.shade.scissor.copy(this.shade.viewport); this.shade.scissorTest = true;
      this.frame(cam, min.y, max.y); r.setRenderTarget(this.shade); r.render(this.scene, cam);
      (this.shared.uCast.value[i] as THREE.Matrix4).copy(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    });
    // The moon takes the last square, for the whole world.
    for (const p of this.places) p.mesh.visible = true; this.land.geometry.setDrawRange(0, Infinity);
    cam.left = -152; cam.right = 152; cam.top = 82; cam.bottom = -82; cam.near = 1; cam.far = 420; cam.position.set(0, 0, -14).addScaledVector(MOON, 210); cam.lookAt(0, 0, -14); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    this.shade.viewport.set((COLS - 1) * TILE, (ROWS - 1) * TILE, TILE, TILE); this.shade.scissor.copy(this.shade.viewport); r.setRenderTarget(this.shade); r.render(this.scene, cam); (this.shared.uMoon.value as THREE.Matrix4).copy(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    all.forEach((m, i) => (m.material = real[i])); flat.forEach((q) => q.dispose()); hidden.forEach((c) => (c.visible = true));
    this.shaded = true;
  }

  open(here: StageId, ambience: number) {
    this.here = here; this.opened = ambience; this.diving = null; this.over = null; this.past.length = 0; this.zoom = 1; this.strain = this.back = 0; this.grip = this.pull = false; this.look.set(0, 0, 1e9);
    for (const p of this.places) p.delay = Math.min(1.1, Math.hypot(SPOTS[p.id].x - SPOTS[here].x, SPOTS[p.id].z - SPOTS[here].z) / 130);
  }
  dive(to: StageId) { this.diving = { to, t: 0 }; }

  private moveCamera(dt: number, aspect: number) {
    const c = this.camera, tan = Math.tan((c.fov * Math.PI) / 360), far = Math.max(94 / (tan * aspect), 50 / tan), k = 1 - Math.exp(-dt * 3.2), s = this.over ? SPOTS[this.over] : null, still = this.calm;
    const tx = -1 + (s && !still ? s.x * 0.09 : 0) + (still ? 0 : this.pointer.x * 1.6), tz = 0 + (s && !still ? (s.z + 4) * 0.08 : 0) + (still ? 0 : this.pointer.y * 1.1), wantZoom = s && !still ? 0.955 : 1;
    if (this.look.z > 1e8) this.look.set(tx, 3, tz);
    this.look.x += (tx - this.look.x) * k; this.look.z += (tz - this.look.z) * k; this.zoom += (wantZoom - this.zoom) * k;
    const b = this.back * this.back * (3 - 2 * this.back), pitch = 0.67 - 0.09 * b + (still ? 0 : this.pointer.y * 0.012), d = far * this.zoom * (1 + 0.05 * (1 - Math.exp(-this.strain * 1.4)) + 0.5 * b), yaw = (still ? 0 : -this.pointer.x * 0.03) - 0.16 * b;
    const wide = b > 0 ? 1600 : 700; if (c.far !== wide) c.far = wide;
    this.eye.set(this.look.x + Math.sin(yaw) * Math.cos(pitch) * d, this.look.y + Math.sin(pitch) * d, this.look.z + Math.cos(yaw) * Math.cos(pitch) * d);
    c.position.copy(this.eye); const at = this.look.clone();
    if (this.diving) {
      this.diving.t = Math.min(1, this.diving.t + dt / 0.85); const e = this.diving.t ** 1.9, q = SPOTS[this.diving.to], end = new THREE.Vector3(q.x, q.y + q.w * 0.34, q.z + q.w * 1.15);
      c.position.lerp(end, e); at.lerp(new THREE.Vector3(q.x, q.y + q.w * 0.16, q.z), Math.min(1, e * 1.5));
    }
    c.aspect = aspect; c.lookAt(at); c.updateProjectionMatrix(); c.updateMatrixWorld();
  }

  update(f: AtlasFrame, aspect: number) {
    const { dt, time, beat } = f, tone = this.shared.uTone.value as THREE.Vector3[], v = new THREE.Vector3(), dir: RGB = [0, 0, 1];
    this.shared.uTime.value = time; this.shared.uBeat.value = beat;
    // The same hour as in the places: moonlight, a low sun, or a bright day that the lamps have to fight.
    const p = f.hour === null ? null : phaseOf(f.hour), night = p ? p.night : 1, day = p ? p.day : 0, low = 1 - night - day;
    (this.shared.uAir.value as THREE.Vector3).set(0.021 * night + 0.07 * low + 0.2 * day, 0.024 * night + 0.05 * low + 0.25 * day, 0.033 * night + 0.085 * low + 0.34 * day);
    (this.shared.uKey.value as THREE.Vector3).set(0.42 * night + (p?.morning ? 1.1 : 1.35) * low + 2.3 * day, 0.45 * night + 0.6 * low + 2.02 * day, 0.52 * night + (p?.morning ? 0.55 : 0.32) * low + 1.55 * day);
    this.moveCamera(dt, aspect);
    // Pointing at a place makes it show what it can do, unless you are playing yourself.
    const want = this.over && !f.voices.length ? ['KeyQ', 'KeyT', 'KeyD', 'KeyG', 'KeyU', 'KeyE'][STAGE_IDS.indexOf(this.over) % 6] + '|' + this.over : null;
    if (want !== this.demoOf) { this.demo.releaseAll(); if (want) this.demo.press(want.split('|')[0], { startBeat: beat }); this.demoOf = want; }
    this.demo.update(dt, beat);
    this.past.push({ t: time, voices: f.voices.map((x) => ({ ...x })) }); while (this.past.length > 2 && this.past[1].t < time - 1.3) this.past.shift();
    const B = this.beams, F = this.flares; B.count = F.count = 0;
    for (const p of this.places) {
      const s = SPOTS[p.id], i = STAGE_IDS.indexOf(p.id), own = this.demoOf?.endsWith('|' + p.id) || (p.id === this.over) ? this.demo.voices : [];
      let voices: readonly Voice[] = []; for (let k = this.past.length - 1; k >= 0; k--) if (this.past[k].t <= time - p.delay || k === 0) { voices = this.past[k].t <= time - p.delay ? this.past[k].voices : []; break; }
      const ambience = f.ambience !== this.opened ? f.ambience : HOUSE[p.id], m = p.mixer;
      m.update({ dt, time: time + i * 1.7, beat, bpm: f.bpm, voices: own.length ? own : voices, ambience, speed: f.speed, intensity: f.intensity, blackout: f.blackout, safeStrobe: f.safeStrobe });
      p.warm += ((p.id === this.over || p.id === this.here ? 1 : 0) - p.warm) * (1 - Math.exp(-dt * 7));
      p.u.uPal.value = this.tones(ambience); p.u.uEnergy.value = m.energy; p.u.uGate.value = m.gate; p.u.uTotal.value = m.total;
      let r = 0, g = 0, b = 0, sum = 0;
      for (let l = 0; l < p.lamps.length; l++) {
        const it = p.lamps[l], lv = m.level[l] ** 1.4, o = l * 3, c = [m.color[o], m.color[o + 1], m.color[o + 2]]; r += c[0] * lv; g += c[1] * lv; b += c[2] * lv; sum += lv;
        if (lv < 0.004 || B.count >= B.capacity) continue;
        aimToDir(m.yaw[l], m.pitch[l], dir); v.set(...it.p).multiplyScalar(p.k).add(p.origin);
        let len = s.w * (it.kind === 'beam' ? 0.95 : 0.6); if (dir[1] < -0.02) len = Math.min(len, (v.y - s.y) / -dir[1]);
        const wide = it.kind === 'beam' ? 0.13 : it.kind === 'spot' ? 0.15 : 0.18, open = it.kind === 'beam' ? 0.3 : it.kind === 'spot' ? 0.75 : 1.3, gain = lv * (it.kind === 'wash' ? 0.9 : 2.6);
        B.arrays.iFrom.set([v.x, v.y, v.z], B.count * 3); B.arrays.iTo.set([v.x + dir[0] * len, v.y + dir[1] * len, v.z + dir[2] * len], B.count * 3); B.arrays.iColor.set(c.map((x) => x * gain), B.count * 3); B.arrays.iWide.set([wide, wide + open * (len / 16)], B.count++ * 2);
        F.arrays.iPos.set([v.x, v.y, v.z, 0.55 + 0.5 * lv], F.count * 4); F.arrays.iColor.set(c.map((x) => x * lv * 0.9), F.count++ * 3);
      }
      // The light of the place at rest; when it plays, its lamps take over the colour.
      const q = clamp(sum / Math.max(1, p.lamps.length) - 0.06, 0, 1), k = (0.62 + 0.5 * p.warm + 1.7 * q) * (f.blackout ? 0.12 : 1), n = Math.max(1e-3, r, g, b), mix = smooth(0.02, 0.4, q) * 0.8;
      tone[i].set(lerp(s.light[0], (r / n) * 1.5, mix), lerp(s.light[1], (g / n) * 1.5, mix), lerp(s.light[2], (b / n) * 1.5, mix)).multiplyScalar(k * 1.8);
    }
    this.more?.(B, F);
    B.commit(); F.commit();
    const way = this.over && this.over !== this.here ? route(this.here, this.over) : null;
    for (const r of this.roads) r.u.value += ((way?.has(r.road) ? 1 : 0) - r.u.value) * (1 - Math.exp(-dt * 9));
    for (const id of STAGE_IDS) {
      const s = SPOTS[id], l = this.labels[id], deep = id === 'street' ? 0.95 : 0.42; v.set(s.x, s.y, s.z + s.w * deep).project(this.camera); l.x = v.x * 0.5 + 0.5; l.y = 0.5 - v.y * 0.5;
      v.set(s.x, s.y + s.w * 0.3, s.z - s.w * 0.16).project(this.camera); l.top = 0.5 - v.y * 0.5; v.set(s.x + s.w / 2, s.y, s.z).project(this.camera); l.w = Math.abs(v.x * 0.5 + 0.5 - l.x) * 2;
    }
    this.onLayout?.();
  }
  render(r: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget) {
    if (!this.shaded) this.renderShade(r);
    r.setRenderTarget(target); r.setClearColor(0x000000, 1); r.clear(true, true, false); r.render(this.scene, this.camera);
  }
}
