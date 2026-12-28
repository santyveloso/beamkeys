/** Owns the WebGL context and the frame: which passes run, in what order, with what light. */
import * as THREE from 'three';
import { TAU, clamp, hexToLinear, lerp } from '../core/math';
import { phaseOf } from '../core/daytime';
import type { Looks } from '../core/looks';
import type { Mixer } from '../core/mixer';
import { AMBIENCES } from '../core/palettes';
import type { Item, RGB, StageId } from '../core/types';
import type { Voice } from '../core/voices';
import { DOORS } from '../stages/doors';
import { inside, under } from '../stages/vip';
import { Winches } from '../core/winch';
import { Flown, HANGS, type Pose } from '../core/flown';
import { Fabric } from './fabric';
import { HOUSE, VENUES, type Venue } from '../stages';
import { quatOf } from '../stages/kit';
import { createBeams } from './beams';
import { CameraRig } from './camera';
import { Colliders, itemBox } from './collide';
import { Folk, Ground } from '../explore/folk';
import { obstaclesOf } from '../explore/walk';
import { Crowd } from './crowd';
import { FULLSCREEN_VERT, MAX_LIGHTS, MAX_POINTS, MAX_SCREENS, SKY_GLSL } from './glsl';
import { LightField, SLAB_HEIGHT } from './lightField';
import type { Uniforms } from './lit';
import { createNoiseVolume } from './noise';
import { Particles, type PointLight } from './particles';
import { PACKED, Post } from './post';
import { type Instances, createFlares, createLasers, createVeils } from './sprites';
import { Visuals } from './visuals';
import { Bounce } from './bounce';
import { Contact } from './contact';
import { Dust } from './dust';
import { createReliefMaps } from './relief';
import { World } from './world';

/** Optics per fixture: tangent of the half angle, lens radius, power, edge softness, throw. */
const OPTICS = {
  beam: { k: 0.0115, lens: 0.125, power: 11000, soft: 0.1, reach: 300 },
  spot: { k: 0.085, lens: 0.125, power: 1500, soft: 0.05, reach: 220 },
  wash: { k: 0.21, lens: 0.17, power: 235, soft: 0.85, reach: 160 },
} as const;
const SHADOW_SIZE = 2048;

export interface FrameInput { dt: number; time: number; beat: number; mixer: Mixer; voices: readonly Voice[]; ambience: number; intensity: number }

/** Fractions of the picture size for smoke and reflections, edge samples, and how many lamps cast shadows. */
const GRAPHICS = { low: { smoke: 1 / 3, mirror: 1 / 6, samples: 0, shadows: 0, contact: false, bounce: false }, medium: { smoke: 1 / 2, mirror: 1 / 3, samples: 2, shadows: 4, contact: true, bounce: true }, high: { smoke: 2 / 3, mirror: 1 / 2, samples: 4, shadows: 4, contact: true, bounce: true } };

const EVENING: Partial<Record<string, number>> = { dusk: 1, late: 2, rose: 3, coast: 4, desert: 5, day: 6, storm: 7 };
/** Shadow map of the sun: pixels a side, and metres from its middle to its edge. */
const SUN_LAYER = 3, SUN_SIZE = 2048, SUN_REACH = 62;
const EVENING_LIGHT: RGB = [0.62, 0.37, 0.3], CITY_LIGHT: RGB = [0.3, 0.2, 0.25], DAY = new THREE.Vector3(0.42, 0.54, 0.74), LOW_SUN = new THREE.Vector3(-0.42, 0.6, 0.68).normalize();
/** What is left of the sky at night. */
const LAGOON = new THREE.Vector3(0.1, 0.075, 0.13);
const DUSK = new THREE.Vector3(0.5, 0.32, 0.42);
const NIGHT = new THREE.Vector3(0.006, 0.008, 0.014);
/** Two and a half minutes of sunset, dusk for two more, a long night, and the light comes back. */
export function nightAt(t: number) { const u = t % 720, f = (a: number, b: number) => { const x = Math.min(1, Math.max(0, (u - a) / (b - a))); return x * x * (3 - 2 * x); }; return f(150, 270) - f(600, 720); }

export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly rig = new CameraRig();
  readonly world: World;
  readonly crowd: Crowd;
  readonly particles: Particles;
  readonly colliders = new Colliders();
  readonly field = new LightField();
  /** Light that is not on the rig: beams of [x, y, z, dx, dy, dz, r, g, b, spread, length or 0 to look for the ground, softness], laser lines, flares and lamps. Emptied after every frame. */
  readonly extra = { beams: [] as number[][], lines: [] as number[][], flares: [] as number[][], lamps: [] as PointLight[] };
  /** A mirror and the place in front of it need not agree: 1 = the show runs only in the mirror, 2 = only in front of it. */
  mirrorShow: 0 | 1 | 2 = 0;
  /** Left and right of the finished picture change places. */
  set mirrored(on: boolean) { this.post.final.uniforms.uFlip.value = on ? 1 : 0; }
  /** Called when every lamp has its place, before their light is counted. */
  onPose: (() => void) | null = null;
  /** Called with every laser line of the frame, before they are sent. */
  onLaser: ((l: { count: number; capacity: number; arrays: Record<'iFrom' | 'iTo' | 'iColor', Float32Array> }) => void) | null = null;
  venue: Venue = VENUES.festival;
  /** Editor helpers drawn over the finished scene. */
  readonly overlay = new THREE.Scene();
  /** Neutral light for editing, 0..1. */
  workLight = 0;
  width = 0;
  height = 0;
  private items: readonly Item[] = [];
  private post: Post;
  private visuals: Visuals;
  readonly shared: Uniforms;
  private hdr!: THREE.WebGLRenderTarget;
  private volume!: THREE.WebGLRenderTarget;
  private halfDepth!: THREE.WebGLRenderTarget;
  private combined!: THREE.WebGLRenderTarget;
  private reflection!: THREE.WebGLRenderTarget;
  private shadow = new THREE.WebGLRenderTarget(SHADOW_SIZE, SHADOW_SIZE, { depthTexture: new THREE.DepthTexture(SHADOW_SIZE, SHADOW_SIZE, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  private shadowMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  private shadowCam = new THREE.PerspectiveCamera(30, 1, 0.5, 60);
  private shadowLights: number[] = [];
  private beams: THREE.Mesh;
  private volumeScene = new THREE.Scene();
  private sprites = new THREE.Scene();
  /** Everything in one scene: a single pass per target, so the multisampled image is resolved only once. */
  private everything = new THREE.Scene();
  private flares: Instances;
  private lasers: Instances;
  private veils: Instances;
  private sky: THREE.Mesh;
  fabric: Fabric | null = null;
  private fabricOf: StageId | null = null;
  private skyOf: StageId | null = null;
  /** Seconds since you came to the coast: the sun sets while you play. */
  sunClock = 0;
  /** Hour of the world, or null to leave every place at the hour it was designed for. */
  hour: number | null = null;
  private sunMap = new THREE.WebGLRenderTarget(SUN_SIZE, SUN_SIZE, { depthTexture: new THREE.DepthTexture(SUN_SIZE, SUN_SIZE, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  /** The same map with the comparison done by the graphics chip, which blends the edges of the texels. */
  private sunEdge = new THREE.WebGLRenderTarget(SUN_SIZE, SUN_SIZE, { depthTexture: new THREE.DepthTexture(SUN_SIZE, SUN_SIZE, THREE.UnsignedIntType) });
  private sunCopy = new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERT, fragmentShader: 'varying vec2 vUv; uniform sampler2D uSunMap; void main() { gl_FragDepth = texture2D(uSunMap, vUv).r; gl_FragColor = vec4(0.0); }', depthFunc: THREE.AlwaysDepth, colorWrite: false });
  private sunCam = new THREE.OrthographicCamera(-SUN_REACH, SUN_REACH, SUN_REACH, -SUN_REACH, 1, 260);
  private sunDrawn = new THREE.Vector3(9, 9, 9);
  private winches = new Winches();
  /** How the hanging body is asked to hang, and whether it must stay exactly where the editor draws it. */
  flown: Pose = 'left'; flownStill = false;
  private flying = new Flown();
  private flownAt = [9, 9, 9, 9, 9, 9];
  private lastBeat = 0;
  private floorNormal = new THREE.Vector3();
  private floorPoint = new THREE.Vector3();
  private wallView: THREE.WebGLRenderTarget | null = null;
  private mirrorCam = new THREE.PerspectiveCamera();
  private points: PointLight[] = [];
  private pointPos = new Float32Array(MAX_POINTS * 4).fill(1);
  private pointCol = new Float32Array(MAX_POINTS * 3);
  private lengths = new Float32Array(MAX_LIGHTS);
  private lastAim = new Float32Array(MAX_LIGHTS * 2).fill(99);
  private gobos = new Float32Array(MAX_LIGHTS);
  private bounce = new Bounce();
  private contact = new Contact();
  private dust!: Dust;
  private shadowTurn = 0;
  private laserLight = 0;
  private lightCount = 0;
  private floorKey = '';
  private ambCacheId = -1;
  private ambCache: RGB[] = [];
  private zones: (PointLight & { key: number; n: number })[] = [];
  private _v0 = new THREE.Vector3();
  private _v1 = new THREE.Vector3();
  private _v2 = new THREE.Vector3();
  private _v3 = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement) {
    const edge = this.sunEdge.depthTexture!; edge.compareFunction = THREE.LessEqualCompare; edge.minFilter = edge.magFilter = THREE.LinearFilter;
    this.sunCopy.uniforms.uSunMap = { value: this.sunMap.depthTexture };
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' }));
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping;
    r.autoClear = false;
    r.info.autoReset = false;
    r.extensions.get('EXT_color_buffer_float');
    const noise = createNoiseVolume(), relief = createReliefMaps(noise), u = (value: unknown) => ({ value });
    this.shared = {
      uLights: u(this.field.texture), uGrid: u(this.field.grid), uGridBounds: u(this.field.bounds), uSlabHeight: u(SLAB_HEIGHT),
      uPoint: u(this.pointPos), uPointColor: u(this.pointCol), uPointCount: u(0),
      uScreenPos: u(vec4s(MAX_SCREENS)), uScreenDir: u(vec4s(MAX_SCREENS)), uScreenUv: u(vec4s(MAX_SCREENS)), uScreenCount: u(0), uScreenLevel: u(1),
      uVisual: u(null), uNoise: u(noise), uTime: u(0), uSkyLight: u(new THREE.Vector3()), uDusk: u(0), uNight: u(0), uSunDir: u(new THREE.Vector3(-0.42, 0.6, 0.68).normalize()), uSunCol: u(new THREE.Vector3()), uGround: u(new THREE.Vector3()), uSunBias: u(new THREE.Vector2(0.09, 0.0007)), uDayMix: u(0), uDawn: u(0), uStars: u(0), uSunMap: u(this.sunMap.depthTexture), uSunEdge: u(this.sunEdge.depthTexture), uSunMatrix: u(new THREE.Matrix4()), uBeat: u(0), uEnergy: u(0), uAmbient: u(new THREE.Vector3()), uStageBox: u(new THREE.Vector4(0, 0, 30, 0)),
      uGlowA: u(new THREE.Vector3()), uGlowB: u(new THREE.Vector3()), uGlowSky: u(new THREE.Vector3(1, 0.86, 0.76)), uWall: u(null), uWallMatrix: u(new THREE.Matrix4()), uPlain: u(0), uClipY: u(-100), uReflection: u(null), uReflectMatrix: u(new THREE.Matrix4()), uWet: u(1), uShadow: u(this.shadow.depthTexture), uShadowMatrix: u([0, 1, 2, 3].map(() => new THREE.Matrix4())),
      uBounceTex: u(this.bounce.texture), uBounceMin: u(this.bounce.min), uBounceSize: u(this.bounce.size), uBounce: u(0), uBounceFade: u(0),
      uRelief: u(relief.array), uMacroTex: u(relief.macro),
      uDepth: u(null), uHalfDepth: u(null), uCamForward: u(new THREE.Vector3()), uVolumeSize: u(new THREE.Vector2()), uInvViewProj: u(new THREE.Matrix4()), uHaze: u(0.05), uSmoke: u(1), uBeamFade: u(0), uThread: { value: new THREE.Vector4(1, 0.018, 0.45, 0) }, uUseDepth: u(1), uPixel: u(0.001), uFogColor: u(new THREE.Vector3()),
    };
    this.visuals = new Visuals(noise, this.shared.uTime);
    this.shared.uVisual.value = this.visuals.target.texture;
    this.post = new Post(r); this.dust = new Dust(this.shared);
    // Drawn once empty: a shadow sampler with no picture behind it stops everything that uses it, also in the halls.
    for (const t of [this.sunMap, this.sunEdge]) { this.renderer.setRenderTarget(t); this.renderer.clear(true, true, false); }
    this.renderer.setRenderTarget(null);
    this.world = new World(this.shared);
    this.crowd = new Crowd(this.shared);
    this.world.solids.add(this.crowd.group);
    this.particles = new Particles(this.shared);
    this.world.solids.add(this.particles.paperDraw.mesh);
    this.beams = createBeams(this.shared);
    this.volumeScene.add(this.beams, this.particles.puffDraw.mesh);
    this.beams.renderOrder = 0;
    this.particles.puffDraw.mesh.renderOrder = 1;
    this.flares = createFlares(this.shared);
    this.lasers = createLasers(this.shared);
    this.veils = createVeils(this.shared);
    this.volumeScene.add(this.veils.mesh);
    this.sprites.add(this.flares.mesh, this.lasers.mesh, this.particles.streakDraw.mesh);
    for (const m of this.sprites.children) m.renderOrder = 2; // after beams and smoke
    this.sky = createSky(this.shared);
    this.world.solids.add(this.sky);
    this.everything.add(this.world.solids, this.volumeScene, this.sprites);
    this.everything.matrixWorldAutoUpdate = false;
    this.volumeScene.matrixWorldAutoUpdate = false;
    this.world.solids.matrixWorldAutoUpdate = false;
  }

  /** Detail of the picture. Medium is what the show was tuned for. */
  private detail = GRAPHICS.medium;
  setGraphics(level: keyof typeof GRAPHICS) { this.detail = GRAPHICS[level]; this.shared.uBounce.value = this.detail.bounce ? (this.venue.bounce ?? 0) : 0; this.width = 0; }
  set crowdDensity(d: number) { this.crowd.density = d; }

  setSize(cssW: number, cssH: number, dpr: number, maxPixels = 2560 * 1440) {
    const k = Math.min(dpr, Math.sqrt(maxPixels / Math.max(1, cssW * cssH))), w = Math.max(2, Math.round(cssW * k)), h = Math.max(2, Math.round(cssH * k));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    for (const t of [this.hdr, this.volume, this.halfDepth, this.combined, this.reflection]) { t?.depthTexture?.dispose(); t?.dispose(); }
    const q = this.detail, hw = Math.ceil(w * q.smoke), hh = Math.ceil(h * q.smoke);
    const floatRT = !!this.renderer.extensions.get('EXT_color_buffer_float');
    this.hdr = new THREE.WebGLRenderTarget(w, h, { ...PACKED, samples: q.samples, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    this.volume = new THREE.WebGLRenderTarget(hw, hh, { type: THREE.HalfFloatType, depthBuffer: false });
    this.halfDepth = new THREE.WebGLRenderTarget(hw, hh, { type: floatRT ? THREE.FloatType : THREE.HalfFloatType, format: floatRT ? THREE.RedFormat : THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.combined = new THREE.WebGLRenderTarget(w, h, { ...PACKED, depthBuffer: false });
    this.reflection = new THREE.WebGLRenderTarget(Math.ceil(w * q.mirror), Math.ceil(h * q.mirror), { ...PACKED, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.shared.uReflection.value = this.reflection.texture;
    this.shared.uDepth.value = this.hdr.depthTexture;
    this.shared.uHalfDepth.value = this.halfDepth.texture;
    this.shared.uVolumeSize.value.set(hw, hh);
    this.post.resize(w, h);
    this.contact.resize(w, h); this.dust.resize(w, h);
    this.rig.camera.aspect = w / h;
    this.rig.camera.updateProjectionMatrix();
  }

  /** Low rooms where everything is close: shorter lasers, thinner haze sheets, people in the reflections. */
  private get small() { return !!this.venue.room && this.venue.room.half < 10; }

  /** Rebuilds the scene from the item list. Called on stage changes and after edits. */
  setStage(id: StageId, items: readonly Item[], mixer: Mixer) {
    const v = (this.venue = VENUES[id]);
    this.items = items;
    mixer.setRig(items, v.rig);
    this.world.build(items, v, mixer);
    this.colliders.build(items, v);
    this.flownAt.fill(9); if (this.skyOf !== id) this.flying.settle();
    this.field.setBounds(...v.bounds);
    const clear = this.world.access ? [under(this.world.access.flights[0], 1.6)] : [];
    const floor = id + this.crowd.density + clear.join() + JSON.stringify(items.filter((i) => i.kind === 'deck' || i.group === 'towers' || (i.kind === 'speaker' && i.content === 'sub')).map((i) => [i.p, i.s]));
    this.crowd.stage = v.id;
    this.crowd.sunny = !v.room;
    if (floor !== this.floorKey) this.crowd.build(v.crowd, (x, z, y) => DOORS[v.id].some((d) => Math.hypot(d.x - x, d.z - z) < 1.9) || v.outside?.(x, z) || clear.some((r) => inside(r, x, z)) || this.colliders.insideDeck(items, x, z, 0.75, y));
    if (floor !== this.floorKey) { const standing = this.crowd.standing; this.crowd.stroll(v.stroll ? new Folk(new Ground(v.stroll, obstaclesOf(items, itemBox, v.solid), standing), standing) : null); }
    this.floorKey = floor;
    this.particles.setItems(items, (i) => { const d = new THREE.Vector3(0, 1, 0).applyQuaternion(quatOf(i.r)); return [d.x, d.y, d.z]; });
    this.lastAim.fill(99);
    this.shared.uStageBox.value.set(v.rig.cx, v.rig.cz + (v.room ? 8 : 4), this.small ? 12 : 26, v.mirror.y);
    this.shared.uWet.value = v.mirror.wet;
    this.shared.uHaze.value = v.haze; (this.shared.uThread.value as THREE.Vector4).set(1, 0.018, 0.45, 0); this.shared.uBeamFade.value = v.rig.looks ? 0.15 : 0;
    const cam = this.rig.camera, far = v.far ?? 420; if (cam.far !== far) { cam.far = far; cam.updateProjectionMatrix(); }
    this.sky.scale.setScalar(far / 420); this.post.upsample.uniforms.uClear.value = v.air ? 1 : 0;
    this.post.upsample.uniforms.uFog.value = v.fog;
    this.shared.uBounce.value = this.detail.bounce ? (v.bounce ?? 0) : 0;
    this.shared.uBounceFade.value = v.room ? 0 : 1;
    if (v.bounce) {
      if (v.room) {
        this.bounce.setBounds(-v.room.half, 0, v.room.back, v.room.half, v.room.height, v.room.front);
      } else {
        const [bx0, bz0, bx1, bz1] = v.bounds, [mx0, mz0, mx1, mz1] = v.mirror.rect;
        const x0 = v.place ? Math.max(bx0, mx0 - 4) : Math.max(bx0, v.rig.cx - Math.max(22, v.rig.halfWidth * 1.35));
        const x1 = v.place ? Math.min(bx1, mx1 + 4) : Math.min(bx1, v.rig.cx + Math.max(22, v.rig.halfWidth * 1.35));
        const z0 = v.place ? Math.max(bz0, mz0) : Math.max(bz0, v.rig.cz - 22);
        const z1 = v.place ? Math.min(bz1, mz1) : Math.min(bz1, Math.max(v.rig.cz + 36, mz1 + 6));
        const y1 = v.place ? 14 : Math.max(12, (v.rig.top ?? v.rig.cy * 1.8) + 2);
        this.bounce.setBounds(x0, 0, z0, x1, y1, z1);
      }
    }
    this.sky.visible = !v.room;
    (this.shared.uSunBias.value as THREE.Vector2).set(v.contact ? 0.19 : 0.09, v.contact ? 0.00025 : 0.0007);
    this.shared.uStars.value = v.stars ? 1 : 0; (this.post.final.uniforms.uGrade.value as THREE.Vector3).set(...(v.grade ?? [1, 0, 1]));
    this.shared.uDusk.value = EVENING[v.sky ?? 'night'] ?? (id === 'street' ? 2 : id === 'shards' ? 3 : 1);
    this.crowd.all = !!v.mirrorWall;
    this.sunDrawn.set(9, 9, 9);
    if (this.skyOf !== id) { this.skyOf = id; this.sunClock = 0; }
    if (this.fabricOf !== id) {
      if (this.fabric) { this.world.solids.remove(this.fabric.mesh); this.fabric.dispose(); this.fabric = null; }
      if (v.fabric) { this.fabric = new Fabric(this.shared, v.fabric); this.world.solids.add(this.fabric.mesh); }
      this.fabricOf = id;
    }
    this.shadowLights = [];
    const spots = mixer.items.map((it, i) => ({ it, i })).filter(({ it }) => it.kind === 'spot');
    for (let k = 0; k < this.detail.shadows && spots.length >= 4; k++) this.shadowLights.push(spots[Math.floor(((k + 0.5) / 4) * spots.length)].i);
    mixer.items.forEach((it, i) => (this.gobos[i] = it.kind === 'spot' ? 1 + (i % 3) : 0));
    const sc = this.world.screens.slice(0, MAX_SCREENS), up = this.shared;
    up.uScreenCount.value = sc.length;
    sc.forEach(({ item: s, mesh, material }, i) => {
      const n = new THREE.Vector3(0, 0, 1).applyQuaternion(mesh.quaternion), r = material.uniforms.uRect.value as THREE.Vector4;
      up.uScreenPos.value[i].set(...s.p, s.s[0] * s.s[1]);
      up.uScreenDir.value[i].set(n.x, n.y, n.z, 1);
      up.uScreenUv.value[i].set((r.x + r.z) / 2, (r.y + r.w) / 2, 0, 0);
    });
    this.everything.updateMatrixWorld(true);
  }
  /** For the tools: everything moves, but nobody will see this frame, so the expensive pictures are not drawn. */
  unseen = false;
  /** Seconds that went by unseen; the exposure catches up with them in the next picture. */
  private owed = 0;
  resetView() { this.post.resetExposure(); }
  /** The lamps are not where they were: look again for where each beam lands. */
  moved() { this.lastAim.fill(99); }
  /** Draws another scene with the same film finish instead of the venue. */
  renderInstead(draw: (r: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget) => void, dt: number, time: number, output: THREE.WebGLRenderTarget | null = null) {
    this.renderer.info.reset();
    draw(this.renderer, this.hdr);
    this.post.final.uniforms.uTime.value = time;
    this.post.final.uniforms.uDay.value = this.hour === null ? 0 : phaseOf(this.hour).day * 0.6;
    this.post.finish(this.hdr, dt, output);
  }

  render(f: FrameInput, output: THREE.WebGLRenderTarget | null = null) {
    const r = this.renderer, s = this.shared, cam = this.rig.camera, { mixer } = f, amb = AMBIENCES[f.ambience];
    r.info.reset();
    s.uTime.value = f.time;
    s.uBeat.value = f.beat;
    s.uEnergy.value = this.venue.place ? 0 : mixer.energy; // Nobody dances in the street.
    this.rig.update(f.dt, f.time, this.venue, mixer.total);
    cam.updateMatrixWorld();
    this.fly(f);
    this.world.update(mixer, f.beat, f.ambience);
    if (this.ambCacheId !== f.ambience) { this.ambCacheId = f.ambience; this.ambCache = amb.colors.map((c) => hexToLinear(c)); }
    const palLin = this.ambCache;
    if (this.fabric) {
      this.winches.update(f.dt, Math.min(1, Math.max(0, f.beat - this.lastBeat)), f.voices);
      this.fabric.update(f.dt, this.winches, palLin, mixer.gate * f.intensity * (0.55 + 0.75 * mixer.total)); this.fabric.sort(this.rig.camera.position, f.dt);
    }
    if (this.venue.glow) {
      // The hidden light keeps the colours of the place until another ambience is chosen, and breathes with the show.
      const own = f.ambience === HOUSE[this.venue.id], k = mixer.gate * f.intensity * (0.75 + 0.6 * mixer.total);
      s.uGlowA.value.set(...(own ? this.venue.glow[0] : palLin[0])).multiplyScalar(k); s.uGlowB.value.set(...(own ? this.venue.glow[1] : palLin[2 % palLin.length])).multiplyScalar(k);
    }
    this.daylight(f.dt);
    this.world.scene?.update({ eye: this.rig.camera, dt: f.dt, time: f.time, beat: f.beat, energy: mixer.energy, level: mixer.gate * f.intensity * (1 - 0.3 * (s.uNight.value as number)), voices: f.voices, ambience: f.ambience, own: f.ambience === HOUSE[this.venue.id] });
    const movers = this.world.scene?.movers; if (movers && (s.uSunCol.value as THREE.Vector3).x > 0.01 && (this.sunFresh || this.shadeTurn++ % 2 === 0)) this.renderMovers(movers);
    this.lastBeat = f.beat;
    this.onPose?.();
    const gate = mixer.gate, fire = (kind: string, i: number) => {
      let l = 0;
      for (const v of f.voices) if (v.anim.sfx === kind && v.env > 0) {
        const it = this.sfxItems[i];
        if (v.layer.groups.length && it && !v.layer.groups.includes(it.group)) continue;
        l = Math.max(l, v.env * Math.min(1.5, v.layer.size));
      }
      return mixer.gate === 0 ? 0 : l;
    };
    this.particles.update(f.dt, this.venue.mirror.y, (e, i) => fire(e.kind, i), (i) => palLin[i % palLin.length]);
    this.particles.upload(cam.position);
    this.updateLights(f);
    this.updateLasers(f, gate);

    // Screens stay on at rest and step back a little while the rig is working.
    const v = this.visuals.material.uniforms, lvl = gate * f.intensity * lerp(1, 0.55, mixer.total);
    s.uScreenLevel.value = 0.95 * lvl;
    v.uBeat.value = f.beat; v.uEnergy.value = mixer.energy; v.uVisualId.value = amb.visual; v.uPaletteCount.value = palLin.length;
    for (let i = 0; i < palLin.length; i++) (v.uPalette.value[i] as THREE.Vector3).set(...palLin[i]);
    for (let i = 0; i < s.uScreenCount.value; i++) s.uScreenDir.value[i].w = s.uScreenLevel.value * 1.5;
    if (s.uScreenCount.value > 0) this.post.draw(this.visuals.material, this.visuals.target);
    if (this.crowd.count) this.post.draw(this.crowd.mapMaterial, this.crowd.mapTarget);
    this.crowd.updateDetail(cam);
    this.world.scene?.simulate?.((m, t) => this.post.draw(m, t), this.lightCount);
    this.crowd.you = this.world.walking ? { x: cam.position.x, y: cam.position.y - 1.68, z: cam.position.z } : null;
    this.crowd.animate(f.time, f.beat, s.uEnergy.value as number, cam);
    if (this.unseen) { this.owed += f.dt; return; }
    this.renderShadows(mixer);

    s.uPixel.value = (2 * Math.tan((cam.fov * Math.PI) / 360)) / this.height;
    if (this.mirrorShow === 2) this.hush(true);
    this.renderWall(cam);
    if (this.mirrorShow) this.hush(this.mirrorShow === 1);
    this.renderReflection(cam);

    s.uClipY.value = -100;
    r.setRenderTarget(this.hdr);
    r.setClearColor(0x000000, 1);
    r.clear(true, true, false);
    this.volumeScene.visible = false;
    r.render(this.everything, cam);
    this.volumeScene.visible = true;

    s.uUseDepth.value = 1;
    cam.getWorldDirection(s.uCamForward.value as THREE.Vector3);
    const ld = this.post.linearDepth.uniforms;
    ld.uDepth.value = this.hdr.depthTexture; ld.uNearFar.value.set(cam.near, cam.far);
    this.post.draw(this.post.linearDepth, this.halfDepth);
    r.setRenderTarget(this.volume);
    r.setClearColor(0x000000, 0);
    r.clear(true, false, false);
    r.render(this.volumeScene, cam);
    if (this.venue.dust && this.detail.contact && (s.uSunCol.value as THREE.Vector3).x > 0.05) this.dust.render(this.venue, mixer.energy, cam, this.volume, (m, t) => this.post.draw(m, t));

    const up = this.post.upsample.uniforms;
    up.uContactGain.value = this.detail.contact ? (this.venue.bounce ? 0.95 : cam.position.y < 40 ? this.venue.contact ?? 0 : 0) : 0;
    if (up.uContactGain.value) up.uContact.value = this.contact.render(this.halfDepth.texture, cam, (m, t) => this.post.draw(m, t));
    up.uVolume.value = this.volume.texture; up.uDepth.value = this.hdr.depthTexture; up.uHalfDepth.value = this.halfDepth.texture;
    up.uVolumeSize.value.set(this.volume.width, this.volume.height); up.uNearFar.value.set(cam.near, cam.far); up.uFogColor.value.copy(s.uFogColor.value);
    up.uScene.value = this.hdr.texture;
    this.post.draw(this.post.upsample, this.combined);
    if (this.mirrorShow === 1) this.hush(false);
    this.post.final.uniforms.uTime.value = f.time;
    this.post.finish(this.combined, f.dt + this.owed, output); this.owed = 0;
    if (this.overlay.children.length) { r.setRenderTarget(output); r.render(this.overlay, cam); }
  }

  /** The scene once more, from another camera, with the light it has plus `light`. */
  picture(cam: THREE.Camera, to: THREE.WebGLRenderTarget, light: RGB) {
    const s = this.shared, r = this.renderer, a = s.uAmbient.value as THREE.Vector3, was = a.clone(), depth = s.uUseDepth.value, clip = s.uClipY.value, plain = s.uPlain.value, keep = s.uReflection.value, vol = this.volumeScene.visible;
    a.set(...light); s.uUseDepth.value = 0; s.uClipY.value = -100; s.uPlain.value = 1; s.uReflection.value = this.visuals.target.texture; this.volumeScene.visible = false;
    r.setRenderTarget(to); r.setClearColor(0x000000, 1); r.clear(true, true, false); r.render(this.everything, cam);
    a.copy(was); s.uUseDepth.value = depth; s.uClipY.value = clip; s.uPlain.value = plain; s.uReflection.value = keep; this.volumeScene.visible = vol;
  }

  /** Everything the show adds, out for one pass of the frame, and back again. */
  private hush(on: boolean) {
    const s = this.shared, q = (this.quiet ??= { on: false, points: 0, level: 0, ambient: new THREE.Vector3(), dark: new THREE.DataTexture(new Float32Array(4 * 4 * MAX_LIGHTS), 4, MAX_LIGHTS, THREE.RGBAFormat, THREE.FloatType) }), a = s.uAmbient.value as THREE.Vector3;
    if (q.on === on) return;
    q.on = on;
    if (on) { q.dark.needsUpdate = q.points === 0; q.points = s.uPointCount.value; q.level = s.uScreenLevel.value; q.ambient.copy(a); s.uPointCount.value = Math.min(q.points, this.fixed); s.uScreenLevel.value = 0; a.set(0.006, 0.0065, 0.009); }
    else { s.uPointCount.value = q.points; s.uScreenLevel.value = q.level; a.copy(q.ambient); }
    s.uLights.value = on ? q.dark : this.field.texture;
    this.beams.visible = !on && (this.beams.geometry as THREE.InstancedBufferGeometry).instanceCount > 0;
    for (const m of [this.flares, this.lasers, this.veils, this.particles.streakDraw]) m.mesh.visible = !on && m.count > 0;
    this.world.dim(on);
  }
  private quiet: { on: boolean; points: number; level: number; ambient: THREE.Vector3; dark: THREE.DataTexture } | null = null;
  /** How many of the point lights belong to the place itself. */
  private fixed = 0;
  private get sfxItems() { return (this._sfx.src === this.items ? this._sfx : (this._sfx = { src: this.items, list: this.items.filter((i) => ['flame', 'co2', 'spark', 'confetti', 'firework'].includes(i.kind)) })).list; }
  private _sfx: { src: readonly Item[] | null; list: Item[] } = { src: null, list: [] };

  private updateLights({ mixer, time, dt }: FrameInput) {
    const w = this.world, F = this.field;
    let n = 0, ar = 0, ag = 0, ab = 0, fl = 0;
    const B = this.bounce, hasBounce = !!(this.venue.bounce && this.detail.bounce), room = hasBounce || mixer.rig.looks ? this.venue.room : null;
    const isCellar = this.venue.id === 'cellar';
    const [btr, btg, btb] = bounceTint(this.venue);
    B.begin();
    const fa = this.flares.arrays, zones = this.zones;
    let zoneCount = 0;
    for (let i = 0; i < mixer.lights.length; i++) {
      const l = mixer.lights[i], lv = mixer.level[i], p = lv * lv, o = i * 3, r = mixer.color[o], g = mixer.color[o + 1], b = mixer.color[o + 2];
      const x = w.lensPos[o], y = w.lensPos[o + 1], z = w.lensPos[o + 2], dx = w.lensDir[o], dy = w.lensDir[o + 1], dz = w.lensDir[o + 2];
      if (l.kind === 'laser' || l.group === mixer.rig.looks?.row) continue;
      if (fl < this.flares.capacity) {
        const wide = l.kind === 'strobe' || l.kind === 'blinder', gain = p * (wide ? 7 : l.kind === 'wash' ? 3 : 5.5) * (mixer.rig.looks && !wide ? 0.06 : 1);
        const f4 = fl * 4, f3 = fl * 3;
        fa.iPos[f4] = x; fa.iPos[f4 + 1] = y; fa.iPos[f4 + 2] = z; fa.iPos[f4 + 3] = wide ? 1.15 : l.kind === 'wash' ? 0.55 : 0.6;
        fa.iDir[f4] = dx; fa.iDir[f4 + 1] = dy; fa.iDir[f4 + 2] = dz; fa.iDir[f4 + 3] = wide ? 1.2 : l.kind === 'wash' ? 3 : 10;
        fa.iColor[f3] = r * gain; fa.iColor[f3 + 1] = g * gain; fa.iColor[f3 + 2] = b * gain;
        fl++;
      }
      if (l.kind === 'strobe' || l.kind === 'blinder') {
        // Panels light everything around them; close neighbours are merged into one source.
        if (p < 0.004) continue;
        const key = (Math.round(x / 7) + 512) * 1024 + (Math.round(y / 7) + 512), q = p * (l.kind === 'strobe' ? 95 : 150);
        let c: (PointLight & { key: number; n: number }) | undefined;
        for (let zi = 0; zi < zoneCount; zi++) if (zones[zi].key === key) { c = zones[zi]; break; }
        if (c) { c.n++; c.x += x + dx * 0.6; c.y += y + dy * 0.6; c.z += z + dz * 0.6; c.r += r * q; c.g += g * q; c.b += b * q; }
        else {
          const zObj = zones[zoneCount] ?? (zones[zoneCount] = { key: 0, n: 0, x: 0, y: 0, z: 0, radius: 1.5, r: 0, g: 0, b: 0 });
          zObj.key = key; zObj.n = 1; zObj.x = x + dx * 0.6; zObj.y = y + dy * 0.6; zObj.z = z + dz * 0.6; zObj.radius = 1.5; zObj.r = r * q; zObj.g = g * q; zObj.b = b * q;
          zoneCount++;
        }
        ar += r * p * 3; ag += g * p * 3; ab += b * p * 3;
        continue;
      }
      ar += r * p; ag += g * p; ab += b * p;
      if (n >= MAX_LIGHTS || p < 0.0004) continue;
      const opt = OPTICS[l.kind], lens = opt.lens * (mixer.rig.looks && l.kind === 'beam' ? (l.group === 'columns' ? 0.26 : 0.36) : 1), k = opt.k * mixer.zoom[i], power = opt.power * p / Math.max(1, mixer.zoom[i] ** 1.3);
      // The landing point is only searched again when the head has moved.
      if (Math.abs(this.lastAim[i * 2] - mixer.yaw[i]) + Math.abs(this.lastAim[i * 2 + 1] - mixer.pitch[i]) > 0.002) {
        this.lastAim[i * 2] = mixer.yaw[i]; this.lastAim[i * 2 + 1] = mixer.pitch[i];
        this.lengths[i] = this.colliders.cast(x, y, z, dx, dy, dz, opt.reach);
      }
      if (hasBounce) {
        const len = this.lengths[i];
        if (room) {
          // Where the beam lands, that patch of wall or floor becomes a lamp with the room's colour.
          const hx = x + dx * len, hy = Math.max(0.05, y + dy * len), hz = z + dz * len, floor = hy < 0.12, flux = power * k * k * 1.3 * (floor ? (isCellar ? 0.35 : 0.55) : 1);
          let nx = floor ? 0 : -hx, ny = floor ? 1 : room.height * 0.35 - hy, nz = 0; const q = Math.hypot(nx, ny) || 1; nx /= q; ny /= q;
          if (hz < room.back + 0.3 || hz > room.front - 0.3) { nx = 0; ny = 0; nz = hz < 0 ? 1 : -1; }
          B.add(hx + nx * 0.15, hy + ny * 0.15, hz + nz * 0.15, nx, ny, nz, r * flux * btr, g * flux * btg, b * flux * btb);
        } else if (len < opt.reach * 0.96) {
          // Outdoors: only beams that strike ground, stage or structures bounce back upwards.
          const hx = x + dx * len, hy = Math.max(0.05, y + dy * len), hz = z + dz * len, flux = power * k * k * 1.25;
          let nx = -dx * 0.3, ny = 1, nz = -dz * 0.3; const q = Math.hypot(nx, ny, nz) || 1; nx /= q; ny /= q; nz /= q;
          B.add(hx + nx * 0.15, hy + ny * 0.15, hz + nz * 0.15, nx, ny, nz, r * flux * btr, g * flux * btg, b * flux * btb);
        }
      }
      // The cone ends square to its axis, so on the ground a slanted one must run on until its far edge lands too.
      let lit = this.lengths[i];
      // A lamp turned to the wall right beside it would leave a stub of light in the air.
      const near = this.venue.hung ? Math.min(1, Math.max(0, lit - 1.8)) : 1;
      if (near === 0) continue;
      if (dy < -0.05 && y + dy * lit < 0.05) lit += Math.min(6, (lit * k + opt.lens) * Math.sqrt(1 - dy * dy) / -dy);
      // The same on walls and ceiling, or the beam would seem to stop in mid-air in front of them. What runs past is behind the wall.
      if (room && (this.venue.hung || mixer.rig.looks)) {
        const hx = Math.abs(x + dx * lit), hy = y + dy * lit, hz = z + dz * lit, c = hx > room.half - 0.1 ? Math.abs(dx) : hz > room.front - 0.1 || hz < room.back + 0.1 ? Math.abs(dz) : hy > room.height - 0.1 ? dy : 0;
        if (c > 0.02) lit += 0.3 + Math.min(8, (lit * k + opt.lens) * Math.sqrt(1 - c * c) / c);
      }
      F.set(n++, x, y, z, dx, dy, dz, k, lens / k, lit, r * power * near, g * power * near, b * power * near, mixer.rig.looks ? Math.max(opt.soft, 0.6) : opt.soft, this.gobos[i], time * 0.5 * (i % 2 ? 1 : -1), this.shadowLights.indexOf(i));
    }
    for (const q of this.extra.beams) if (n < MAX_LIGHTS) F.set(n++, q[0], q[1], q[2], q[3], q[4], q[5], q[9], 0.12 / q[9], q[10] || this.colliders.cast(q[0], q[1], q[2], q[3], q[4], q[5], 300), q[6], q[7], q[8], q[11] ?? 0.1, 0, 0, -1);
    for (const q of this.extra.flares) if (fl < this.flares.capacity) { fa.iPos.set([q[0], q[1], q[2], q[6]], fl * 4); fa.iDir.set([q[7] ?? 0, q[8] ?? 0, q[9] ?? 1, q[10] ?? 0], fl * 4); fa.iColor.set([q[3], q[4], q[5]], fl++ * 3); }
    F.build((this.lightCount = n));
    (this.beams.geometry as THREE.InstancedBufferGeometry).instanceCount = n;
    this.beams.visible = n > 0;
    this.flares.count = fl;
    this.flares.commit();
    const pts = this.points;
    pts.length = 0;
    if (mixer.rig.looks) for (const [name, look] of Object.entries(mixer.rig.looks.set)) { const k = (mixer.looks.share.get(name) ?? 0) * mixer.gate; if (k > 0.01 && !mixer.muted.has('glow')) for (const q of look.lights) { const c = hexToLinear(q.color); if (pts.length < 8) pts.push({ x: q.at[0], y: q.at[1], z: q.at[2], radius: 1.5, r: c[0] * q.level * k, g: c[1] * q.level * k, b: c[2] * q.level * k }); } }
    for (const l of this.extra.lamps) if (pts.length < 8 && l.r + l.g + l.b > 1e-4) pts.push(l);
    for (const l of this.world.lamps.length > 14 ? this.nearLamps(14) : this.world.lamps) if (l.r + l.g + l.b > 1e-4) pts.push(l);
    this.fixed = pts.length;
    for (const l of this.world.stripLamps) if (pts.length < 16 && l.r + l.g + l.b > 1e-4) pts.push(l);
    this.particles.collectLights(pts, MAX_POINTS - 2, time);
    for (let zi = 0; zi < zoneCount && pts.length < MAX_POINTS; zi++) {
      const z = zones[zi], invN = 1 / z.n;
      z.x *= invN; z.y *= invN; z.z *= invN;
      pts.push(z);
    }
    for (let i = 0; i < pts.length; i++) {
      const q = pts[i], i4 = i * 4, i3 = i * 3;
      this.pointPos[i4] = q.x; this.pointPos[i4 + 1] = q.y; this.pointPos[i4 + 2] = q.z; this.pointPos[i4 + 3] = q.radius;
      this.pointCol[i3] = q.r; this.pointCol[i3 + 1] = q.g; this.pointCol[i3 + 2] = q.b;
    }
    this.shared.uPointCount.value = pts.length;
    if (hasBounce) {
      const ps = isCellar ? 0.8 : room ? 0.65 : 0.55, ss = isCellar ? 1.6 : 1.1;
      const sx = room ? 0.92 : 1, sy = room ? 0.94 : 1;
      for (const q of pts) B.add(q.x * sx, q.y * sy, q.z, 0, 0, 0, q.r * ps, q.g * ps, q.b * ps);
      for (const q of this.world.stripLamps) B.add(q.x * (room ? 0.9 : 1), q.y * sy, q.z, 0, 0, 0, q.r * ss, q.g * ss, q.b * ss);
      B.update(dt);
    }
    // Bounce: a small share of all the light comes back from floor, smoke and structure.
    const m = Math.max(1, mixer.lights.length), club = this.small ? 0.8 : this.venue.room?.style === 'hall' ? 2.4 : 1, a = this.shared.uAmbient.value as THREE.Vector3, k = 0.2 * club * (this.venue.rig.looks ? 0.01 : 1);
    let fr = 0, fg = 0, fb = 0;
    for (const q of pts) { fr += q.r * 0.00009; fg += q.g * 0.00009; fb += q.b * 0.00009; }
    const least = this.venue.rig.looks ? 0.1 : 1;
    a.set((ar / m) * k + 0.006 * least + fr, (ag / m) * k + 0.0065 * least + fg + this.laserLight, (ab / m) * k + 0.009 * least + fb);
    a.addScalar(this.workLight * 0.2);
    (this.shared.uFogColor.value as THREE.Vector3).copy(a).multiplyScalar(this.venue.room ? 0.15 : 0.07).addScaledVector(this.shared.uSkyLight.value as THREE.Vector3, this.venue.air ?? 0);
    const wet = this.smokeNow += (this.smoke - this.smokeNow) * Math.min(1, dt * 0.9); this.shared.uSmoke.value = wet; this.post.upsample.uniforms.uFog.value = this.venue.fog * wet;
    const under = this.post.upsample.uniforms.uFogTop.value as THREE.Vector4; under.w = 1e5;
    if (this.venue.rig.looks) {
      this.shared.uBeamFade.value = 0.15 * Math.sqrt(wet); const f = this.shared.uFogColor.value as THREE.Vector3, e = this.rig.camera.matrixWorld.elements; under.set(e[13], -e[9], Math.tan((this.rig.camera.fov * Math.PI) / 360) * e[5], 0);
      for (const [name, look] of Object.entries(this.venue.rig.looks.set)) { const k = (mixer.looks.share.get(name) ?? 0) * mixer.gate; under.w += (look.top ?? 14) * (mixer.looks.share.get(name) ?? 0); if (look.air && k > 0.01) { const c = hexToLinear(look.air[0]); f.x += c[0] * look.air[1] * k; f.y += c[1] * look.air[1] * k; f.z += c[2] * look.air[1] * k; } }
    }
    mixer.extraLight = this.particles.glow();
  }

  /** A street has more lamps than one frame can afford, so the closest ones win. */
  private nearLamps(n: number) { const c = this.rig.camera.position; return this.world.lamps.filter((l) => l.r + l.g + l.b > 1e-4).map((l) => ({ l, d: ((l.x - c.x) ** 2 + (l.z - c.z) ** 2) / (4 + l.r + l.g + l.b) })).sort((a, b) => a.d - b.d).slice(0, n).map((o) => o.l); }

  private updateLasers({ voices, mixer, ambience, intensity }: FrameInput, gate: number) {
    const L = this.lasers, V = this.veils, up = this._v0, right = this._v1, d = this._v2, prev = this._v3;
    const flaresBefore = this.flares.count;
    L.count = V.count = 0;
    this.laserLight = 0;
    if (mixer.rig.looks) this.drawLook(mixer, mixer.rig.looks, gate, intensity);
    else for (const v of voices) {
      if (!v.anim.laser || v.env <= 0.001) continue;
      const c = v.layer.color ? hexToLinear(v.layer.color) : laserColor(ambience), g = v.env * gate * intensity, tunnel = v.anim.laser === 'tunnel';
      const cyc = v.travel * v.anim.rate;
      this.laserLight += 0.012 * g * c[1];
      mixer.lights.forEach((l, i) => {
        if (l.kind !== 'laser' || (v.layer.groups.length && !v.layer.groups.includes(l.group))) return;
        const o = i * 3, x = this.world.lensPos[o], y = this.world.lensPos[o + 1], z = this.world.lensPos[o + 2];
        d.set(this.world.lensDir[o], this.world.lensDir[o + 1], this.world.lensDir[o + 2]);
        const tiltBase = Math.asin(clamp(d.y, -1, 1)), yaw = Math.atan2(d.x, d.z), n = tunnel ? 22 : 15;
        const spread = (tunnel ? 0.3 + 0.09 * Math.sin(TAU * cyc * 0.5) : 0.72 * (0.72 + 0.28 * Math.cos(TAU * cyc * 0.5))) * v.layer.size;
        const tilt = tiltBase + (tunnel ? 0 : 0.2 * Math.sin(TAU * cyc + l.s * 1.5)), roll = tunnel ? TAU * cyc * 0.5 * (l.s < 0 ? -1 : 1) : 0.22 * Math.sin(TAU * cyc * 0.25) * Math.sign(l.s || 1);
        const cx = Math.sin(yaw) * Math.cos(tilt), cy = Math.sin(tilt), cz = Math.cos(yaw) * Math.cos(tilt);
        right.set(cz, 0, -cx).normalize();
        up.set(cx, cy, cz).cross(right);
        for (let j = 0; j <= n; j++) {
          const a = tunnel ? (j / n) * TAU + roll : (j / n - 0.5) * 2 * spread, s1 = tunnel ? Math.sin(spread) * Math.cos(a) : Math.sin(a) * Math.cos(roll), s2 = tunnel ? Math.sin(spread) * Math.sin(a) : Math.sin(a) * Math.sin(roll), f = tunnel ? Math.cos(spread) : Math.cos(a);
          d.set(cx * f + right.x * s1 + up.x * s2, cy * f + right.y * s1 + up.y * s2, cz * f + right.z * s1 + up.z * s2);
          const max = 300, len = this.colliders.cast(x, y, z, d.x, d.y, d.z, max);
          if (!(tunnel && j === n) && L.count < L.capacity) {
            L.arrays.iFrom.set([x, y, z], L.count * 3);
            L.arrays.iTo.set([x + d.x * len, y + d.y * len, z + d.z * len], L.count * 3);
            const b = 2.6 * g;
            L.arrays.iColor.set([c[0] * b, c[1] * b, c[2] * b], L.count++ * 3);
          }
          d.multiplyScalar(len);
          if (j > 0 && V.count < V.capacity) {
            V.arrays.iFrom.set([x, y, z], V.count * 3);
            V.arrays.iA.set([prev.x, prev.y, prev.z], V.count * 3);
            V.arrays.iB.set([d.x, d.y, d.z], V.count * 3);
            const b = (this.small ? 0.07 : 0.2) * g;
            V.arrays.iColor.set([c[0] * b, c[1] * b, c[2] * b], V.count++ * 3);
          }
          prev.copy(d);
        }
        if (this.flares.count < this.flares.capacity) {
          const k = this.flares.count++, fa = this.flares.arrays;
          fa.iPos.set([x, y, z, 0.7], k * 4); fa.iDir.set([this.world.lensDir[o], this.world.lensDir[o + 1], this.world.lensDir[o + 2], 1.5], k * 4); fa.iColor.set([c[0] * 3 * g, c[1] * 3 * g, c[2] * 3 * g], k * 3);
        }
      });
    }
    for (const q of this.extra.lines) if (L.count < L.capacity) { L.arrays.iFrom.set([q[0], q[1], q[2]], L.count * 3); L.arrays.iTo.set([q[3], q[4], q[5]], L.count * 3); L.arrays.iColor.set([q[6], q[7], q[8]], L.count++ * 3); }
    if (L.count) this.onLaser?.(L as never);
    const x = this.extra; x.beams.length = x.lines.length = x.flares.length = x.lamps.length = 0;
    L.commit();
    V.commit();
    if (this.flares.count !== flaresBefore) this.flares.commit();
  }

  /** What a look has besides its lamps: the row of threads, the lasers, the tubes and the lit smoke. */
  private landed = 0;
  /** How thick the smoke is, everywhere: 1 is what each place was designed with. It drifts there, as smoke does. */
  smoke = 1; private smokeNow = 1;
  private drawLook(mixer: Mixer, looks: Looks, gate: number, intensity: number) {
    const L = this.lasers, w = this.world, { row, land } = looks, F = this.flares, fa = F.arrays, cam = this.rig.camera.position;
    const line = (x: number, y: number, z: number, tx: number, ty: number, tz: number, r: number, g: number, b: number) => {
      if (L.count >= L.capacity) return;
      L.arrays.iFrom.set([x, y, z], L.count * 3); L.arrays.iTo.set([tx, ty, tz], L.count * 3); L.arrays.iColor.set([r, g, b], L.count++ * 3);
    };
    const spot = (x: number, y: number, z: number, size: number, r: number, g: number, b: number, top = 0) => {
      if (F.count >= F.capacity) return;
      const k = F.count++, ex = cam.x - x, ey = cam.y - y, ez = cam.z - z, e = Math.hypot(ex, ey, ez) || 1;
      fa.iPos.set([x, y, z, size], k * 4); fa.iDir.set([ex / e, ey / e, ez / e, -top], k * 4); fa.iColor.set([r, g, b], k * 3);
    };
    const lit = !mixer.muted.has(row), n = mixer.lights.reduce((m, l) => m + Number(l.group === row), 0);
    let at = 0, landed = 0;
    mixer.lights.forEach((l, i) => {
      if (l.group !== row) return;
      const o = i * 3, lv = mixer.level[i], x = w.lensPos[o], y = w.lensPos[o + 1], z = w.lensPos[o + 2], dx = w.lensDir[o], dy = w.lensDir[o + 1], dz = w.lensDir[o + 2];
      const r = mixer.color[o], g = mixer.color[o + 1], b = mixer.color[o + 2], p = lv * lv, dot = lit ? (0.05 + p) * gate * intensity : 0;
      // The row nearer the audience: a thread that meets it ends there, and its dot lights up.
      const far = ((at + 0.5) / n * 2 - 1) * land.half * (n / (n - 1)); at++;
      let len = 0, hit = 0;
      if (lv > 0.02) {
        const s = dz > 0.05 ? (land.z - z) / dz : 0;
        if (s > 0 && Math.abs(y + dy * s - land.y) < 0.4 && Math.abs(x + dx * s) < land.half + 0.3) { len = s; hit = p; landed = Math.max(landed, Math.min(1, p * 3)); } else len = this.colliders.cast(x, y, z, dx, dy, dz, 300);
        line(x, y, z, x + dx * len, y + dy * len, z + dz * len, r * p * 1.9, g * p * 1.9, b * p * 1.9);
      }
      if (dot > 0.001) { spot(x, y, z, 0.03, r * dot, g * dot, b * dot); const q = (0.16 * this.landed + 0.9 * hit) * gate * intensity * 0.8; spot(far, land.y + 0.12, land.z, 0.05, r * q, g * q, b * q); }
    });
    this.landed = landed;
    let wide = 0, thin = 0;
    for (const [name, look] of Object.entries(looks.set)) { const k = mixer.looks.share.get(name) ?? 0; wide += k * (look.wide ?? 1); thin += k * (look.fade ?? 0.03); }
    (this.shared.uThread.value as THREE.Vector4).set((wide || 1) * 0.7, thin, 0.12, 0.09);
    for (const [name, look] of Object.entries(looks.set)) {
      const k = (mixer.looks.share.get(name) ?? 0) * gate * intensity;
      if (k < 0.004) continue;
      for (const q of look.threads) {
        if (mixer.muted.has(q.group)) continue;
        const c = hexToLinear(q.color), p = q.level * k * 2.6;
        line(...q.from, ...q.to, c[0] * p, c[1] * p, c[2] * p);
      }
      for (const q of look.glows) if (!mixer.muted.has(q.group)) { const c = hexToLinear(q.color), p = q.level * k * this.smokeNow; spot(...q.at, q.size, c[0] * p, c[1] * p, c[2] * p, q.top); }
    }
  }

  /** Swings the hanging body and everything bolted to it. */
  private fly(f: FrameInput) {
    const h = this.venue.hung; if (!h) return;
    if (this.flownStill) this.flying.settle(); else this.flying.update(f.dt, this.flown);
    const n = [...this.flying.now, ...this.flying.sway];
    if (n.every((v, i) => Math.abs(v - this.flownAt[i]) < 0.00002)) return;
    this.flownAt = n;
    const L = HANGS.left, was = new THREE.Quaternion().setFromEuler(new THREE.Euler(L[0], L[1], L[2])), turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(n[0], n[1], n[2])).multiply(was.invert()), at = new THREE.Vector3(...h.at);
    const by = new THREE.Matrix4().compose(at.clone().add(this._v0.set(n[4], n[3], n[5])).sub(at.clone().applyQuaternion(turn)), turn, new THREE.Vector3(1, 1, 1));
    this.world.screens.slice(0, MAX_SCREENS).forEach(({ item, mesh }, i) => {
      if (!h.groups.includes(item.group)) return;
      const p = this._v0.set(...item.p).applyMatrix4(by), pos = this.shared.uScreenPos.value[i], dir = this.shared.uScreenDir.value[i]; pos.set(p.x, p.y, p.z, pos.w);
      p.set(0, 0, 1).applyQuaternion(mesh.quaternion).applyQuaternion(turn); dir.set(p.x, p.y, p.z, dir.w);
    });
    this.world.fly(by, turn); this.colliders.move(by, turn); this.lastAim.fill(99);
  }
  /** Sky, sun and their light for this frame. */
  private daylight(dt: number) {
    const v = this.venue, s = this.shared, day = this.post.final.uniforms.uDay, light = s.uSkyLight.value as THREE.Vector3, sun = s.uSunCol.value as THREE.Vector3, dir = s.uSunDir.value as THREE.Vector3, own = v.sky ?? 'night', l = v.skyLight ?? (own === 'night' ? CITY_LIGHT : EVENING_LIGHT);
    s.uDayMix.value = s.uDawn.value = day.value = 0; sun.set(0, 0, 0); dir.copy(LOW_SUN);
    if (v.room) { s.uNight.value = 1; light.set(0, 0, 0); }
    else {
      const p = this.hour === null ? null : phaseOf(this.hour), n = p ? p.night : own === 'day' || own === 'coast' ? nightAt((this.sunClock += dt)) : own === 'night' || own === 'desert' ? 1 : 0;
      if (own === 'day') {
        // The lagoon was built around its own sun, so it only takes how late it is.
        const k = p ? Math.min(1, p.night + 0.5 * (1 - p.night - p.day)) : n, low = Math.min(1, k * 2.2);
        s.uDawn.value = p?.morning ? 1 : 0; s.uNight.value = k; day.value = 1 - k; s.uHaze.value = v.haze * (1 + 0.9 * k); light.set(...l).lerp(DUSK, low).lerp(LAGOON, k); sun.set(5 * (1 - k), 4.65 * (1 - low * 0.55) * (1 - k), 4.1 * (1 - low * 0.8) * (1 - k));
      } else {
        s.uNight.value = n; if (own === 'coast') s.uHaze.value = v.haze * (1 - 0.15 * n);
        if (own === 'desert') light.set(...(p ? EVENING_LIGHT : l)).multiplyScalar(p ? 0.6 : 1); else light.set(...l);
        if (p) {
          if (p.morning) light.multiply(this._v0.set(0.88, 0.95, 1.2));
          light.lerp(DAY, p.day).lerp(own === 'desert' ? this._v0.set(...l) : v.nightLight ? this._v0.set(...v.nightLight) : NIGHT, n);
          s.uDayMix.value = day.value = p.day; s.uDawn.value = p.morning ? 1 : 0; sun.set(...p.light); dir.set(...p.sun); if (v.sunHigh) { dir.y *= v.sunHigh; dir.normalize(); light.multiplyScalar(1 - 0.2 * p.day); }
        } else if (own === 'coast') light.lerp(NIGHT, n); else if (own === 'night') light.set(0, 0, 0);
      }
    }
    if (v.contact) this.world.dimLamps(s.uDayMix.value as number);
    // Pale ground in the sun lights whatever hangs over it from below.
    if (v.contact) (s.uGround.value as THREE.Vector3).copy(sun).multiplyScalar(Math.max(dir.y, 0)).multiply(this._v0.set(0.25, 0.225, 0.185)); else (s.uGround.value as THREE.Vector3).set(0, 0, 0);
    if (this.crowd.shadeMesh) this.crowd.shadeMesh.visible = sun.x > 0.05;
    this.sunFresh = sun.x > 0.01 && this.renderSun(dir);
  }
  private shadeTurn = 0;
  private sunFresh = false;
  /** What moves is drawn over a fresh copy of the shadows that stand still. Only the sharp map gets it; the soft edges are looked for in the other. */
  private renderMovers(movers: THREE.Mesh[]) {
    const r = this.renderer, solids = this.world.solids, cam = this.sunCam, clear = r.autoClear;
    for (const o of movers) o.layers.enable(SUN_LAYER);
    if (!this.sunFresh) this.post.draw(this.sunCopy, this.sunEdge);
    r.setRenderTarget(this.sunEdge); r.autoClear = false; cam.layers.set(SUN_LAYER); solids.overrideMaterial = this.shadowMat;
    r.render(solids, cam);
    solids.overrideMaterial = null; cam.layers.set(0); r.autoClear = clear;
  }
  /** These do not move, so they are only drawn again when the sun has. True when they were. */
  private renderSun(dir: THREE.Vector3): boolean {
    if (this.sunDrawn.distanceToSquared(dir) < 0.00004) return false;
    this.sunDrawn.copy(dir);
    const r = this.renderer, w = this.world, cam = this.sunCam, bare = this.venue.sky === 'day' || this.venue.sky === 'coast', solids = w.solids, hidden = [...solids.children.filter((c) => c !== w.casters && c !== w.root), ...(w.scene ? [w.scene.root] : [])].filter((c) => c.visible), z = this.venue.rig.cz + 18;
    r.setRenderTarget(this.sunMap); r.clear(true, true, false);
    cam.position.set(this.venue.rig.cx, 0, z).addScaledVector(dir, 130); cam.lookAt(this.venue.rig.cx, 0, z); cam.updateMatrixWorld();
    (this.shared.uSunMatrix.value as THREE.Matrix4).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    if (!bare) {
      hidden.forEach((c) => (c.visible = false)); solids.overrideMaterial = this.shadowMat;
      r.render(solids, cam);
      solids.overrideMaterial = null; hidden.forEach((c) => (c.visible = true));
    }
    this.post.draw(this.sunCopy, this.sunEdge);
    return true;
  }

  private renderShadows(mixer: Mixer) {
    const r = this.renderer, w = this.world, cam = this.shadowCam, half = SHADOW_SIZE / 2;
    if (!this.shadowLights.length || this.shadowLights.every((i) => mixer.level[i] < 0.02)) return;
    const solids = w.solids, hidden = solids.children.filter((c) => c !== w.casters && c.visible);
    hidden.forEach((c) => (c.visible = false));
    solids.overrideMaterial = this.shadowMat;
    // One light per frame: each map is at most four frames old and always matches its own matrix.
    const slot = (this.shadowTurn = (this.shadowTurn + 1) % this.shadowLights.length), i = this.shadowLights[slot], o = i * 3;
    this.shadow.viewport.set((slot & 1) * half, (slot >> 1) * half, half, half);
    this.shadow.scissor.copy(this.shadow.viewport);
    this.shadow.scissorTest = true;
    r.setRenderTarget(this.shadow);
    r.clear(true, true, false);
    cam.position.set(w.lensPos[o], w.lensPos[o + 1], w.lensPos[o + 2]);
    const steep = Math.abs(w.lensDir[o + 1]) > 0.95;
    cam.up.set(steep ? 1 : 0, steep ? 0 : 1, 0);
    cam.lookAt(w.lensPos[o] + w.lensDir[o], w.lensPos[o + 1] + w.lensDir[o + 1], w.lensPos[o + 2] + w.lensDir[o + 2]);
    cam.fov = (Math.atan(OPTICS.spot.k * mixer.zoom[i]) * 2 * 180) / Math.PI + 3;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    (this.shared.uShadowMatrix.value[slot] as THREE.Matrix4).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    r.render(solids, cam);
    solids.overrideMaterial = null;
    hidden.forEach((c) => (c.visible = true));
  }

  /** A standing mirror: the scene once more, seen from behind the glass. */
  private renderWall(cam: THREE.PerspectiveCamera) {
    const w = this.venue.mirrorWall, mesh = this.world.wall, m = this.mirrorCam, s = this.shared, r = this.renderer;
    if (!w || !mesh || cam.position.z <= w.z) return;
    const look = this._v0.set(0, 0, -1).applyQuaternion(cam.quaternion);
    m.position.set(cam.position.x, cam.position.y, 2 * w.z - cam.position.z);
    m.up.set(0, 1, 0);
    m.lookAt(m.position.x + look.x, m.position.y + look.y, m.position.z - look.z);
    // The outer panels look inwards, so they need a wider picture than the one on screen.
    const f = Math.min(150, cam.fov * 1.3), d = Math.max(0.1, w.z - m.position.z);
    m.projectionMatrix.makePerspective(...frustum(f, cam.aspect, d), d, cam.far);
    m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
    m.updateMatrixWorld();
    (s.uWallMatrix.value as THREE.Matrix4).multiplyMatrices(m.projectionMatrix, m.matrixWorldInverse);
    if (!this.wallView) this.wallView = new THREE.WebGLRenderTarget(4, 4, { ...PACKED, samples: 2 });
    this.wallView.setSize(Math.ceil(this.width * this.detail.mirror * 1.5), Math.ceil(this.height * this.detail.mirror * 1.5));
    s.uWall.value = null; s.uPlain.value = 1; s.uUseDepth.value = 0; s.uClipY.value = -100;
    const smoke = this.particles.puffDraw.mesh, keep = s.uReflection.value;
    s.uReflection.value = this.visuals.target.texture;
    mesh.visible = false; if (this.world.shell) this.world.shell.visible = false; smoke.visible = false;
    r.setRenderTarget(this.wallView);
    r.setClearColor(0x000000, 1);
    r.clear(true, true, false);
    // Alone in the dark, the show behind the glass hangs in thicker air.
    const haze = s.uHaze.value; if (this.mirrorShow === 1) s.uHaze.value = Math.max(0.05, haze * 6);
    this.world.reflectPlayer(cam, true);
    r.render(this.everything, m);
    this.world.reflectPlayer(cam, false);
    s.uHaze.value = haze;
    mesh.visible = true; if (this.world.shell) this.world.shell.visible = true; smoke.visible = this.particles.puffDraw.count > 0;
    s.uReflection.value = keep; s.uPlain.value = 0; s.uWall.value = this.wallView.texture;
  }

  private renderReflection(cam: THREE.PerspectiveCamera) {
    const y = this.venue.mirror.y, m = this.mirrorCam, s = this.shared, r = this.renderer;
    if (cam.position.y <= y + 0.05 || this.venue.dry) return;
    const look = this._v0.set(0, 0, -1).applyQuaternion(cam.quaternion), up = this._v1.set(0, 1, 0).applyQuaternion(cam.quaternion);
    m.position.set(cam.position.x, 2 * y - cam.position.y, cam.position.z);
    m.up.set(up.x, -up.y, up.z);
    m.lookAt(m.position.x + look.x, m.position.y - look.y, m.position.z + look.z);
    m.projectionMatrix.copy(cam.projectionMatrix);
    m.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    m.updateMatrixWorld();
    (s.uReflectMatrix.value as THREE.Matrix4).multiplyMatrices(m.projectionMatrix, m.matrixWorldInverse);
    // Tilt the near plane onto the floor, so geometry below it is clipped by the hardware (Lengyel 2005).
    const n = this.floorNormal.set(0, 1, 0).transformDirection(m.matrixWorldInverse), at = this.floorPoint.set(0, y + 0.02, 0).applyMatrix4(m.matrixWorldInverse), e = m.projectionMatrix.elements, w = -at.dot(n);
    const qx = (Math.sign(n.x) + e[8]) / e[0], qy = (Math.sign(n.y) + e[9]) / e[5], qw = (1 + e[10]) / e[14], k = 2 / (n.x * qx + n.y * qy - n.z + w * qw);
    e[2] = n.x * k; e[6] = n.y * k; e[10] = n.z * k + 1; e[14] = w * k;
    s.uClipY.value = y + 0.02;
    s.uUseDepth.value = 0;
    const keep = s.uReflection.value;
    s.uReflection.value = this.visuals.target.texture; // never sample the target being drawn
    r.setRenderTarget(this.reflection);
    r.setClearColor(0x000000, 1);
    r.clear(true, true, false);
    // The dark walls of a hall never show up in the floor; people and confetti are not worth a second pass in a blurred floor, except in the club.
    const crowd = this.crowd.group.visible;
    this.crowd.group.visible = this.small || !!this.venue.lake;
    if (this.crowd.group.visible) this.crowd.setReflection(true);
    this.particles.paperDraw.mesh.visible = false;
    this.particles.puffDraw.mesh.visible = false;
    const low = this.world.scene?.low ?? [];
    for (const m of low) m.visible = false;
    const shell = this.world.shell, room = !['arena', 'hall'].includes(this.venue.room?.style ?? '');
    if (shell) shell.visible = room;
    this.world.reflectPlayer(cam, true);
    r.render(this.everything, m);
    this.world.reflectPlayer(cam, false);
    if (shell) shell.visible = true;
    for (const m of low) m.visible = true;
    this.crowd.setReflection(false);
    this.crowd.group.visible = crowd;
    this.particles.paperDraw.mesh.visible = this.particles.paperDraw.count > 0;
    this.particles.puffDraw.mesh.visible = this.particles.puffDraw.count > 0;
    s.uReflection.value = keep;
  }
  dispose() { this.renderer.dispose(); }
}

/** Wall/ground bounce colour per venue; Cellar keeps its exact brick tint. */
function bounceTint(v: Venue): RGB {
  if (v.id === 'cellar') return [0.62, 0.4, 0.36];
  if (v.id === 'warehouse') return [0.58, 0.38, 0.32];
  if (v.id === 'dunes') return [0.64, 0.52, 0.44];
  if (v.id === 'cafe') return [0.58, 0.5, 0.38];
  if (v.id === 'well') return [0.48, 0.42, 0.35];
  if (v.id === 'wicker' || v.id === 'paperbark') return [0.54, 0.4, 0.3];
  if (v.id === 'salt') return [0.52, 0.5, 0.54];
  if (v.ground === 'field') return [0.54, 0.56, 0.46];
  return [0.58, 0.6, 0.66];
}

/** Edges of the near plane for a field of view: left, right, top, bottom. */
const frustum = (fov: number, aspect: number, near: number): [number, number, number, number] => { const h = near * Math.tan((fov * Math.PI) / 360); return [-h * aspect, h * aspect, h, -h]; };
const vec4s = (n: number) => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 1, 1));

/** Laser diodes are pure colours: the most saturated tone of the ambience, pushed to full. */
function laserColor(ambience: number): RGB {
  let best: RGB = [0.05, 1, 0.12], score = -1;
  for (const h of AMBIENCES[ambience].colors) {
    const c = hexToLinear(h), max = Math.max(...c), s = (max - Math.min(...c)) / max;
    if (s > score) { score = s; best = [c[0] / max, c[1] / max, c[2] / max]; }
  }
  return score > 0.35 ? best : [0.05, 1, 0.12];
}

function createSky(shared: Uniforms) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 12), new THREE.ShaderMaterial({
    uniforms: shared, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth,
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * viewMatrix * vec4(mat3(modelMatrix) * position + cameraPosition, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec3 vD; uniform vec3 uAmbient; uniform float uTime; uniform highp sampler3D uNoise;
      ${SKY_GLSL}
void main() { gl_FragColor = vec4(skyAt(normalize(vD)), 1.0);
      }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 9;
  return m;
}
