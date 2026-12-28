/** Turns the list of stage items into instanced meshes, and moves the heads every frame. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SKY_GLSL } from './glsl';
import { hash, hexToLinear } from '../core/math';
import type { Mixer } from '../core/mixer';
import { AMBIENCES, paletteColor } from '../core/palettes';
import type { Item, RGB } from '../core/types';
import { VENUES, type Decor, type MovingScene, type Venue } from '../stages';
import { gate } from '../stages/grounds';
import { WIDTH, accessOf, openBarriers, type Access } from '../stages/vip';
import { DOORS } from '../stages/doors';
import { alongTruss, quatOf } from '../stages/kit';
import { FINISH, ModelBuilder } from './builder';
import { createLitMaterial, type Uniforms } from './lit';
import * as M from './models';
import { character } from './character';
import { bend, loadPeople, ready } from './model';
import { loadWardrobe, presets, type Look } from '../core/wardrobe';
import { EYES } from '../explore/walk';
import { createScreenMaterial } from './visuals';

const geo = new Map<string, THREE.BufferGeometry>();
const shape = (key: string, make: () => THREE.BufferGeometry) => { let g = geo.get(key); if (!g) geo.set(key, (g = make())); return g; };

interface Hung { solid: THREE.Group; cast: THREE.Group; by: THREE.Matrix4; turn: THREE.Quaternion; cables: THREE.InstancedMesh; lamps: THREE.Vector3[] }
interface HeadSlot { flies: boolean; /** A reflection, not a lamp: no body. */ bare: boolean; light: number; mount: THREE.Quaternion; inv: THREE.Quaternion; pos: THREE.Vector3; pan: number; yoke: THREE.InstancedMesh; ySlot: number; body: THREE.InstancedMesh; slot: number }

/**
 * Mirror made of flat panels. The picture was drawn from behind the glass; each panel looks its own reflected ray up in it,
 * so a curved wall bends the world the way it should.
 */
function createWallMaterial(shared: Uniforms) {
  return new THREE.ShaderMaterial({
    uniforms: shared,
    vertexShader: 'varying vec3 vW, vN; varying vec2 vUv; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vW = p.xyz; vN = normal; vUv = uv; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN; varying vec2 vUv; uniform sampler2D uWall; uniform mat4 uWallMatrix; uniform vec3 uAmbient; uniform float uTime; uniform highp sampler3D uNoise;
      ${SKY_GLSL}
      void main() {
        vec3 V = normalize(cameraPosition - vW), N = normalize(vN), R = reflect(-V, N);
        // As if everything stood where the people are: each flat panel then shows an undistorted picture.
        float t = clamp((7.0 - vW.z) / max(R.z, 0.05), 1.0, 60.0);
        vec4 q = uWallMatrix * vec4(vW + R * t, 1.0); vec2 st = q.xy / q.w * 0.5 + 0.5, e = smoothstep(vec2(0.0), vec2(0.02), st) * smoothstep(vec2(1.0), vec2(0.98), st);
        vec3 sky = skyAt(normalize(vec3(R.x, abs(R.y) + 0.004, R.z)));
        vec3 c = mix(sky, texture2D(uWall, clamp(st, 0.0, 1.0)).rgb, q.w > 0.0 ? e.x * e.y : 0.0);
        vec2 px = fwidth(vUv); float seam = min(min(smoothstep(0.0, px.x + 0.012, vUv.x), smoothstep(0.0, px.y + 0.012, vUv.y)), 1.0);
        gl_FragColor = vec4(c * vec3(0.66, 0.69, 0.76) * (0.3 + 0.7 * seam) + uAmbient * 0.03, 1.0);
      }`,
  });
}

/** Set by the map's model builder, which needs every piece on its own instead of one merged mesh. */
export const PIECES = { apart: false };
interface Piece { item: Item; f: number; at: THREE.Matrix4; slot?: number }
const piece = (g: THREE.BufferGeometry, m: THREE.Matrix4) => { const c = g.clone(); c.applyMatrix4(m); if (PIECES.apart) c.userData = { g, m: m.clone() }; return c; };

export class World {
  /** Opaque objects; `casters` is the simple subset that throws shadows. */
  readonly solids = new THREE.Scene();
  /** Walls, stands or tree line of the current venue. */
  shell: THREE.Mesh | null = null;
  readonly casters = new THREE.Group();
  readonly screens: { item: Item; mesh: THREE.Mesh; material: THREE.ShaderMaterial }[] = [];
  /** World position and direction of every lens, by light index (xyz each). */
  lensPos = new Float32Array(0);
  lensDir = new Float32Array(0);
  private lit: THREE.ShaderMaterial;
  private matte: THREE.ShaderMaterial;
  private glowing: THREE.ShaderMaterial;
  private emissiveOnly: THREE.ShaderMaterial;
  private stripMat: THREE.ShaderMaterial;
  private mirror: THREE.ShaderMaterial;
  private heads: HeadSlot[] = [];
  private panels: { light: number; mesh: THREE.InstancedMesh; slot: number }[] = [];
  private dynamic: THREE.InstancedMesh[] = [];
  private outfit = loadWardrobe().active;
  private reflection: THREE.Mesh | null = null;
  private onFoot = false;
  private asked = false;
  /** Where the reflected player last stood, and how far along the stride they are. */
  private gait = { x: 0, z: 0, at: 0, phase: 0, amount: 0, still: true };
  set walking(on: boolean) {
    if (this.onFoot === on) return;
    this.onFoot = on;
    this.updateDJ();
  }
  // The resident takes the decks while the player is on the floor.
  private boothLook() {
    return this.onFoot ? presets[this.outfit.top === 'cut' ? 2 : 1] : this.outfit;
  }
  /** The modelled people arrive a moment after the stage. */
  private async dressUp() {
    await loadPeople();
    this.updateDJ();
    this.wear(this.outfit);
  }
  private updateDJ() {
    if (!this.dj) return;
    this.dj.geometry.dispose();
    this.dj.geometry = character(this.boothLook(), 'dj');
  }
  wear(look: Look) {
    this.outfit = look;
    if (!this.onFoot) this.updateDJ();
    if (this.reflection) {
      this.reflection.geometry.dispose();
      this.solids.remove(this.reflection);
      this.reflection = null;
    }
  }
  reflectPlayer(cam: THREE.PerspectiveCamera, visible: boolean) {
    if (!this.onFoot || !visible) {
      if (this.reflection) this.reflection.visible = false;
      return;
    }
    if (!this.reflection) {
      this.reflection = new THREE.Mesh(character(this.outfit, 'idle', !ready()), this.lit);
      this.gait.still = true;
      this.solids.add(this.reflection);
    }
    const m = this.reflection, d = cam.getWorldDirection(this._d);
    m.visible = true;
    m.position.copy(cam.position);
    m.position.y -= EYES;
    m.rotation.y = Math.atan2(d.x, d.z);
    this.stepReflection(m, cam);
    m.updateMatrixWorld(true);
  }
  /** The reflection walks with the player's own steps and settles when they stop. */
  private stepReflection(m: THREE.Mesh, cam: THREE.PerspectiveCamera) {
    const g = this.gait, now = this.shared.uTime.value as number, dt = now - g.at;
    if (dt === 0) return;
    const went = Math.hypot(cam.position.x - g.x, cam.position.z - g.z), known = dt > 0 && dt < 0.25 && went < 1;
    g.x = cam.position.x; g.z = cam.position.z; g.at = now;
    if (!known || !m.geometry.userData.figure) return;
    g.phase += went * 2.1;
    g.amount += (Math.min(1, went / dt / 1.6) - g.amount) * (1 - Math.exp(-dt * 9));
    if (g.amount < 0.01) { if (g.still) return; g.amount = 0; }
    g.still = g.amount === 0;
    bend(m.geometry, 'idle', g);
  }
  private dj: THREE.Mesh | null = null;
  private djBase = new THREE.Vector3();
  root = new THREE.Group();
  private clay: THREE.ShaderMaterial | null = null;
  private water: THREE.ShaderMaterial | null = null;
  private glassy: THREE.ShaderMaterial | null = null;
  /** Landscape of the venue, if it draws its own. */
  scene: MovingScene | null = null;
  /** The body that hangs from motors: what moves with it, how far it is from where it was built, and its cables. */
  hung: Hung | null = null;
  /** Metres from each motor to its hook, in the same order as the venue. */
  cableLengths?: Float64Array;
  private hooks: { on: THREE.Vector3; top: THREE.Vector3 }[] = [];
  /** A standing mirror, if the venue has one. */
  wall: THREE.Mesh | null = null;
  private strips: { avgAt: Float32Array; sumGain: Float32Array } | null = null;
  private stripAmb = -1;
  /** All lines of light that run with the beat, the tubes of a venue last. */
  tape: THREE.InstancedMesh | null = null;
  /** Pieces of a place that can come loose: the solid and its lines of light, each a mesh of its own. */
  readonly parts = new Map<string, { solid: THREE.Mesh | null; lines: THREE.InstancedMesh | null }>();
  /** The surface everything on the stage is made of, for things that arrive later. */
  private paved?: THREE.ShaderMaterial;
  get material() { return this.lit; }
  /** LED lines light their surroundings through a handful of merged sources. */
  readonly stripLamps: { x: number; y: number; z: number; radius: number; r: number; g: number; b: number; n: number }[] = [];
  private media = new Map<string, THREE.Texture>();
  /** Fixed light sources that belong to the place. */
  readonly lamps: { x: number; y: number; z: number; radius: number; r: number; g: number; b: number }[] = [];
  private _d = new THREE.Vector3();
  private _p = new THREE.Vector3();
  private _q = new THREE.Quaternion();
  private _qt = new THREE.Quaternion();
  private _m = new THREE.Matrix4();
  private _one = new THREE.Vector3(1, 1, 1);
  private _none = new THREE.Vector3(0, 0, 0);
  private _X = new THREE.Vector3(1, 0, 0);
  private _Y = new THREE.Vector3(0, 1, 0);
  private _rgb: RGB = [0, 0, 0];

  constructor(private shared: Uniforms) {
    this.lit = createLitMaterial(shared);
    this.matte = createLitMaterial(shared, { matte: true });
    this.glowing = createLitMaterial(shared, { emissive: true });
    this.emissiveOnly = new THREE.ShaderMaterial({
      defines: { EMISSIVE: '' },
      vertexShader: /* glsl */ `
        attribute vec3 aSurface; attribute vec3 iEmit; varying vec3 vEmit;
        void main() {
          vec4 p = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            p = instanceMatrix * p;
          #endif
          vEmit = iEmit * aSurface.z;
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * p;
        }`,
      fragmentShader: 'varying vec3 vEmit; void main() { gl_FragColor = vec4(vEmit, 1.0); }',
    });
    this.stripMat = new THREE.ShaderMaterial({
      uniforms: {
        uStripPal: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) },
        uStripPalCount: { value: 3 },
        uStripAnim: { value: new THREE.Vector4() }, // beat, gate, energy, 0
      },
      vertexShader: /* glsl */ `
        attribute vec2 iStrip; // at, gain
        uniform vec3 uStripPal[6];
        uniform int uStripPalCount;
        uniform vec4 uStripAnim;
        varying vec3 vEmit;
        void main() {
          float t = iStrip.x, x = t * 0.8 - uStripAnim.x * 0.5;
          float w = exp(-(1.0 - fract(x)) * 5.0);
          float l = uStripAnim.y * (0.1 + 0.16 * uStripAnim.z + 1.5 * uStripAnim.z * w) * iStrip.y;
          float f = fract(t * 0.3 + uStripAnim.x * 0.02) * float(uStripPalCount);
          int i0 = int(f) % uStripPalCount;
          vec3 col = mix(uStripPal[i0], uStripPal[(i0 + 1) % uStripPalCount], smoothstep(0.0, 1.0, fract(f)));
          vEmit = col * l;
          vec4 p = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            p = instanceMatrix * p;
          #endif
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * p;
        }`,
      fragmentShader: 'varying vec3 vEmit; void main() { gl_FragColor = vec4(vEmit, 1.0); }',
    });
    this.mirror = createLitMaterial(shared, { mirror: true });
    this.solids.add(this.root, this.casters);
    this.solids.matrixWorldAutoUpdate = true;
  }

  /** Stairs to the stage of this venue, and the parts that go away once you have the pass. */
  access: Access | null = null;
  private closed: THREE.Object3D | null = null;
  private vip = false;
  setVip(on: boolean) { this.vip = on; if (this.closed) this.closed.visible = !on; }
  private stairs(v: Venue, { b, line, sign, lamp }: Decor) {
    this.closed = null;
    const shut = new ModelBuilder(), a = this.access, steel = { c: 0.05, rough: 0.55, metal: 0.5 }, tread = v.sculpture ? { c: [0.3, 0.24, 0.19] as RGB, rough: 0.9, metal: 0 } : v.foot ? { c: [0.17, 0.11, 0.07] as RGB, rough: 0.8, metal: 0 } : { c: 0.035, rough: 0.75, metal: 0 }, red = { c: [0.34, 0.012, 0.016] as RGB, rough: 0.8, metal: 0 };
    for (const f of a?.flights ?? []) {
      const at = (side: number, y: number, out: number): RGB => [f.x + f.dz * side + f.dx * out, y, f.z + f.dx * side + f.dz * out], t = f.run / f.steps, w = WIDTH / 2, turn = f.dx ? Math.PI / 2 : 0;
      for (let i = 0; i < f.steps; i++) {
        const h = f.to - ((f.to - f.from) * i) / f.steps, tall = v.sculpture ? h - f.from : 0.07;
        b.box(WIDTH, tall, t + 0.03, tread, at(0, h - tall / 2, (i + 0.5) * t), [0, turn, 0], 0.008);
        if (!v.rig.looks) line(at(-w + 0.04, h - 0.035, (i + 1) * t + 0.02), at(w - 0.04, h - 0.035, (i + 1) * t + 0.02), 0.014, [0.75, 0.42, 0.16]);
      }
      for (const s of [-1, 1]) {
        if (!v.sculpture) b.tube(at(s * w, f.to - 0.08, 0), at(s * w, f.from + 0.05, f.run), 0.05, steel, 6);
        b.tube(at(s * w, f.to + 0.98, 0), at(s * w, f.from + 1.02, f.run), 0.026, steel, 7);
        const n = Math.max(2, Math.round(f.run / 1.3));
        for (let i = 0; i <= n; i++) { const o = (f.run * i) / n, y = f.to + ((f.from - f.to) * i) / n; b.tube(at(s * w, i === n ? f.from : y - 0.1, o), at(s * w, y + 1, o), 0.022, steel, 6); }
      }
      if (f !== a!.flights[0]) continue;
      // Two brass posts, a rope between them and a sign on a stand.
      const g = f.run + 0.25, brass = { c: [0.5, 0.33, 0.12] as RGB, rough: 0.3, metal: 0.9 }, face = f.dx ? f.dx * 90 : 0;
      for (const s of [-1, 1]) b.tube(at(s * (w + 0.12), 0, g), at(s * (w + 0.12), 1.02, g), 0.03, brass, 10).add(new THREE.CylinderGeometry(0.15, 0.17, 0.035, 18), brass, at(s * (w + 0.12), 0.02, g)).add(new THREE.SphereGeometry(0.052, 12, 8), brass, at(s * (w + 0.12), 1.05, g));
      const rope = (q: number): RGB => at((q * 2 - 1) * (w + 0.1), 0.94 - 0.24 * Math.sin(Math.PI * q), g);
      for (let i = 0; i < 12; i++) shut.tube(rope(i / 12), rope((i + 1) / 12), 0.026, red, 7);
      if (v.rig.looks) continue;
      const side = at(w + 0.62, 0, g);
      b.tube(side, [side[0], 2.4, side[2]], 0.022, steel, 7).add(new THREE.CylinderGeometry(0.17, 0.19, 0.03, 18), steel, [side[0], 0.02, side[2]]).box(0.62, 0.34, 0.05, { c: 0.012, rough: 0.6, metal: 0 }, [side[0], 2.5, side[2]], [0, turn, 0]);
      sign('VIP', [side[0] + f.dx * 0.04, 2.5, side[2] + f.dz * 0.04], face, 0.5, 0.26, '#ffb648', 1.7);
      lamp([side[0] + f.dx * 0.5, 2.3, side[2] + f.dz * 0.5], [1.1, 0.62, 0.22], 0.4);
    }
    if (v.pass) {
      // A card on a lanyard, on the counter.
      const [x, y, z] = v.pass, card = { c: [0.75, 0.42, 0.08] as RGB, rough: 0.35, metal: 0 };
      shut.box(0.15, 0.012, 0.22, card, [x, y, z], [0, 0.5, 0], 0.004).box(0.11, 0.004, 0.05, { c: 0.02, rough: 0.6, metal: 0 }, [x, y + 0.008, z], [0, 0.5, 0], 0);
      for (let i = 0; i < 16; i++) { const p = (q: number): RGB => [x - 0.09 + Math.cos(q) * 0.1, y - 0.002, z - 0.19 + Math.sin(q) * 0.13]; shut.tube(p((i / 16) * 6.28), p(((i + 1) / 16) * 6.28), 0.006, red, 5); }
      lamp([x + 0.3, y + 0.5, z], [1.3, 0.75, 0.25], 0.15);
    }
    if (!a && !v.pass) return;
    const m = new THREE.Mesh(shut.build(), this.lit);
    m.frustumCulled = false; m.renderOrder = 5; m.visible = !this.vip;
    m.userData.owned = true;
    this.closed = m;
    this.place.add(m);
  }

  private instanced(g: THREE.BufferGeometry, n: number, mat: THREE.Material, parent: THREE.Object3D = this.root) {
    if ((mat as THREE.ShaderMaterial).defines?.EMISSIVE !== undefined) {
      // Each instanced mesh needs its own emission colours, so it gets a light copy of the geometry.
      const c = new THREE.BufferGeometry();
      for (const k of Object.keys(g.attributes)) c.setAttribute(k, g.getAttribute(k));
      c.setIndex(g.index);
      c.setAttribute('iEmit', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
      c.userData.copy = true;
      g = c;
    }
    const m = new THREE.InstancedMesh(g, mat, n);
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    parent.add(m);
    return m;
  }

  /** One material of every kind stays when its owner goes: three.js throws a shader away with its last user, and the next visit would wait for it again. */
  private spare = new Map<string, THREE.ShaderMaterial>();
  private retire(m: THREE.ShaderMaterial, instanced: boolean) {
    const key = [instanced, m.side, m.transparent, m.blending, JSON.stringify(m.defines), m.vertexShader, m.fragmentShader].join('|'), kept = this.spare.get(key);
    if (!kept) this.spare.set(key, m); else if (kept !== m) m.dispose();
  }
  /** Empties a group and gives back the graphics memory of what was in it. Shared shapes and the materials of this class stay. */
  private strike(g: THREE.Group) {
    g.traverse((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Line)) return;
      const e = o.geometry as THREE.BufferGeometry, instanced = o instanceof THREE.InstancedMesh;
      if (o instanceof THREE.InstancedMesh) o.dispose();
      if (e.userData.copy) {
        // Only the numbers of each instance are its own; the shape under them is still in use elsewhere.
        for (const k of Object.keys(e.attributes)) if (!(e.getAttribute(k) instanceof THREE.InstancedBufferAttribute)) e.deleteAttribute(k);
        e.setIndex(null); e.dispose();
      } else if (o.userData.owned) e.dispose();
      if (o.userData.skin) this.retire(o.material as THREE.ShaderMaterial, instanced);
    });
    g.clear();
  }
  /** Everything that belongs to the place and not to the show. It stays up while only the rig changes. */
  private place = new THREE.Group();
  private placed: { venue: Venue; stairs: string } | null = null;
  /** The next build puts the place up again, even if it is the same one. */
  leave() { this.placed = null; }
  private clearVenue() {
    const sc = this.scene;
    sc?.dispose?.();
    if (sc?.kept) this.place.remove(sc.root);
    else sc?.root.traverse((o) => { o.userData.owned = o.userData.skin = true; });
    // Pictures made for this place. The ones in the common uniforms belong to everybody.
    const common = new Set(Object.values(this.shared)), seen = new Set<THREE.Material>();
    this.place.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined;
      if (!m || !o.userData.skin || seen.has(m)) return;
      seen.add(m);
      for (const u of Object.values(m.uniforms)) if (!common.has(u) && u.value instanceof THREE.Texture) { u.value.dispose(); u.value = null; }
    });
    this.strike(this.place);
  }

  build(items: readonly Item[], venue: Venue, mixer: Mixer) {
    this.root.remove(this.place);
    this.strike(this.root); this.strike(this.casters);
    this.screens.length = 0;
    this.heads = [];
    this.panels = [];
    this.dynamic = [];
    this.dj = null;
    const mat = new THREE.Matrix4(), pos = new THREE.Vector3(), quat = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    this.access = accessOf(venue, items);
    items = openBarriers(items, this.access);
    const rootLit: THREE.BufferGeometry[] = [], casterLit: THREE.BufferGeometry[] = [], hungLit: THREE.BufferGeometry[] = [], hungCast: THREE.BufferGeometry[] = [], flies = (i: Item) => !!venue.hung?.groups.includes(i.group);
    this.cableLengths = venue.hung ? new Float64Array(venue.hung.hooks.length) : undefined;
    const hung = (this.hung = venue.hung ? this.hang(venue.hung, rootLit, hungLit) : null);
    const by = (k: Item['kind'], content?: string) => items.filter((i) => i.kind === k && (content === undefined || i.content === content));
    const bake = (list: Item[], g: THREE.BufferGeometry, into: THREE.BufferGeometry[], scale?: (i: Item) => [number, number, number]) => {
      for (const i of list) {
        mat.compose(pos.set(...i.p), quatOf(i.r, quat), scale ? new THREE.Vector3(...scale(i)) : one);
        into.push(piece(g, mat));
      }
    };

    // Truss: one instance per metre, following the curve.
    const metres: THREE.Matrix4[] = [], L = (this.loose = venue.loose ? { set: new Set(venue.loose), parts: [], heads: [] } : null), long: Piece[] = [];
    for (const t of by('truss')) {
      if (t.content === 'ribbon') continue;
      const n = Math.max(1, Math.round(t.s[0] / (t.s[2] * 1.7))), w = t.s[2] / 0.5;
      for (let i = 0; i < n; i++) { alongTruss(t, (i + 0.5) / n, pos, quat); const x = new THREE.Matrix4().compose(pos, quat, new THREE.Vector3((t.s[0] / n) * 1.02, w, w)); if (L?.set.has(t.group)) long.push({ item: t, f: (i + 0.5) / n, at: x }); else metres.push(x); }
    }
    if (metres.length) { const m = this.instanced(shape('truss', () => M.trussSegment(0.5, FINISH.darkAlu)), metres.length, this.matte); metres.forEach((x, i) => m.setMatrixAt(i, x)); }
    if (long.length) this.apart(shape('truss', () => M.trussSegment(0.5, FINISH.darkAlu)), long, this.matte);

    // LED tape along the inside of the main trusses: it draws the silhouette of the stage at night.
    const tape: THREE.Matrix4[] = [], at: number[] = [], gain: number[] = [];
    for (const t of by('truss', 'led')) {
      const n = Math.max(1, Math.round(t.s[0] / 0.5)), h = t.s[2] / 2 + 0.02;
      for (let i = 0; i < n; i++) for (const z of [-h, h]) { alongTruss(t, (i + 0.5) / n, pos, quat); pos.add(new THREE.Vector3(0, -h, z).applyQuaternion(quat)); tape.push(new THREE.Matrix4().compose(pos, quat, new THREE.Vector3((t.s[0] / n) * 0.92, 0.035, 0.035))); at.push((i + 0.5) / n + Math.abs(t.p[0]) * 0.05); }
    }
    if (L) { let k = 0; const own: Piece[] = []; for (const t of by('truss', 'led')) { const n = Math.max(1, Math.round(t.s[0] / 0.5)); for (let i = 0; i < n; i++) for (let z = 0; z < 2; z++) own.push({ item: t, f: (i + 0.5) / n, at: tape[k], slot: k++ }); } this.taped = own.filter((p) => L.set.has(p.item.group)); }
    while (gain.length < tape.length) gain.push(1);
    this.ribbons(by('truss', 'ribbon'), tape, at, gain, venue.hung ? hungLit : rootLit);
    for (const w of by('wall', 'grid')) latticeLines(w, tape, at, gain);
    for (const u of venue.tubes ?? []) { const A = new THREE.Vector3(...u.a), D = new THREE.Vector3(...u.b).sub(A), len = D.length(); tape.push(new THREE.Matrix4().compose(A.addScaledVector(D, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), D.divideScalar(len)), new THREE.Vector3(len, 0.075, 0.075))); at.push(u.t); gain.push(u.gain); }
    this.strips = null; this.tape = null;
    this.stripLamps.length = 0;
    if (tape.length) {
      const baseG = shape('tape', () => M.panel({ c: 0.02, rough: 0.5, metal: 0, emit: 1 }));
      const g = new THREE.BufferGeometry();
      for (const k of Object.keys(baseG.attributes)) g.setAttribute(k, baseG.getAttribute(k));
      g.setIndex(baseG.index);
      const sd = new Float32Array(tape.length * 2);
      for (let i = 0; i < tape.length; i++) { sd[i * 2] = at[i]; sd[i * 2 + 1] = gain[i]; }
      g.setAttribute('iStrip', new THREE.InstancedBufferAttribute(sd, 2));
      g.userData.copy = true;
      const m = new THREE.InstancedMesh(g, this.stripMat, tape.length);
      m.frustumCulled = false; m.matrixAutoUpdate = false;
      for (let i = 0; i < tape.length; i++) m.setMatrixAt(i, tape[i]);
      (hung?.solid ?? this.root).add(m); this.tape = m; if (this.taped.length) this.loose!.parts.push({ mesh: m, list: this.taped }); this.taped = [];
      this.strips = this.groupStrips(tape, at, gain);
      if (hung) hung.lamps = this.stripLamps.map((l) => new THREE.Vector3(l.x, l.y, l.z));
    }

    const cube = shape('cube', () => M.panel({ c: 0.024, rough: 0.6, metal: 0 }));
    const deck = shape('deck', () => M.panel({ c: 0.046, rough: 5.46, metal: 0.14 }));
    bake(by('deck').filter((i) => !flies(i)), deck, casterLit, (i) => i.s);
    bake(by('deck').filter(flies), deck, hungCast, (i) => i.s);
    bake(by('wall', 'grid'), cube, casterLit, (i) => i.s);
    bake(by('wall').filter((i) => i.content !== 'grid'), shape('concrete', () => M.panel({ c: 0.16, rough: 6.85, metal: 0 })), casterLit, (i) => i.s);
    bake(by('booth'), shape('booth', M.booth), casterLit, (i) => [i.s[0], 1, 1]);
    for (const on of [false, true]) bake(by('screen').filter((i) => flies(i) === on), shape('housing', () => M.panel({ c: 0.02, rough: 0.6, metal: 0.3 })), on ? hungCast : casterLit, (i) => [i.s[0] + 0.05, i.s[1] + 0.05, i.s[2]]);
    for (const i of by('screen')) {
      const material = createScreenMaterial(this.shared), mesh = new THREE.Mesh(shape('plane', () => new THREE.PlaneGeometry(1, 1)), material);
      quatOf(i.r, mesh.quaternion);
      mesh.position.set(...i.p).add(new THREE.Vector3(0, 0, i.s[2] / 2 + 0.03).applyQuaternion(mesh.quaternion));
      mesh.scale.set(i.s[0], i.s[1], 1);
      mesh.updateMatrix(); mesh.matrixAutoUpdate = false;
      material.uniforms.uMeters.value.set(i.s[0], i.s[1]); material.uniforms.uBulbs.value = i.content === 'lamps' ? 1 : 0;
      const tex = i.content?.startsWith('media:') ? this.media.get(i.content) : undefined;
      if (tex) {
        // Fill the panel without stretching the picture.
        const src = tex.image as { videoWidth?: number; videoHeight?: number; width: number; height: number }, a = (src.videoWidth || src.width) / (src.videoHeight || src.height) / (i.s[0] / i.s[1]);
        material.uniforms.uMediaFit.value.set(Math.min(1, 1 / a), Math.min(1, a));
        material.uniforms.uMedia.value = tex; material.uniforms.uUseMedia.value = 1; }
      mesh.userData.skin = true;
      (hung && flies(i) ? hung.solid : this.root).add(mesh);
      this.screens.push({ item: i, mesh, material });
    }
    this.mapScreens();

    // Line arrays curve like a banana: every cabinet leans a little more than the one above.
    const cabGeo = shape('cab', M.lineArrayCabinet);
    for (const s of by('speaker', 'array')) {
      const p = new THREE.Vector3(...s.p), q = quatOf(s.r).clone();
      for (let n = 0; n < s.s[0]; n++) {
        rootLit.push(piece(cabGeo, mat.compose(p, q, one)));
        p.add(new THREE.Vector3(0, -0.36, 0).applyQuaternion(q));
        q.multiply(quat.setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.006 + n * 0.0035));
      }
    }
    const subs: Item[] = [];
    for (const s of by('speaker', 'sub')) for (let n = 0; n < s.s[1]; n++) subs.push({ ...s, p: [s.p[0], s.p[1] + n * 0.63, s.p[2]] });
    bake(subs, shape('sub', M.subCabinet), casterLit);
    const fence: Item[] = [];
    for (const b of by('barrier')) {
      const n = Math.max(1, Math.round(b.s[0])), q = quatOf(b.r).clone();
      for (let i = 0; i < n; i++) { pos.set(i - (n - 1) / 2, 0, 0).applyQuaternion(q); fence.push({ ...b, p: [b.p[0] + pos.x, b.p[1] + pos.y, b.p[2] + pos.z] }); }
    }
    bake(fence, shape('barrier', M.barrier), rootLit);
    for (const k of ['flame', 'co2', 'spark', 'confetti', 'firework'] as const) bake(by(k), shape(k, () => M.sfxMachine(k)), rootLit);

    this.buildLights(mixer, rootLit, hungLit, flies);
    const mergeInto = (parts: THREE.BufferGeometry[], parent: THREE.Object3D) => {
      if (!parts.length) return;
      if (PIECES.apart) { for (const p of parts) { const m = new THREE.InstancedMesh(p.userData.g, this.lit, 1); m.setMatrixAt(0, p.userData.m); parent.add(m); } return; }
      const g = mergeGeometries(parts, false);
      for (const p of parts) p.dispose();
      const m = new THREE.Mesh(g, this.lit);
      m.frustumCulled = false; m.matrixAutoUpdate = false; m.userData.owned = true;
      parent.add(m);
    };
    mergeInto(rootLit, this.root);
    mergeInto(casterLit, this.casters);
    if (hung) { mergeInto(hungLit, hung.solid); mergeInto(hungCast, hung.cast); this.fly(hung.by, hung.turn); }
    const b = by('booth')[0];
    if (b) {
      this.dj = new THREE.Mesh(character(this.boothLook(), 'dj'), this.lit);
      this.dj.userData.owned=true;
      this.djBase.set(0, -0.02, -0.72).applyQuaternion(quatOf(b.r, quat)).add(pos.set(...b.p));
      this.dj.quaternion.copy(quat);
      this.casters.add(this.dj);
    }
    const stairs = JSON.stringify(this.access?.flights);
    if (this.placed?.venue !== venue || this.placed.stairs !== stairs) { this.placed = null; this.clearVenue(); this.buildVenue(venue); this.placed = { venue, stairs }; }
    this.root.add(this.place);
    if (!this.asked) { this.asked = true; void this.dressUp(); }
  }

  private hang(h: NonNullable<Venue['hung']>, rootLit: THREE.BufferGeometry[], hungLit: THREE.BufferGeometry[]): Hung {
    const solid = new THREE.Group(), cast = new THREE.Group(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    solid.matrixAutoUpdate = cast.matrixAutoUpdate = false;
    this.root.add(solid); this.casters.add(cast);
    const rope = shape('rope', () => new ModelBuilder().tube([0, 0, 0], [0, 1, 0], 0.055, { c: 0.42, rough: 0.42, metal: 0.7, emit: 1 }, 7).build()), drum = shape('drum', () => new ModelBuilder().box(1.1, 0.6, 0.8, { c: 0.05, rough: 0.5, metal: 0.4 }, [0, 0.3, 0]).build()), clamp = shape('clamp', () => new ModelBuilder().box(0.5, 0.36, 0.5, { c: 0.2, rough: 0.4, metal: 0.7 }, [0, 0.16, 0]).build());
    this.hooks = h.hooks.map((k) => ({ on: new THREE.Vector3(...k.on), top: new THREE.Vector3(...k.top) }));
    for (const k of this.hooks) { rootLit.push(piece(drum, m.makeTranslation(k.top))); hungLit.push(piece(clamp, m.makeTranslation(k.on))); }
    const thin = shape('groove', () => new ModelBuilder().tube([0, 0, 0], [0, 1, 0], 0.02, { c: 0.16, rough: 0.5, metal: 0.3 }, 4).build());
    for (const [a, b, r = 0.02] of h.lines?.() ?? []) { const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), len = D.length(); hungLit.push(piece(thin, m.compose(A, q.setFromUnitVectors(up, D.divideScalar(len)), new THREE.Vector3(r / 0.02, len, r / 0.02)))); }
    const cables = this.instanced(rope, this.hooks.length, this.glowing);
    (cables.geometry.getAttribute('iEmit') as THREE.InstancedBufferAttribute).array.set(this.hooks.flatMap(() => [0.16, 0.2, 0.26]));
    return { solid, cast, by: new THREE.Matrix4(), turn: new THREE.Quaternion(), cables, lamps: [] };
  }
  /** Moves the hanging body: `by` takes it from where it was built to where it is now. */
  fly(by: THREE.Matrix4, turn: THREE.Quaternion) {
    const h = this.hung; if (!h) return;
    h.by.copy(by); h.turn.copy(turn);
    for (const g of [h.solid, h.cast]) { g.matrix.copy(by); g.updateMatrixWorld(true); }
    const p = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
    this.hooks.forEach((k, i) => {
      p.copy(k.on).applyMatrix4(by);
      d.copy(k.top).sub(p);
      const len = d.length();
      this.cableLengths![i] = len;
      h.cables.setMatrixAt(i, m.compose(p, q.setFromUnitVectors(up, d.divideScalar(len)), new THREE.Vector3(1, len, 1)));
    });
    h.cables.instanceMatrix.needsUpdate = true;
    h.lamps.forEach((l, i) => { p.copy(l).applyMatrix4(by); const s = this.stripLamps[i]; s.x = p.x; s.y = p.y; s.z = p.z; });
  }

  /** Basket lanterns of the place. */
  baskets: THREE.InstancedMesh | null = null;
  /** Pieces that may move one day: one instance each instead of one merged mesh. */
  loose: { set: Set<string>; parts: { mesh: THREE.InstancedMesh; list: Piece[] }[]; heads: { item: Item; head: HeadSlot; pos: THREE.Vector3; mount: THREE.Quaternion }[] } | null = null;
  private taped: Piece[] = [];
  private apart(g: THREE.BufferGeometry, list: Piece[], mat: THREE.Material) {
    const m = new THREE.InstancedMesh(g, mat, list.length); m.frustumCulled = false; m.matrixAutoUpdate = false; list.forEach((p, i) => m.setMatrixAt(i, p.at)); this.root.add(m); this.loose!.parts.push({ mesh: m, list });
  }
  /** Moves every loose piece: `by` writes the matrix that takes it from where it was built to where it is now. */
  shift(by: (item: Item, f: number, out: THREE.Matrix4, lamp: boolean) => void) {
    const L = this.loose; if (!L) return; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    for (const { mesh, list } of L.parts) { list.forEach((x, i) => { by(x.item, x.f, m, x.item.kind !== 'truss'); mesh.setMatrixAt(x.slot ?? i, m.multiply(x.at)); }); mesh.instanceMatrix.needsUpdate = true; }
    for (const h of L.heads) { by(h.item, 0, m, true); m.decompose(p, q, s); h.head.pos.copy(h.pos).applyMatrix4(m); h.head.mount.copy(q).multiply(h.mount); h.head.inv.copy(h.head.mount).invert(); }
  }

  private groupStrips(tape: THREE.Matrix4[], at: number[], gain: number[]) {
    const p = new THREE.Vector3(), box = new THREE.Box3();
    tape.forEach((m, i) => { if (gain[i] > 1) box.expandByPoint(p.setFromMatrixPosition(m)); });
    if (box.isEmpty()) return { avgAt: new Float32Array(0), sumGain: new Float32Array(0) };
    const size = box.getSize(new THREE.Vector3()), step = Math.max(3.6, Math.sqrt((Math.max(size.x, 1) * Math.max(size.z, 1)) / 7)), keys = new Map<string, number>();
    const sumAt: number[] = [], sumGain: number[] = [];
    tape.forEach((m, i) => {
      if (gain[i] <= 1) return;
      p.setFromMatrixPosition(m);
      const key = `${Math.floor((p.x - box.min.x) / step)}:${Math.floor((p.z - box.min.z) / step)}`;
      let k = keys.get(key);
      if (k === undefined) { k = keys.size; keys.set(key, k); this.stripLamps.push({ x: 0, y: 0, z: 0, radius: 1.3, r: 0, g: 0, b: 0, n: 0 }); sumAt.push(0); sumGain.push(0); }
      const l = this.stripLamps[k], w = 1 / ++l.n;
      l.x += (p.x - l.x) * w; l.y += (p.y - l.y) * w; l.z += (p.z - l.z) * w;
      sumAt[k] += at[i] * gain[i];
      sumGain[k] += gain[i];
    });
    const avgAt = new Float32Array(sumAt.length), totalGain = new Float32Array(sumGain.length);
    for (let k = 0; k < sumAt.length; k++) { avgAt[k] = sumAt[k] / Math.max(1e-6, sumGain[k]); totalGain[k] = sumGain[k]; }
    return { avgAt, sumGain: totalGain };
  }

  /** Black band with a line of light along both edges. */
  private ribbons(list: Item[], tape: THREE.Matrix4[], at: number[], gain: number[], rootLit: THREE.BufferGeometry[]) {
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), mat = new THREE.Matrix4(), sc = new THREE.Vector3();
    const cube = shape('cube', () => M.panel({ c: 0.024, rough: 0.6, metal: 0 })), band: Piece[] = [];
    list.forEach((t, k) => {
      const free = this.loose?.set.has(t.group);
      const turn = (t.s[1] * Math.PI) / 180, step = turn ? Math.min(0.35, (t.s[0] / turn) * 0.05) : 0.35, n = Math.max(2, Math.round(t.s[0] / step)), len = (t.s[0] / n) * 1.06, h = t.s[2] / 2;
      for (let i = 0; i < n; i++) {
        alongTruss(t, (i + 0.5) / n, pos, quat);
        mat.compose(pos, quat, sc.set(len, 0.12, t.s[2])); if (free) band.push({ item: t, f: (i + 0.5) / n, at: mat.clone() }); else rootLit.push(piece(cube, mat));
        for (const z of [-h, h]) for (const y of [-0.075, 0.075]) {
          const p = new THREE.Vector3(0, y, z * 0.86).applyQuaternion(quat).add(pos);
          tape.push(new THREE.Matrix4().compose(p, quat, new THREE.Vector3(len, 0.03, 0.055))); at.push(t.group === 'arches' || t.group === 'rings' ? t.p[1] * 0.045 + t.p[2] * (t.group === 'arches' ? 0.13 : 0) : (k + i / n) * 0.09); gain.push(4);
          if (free) this.taped.push({ item: t, f: (i + 0.5) / n, at: tape.at(-1)!, slot: tape.length - 1 });
        }
      }
    });
    if (band.length) this.apart(cube, band, this.lit);
  }

  private buildLights(mixer: Mixer, rootLit: THREE.BufferGeometry[], hungLit: THREE.BufferGeometry[], flies: (i: Item) => boolean) {
    const n = mixer.items.length, m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    this.lensPos = new Float32Array(n * 3);
    this.lensDir = new Float32Array(n * 3);
    const movers = mixer.items.map((it, light) => ({ it, light })).filter(({ it }) => it.kind === 'beam' || it.kind === 'spot' || it.kind === 'wash');
    const baseGeo = shape('base', M.headBase);
    const yoke = movers.length ? this.instanced(shape('yoke', M.headYoke), movers.length, this.lit) : null;
    if (yoke) this.dynamic.push(yoke);
    let ySlot = 0; const feet: Piece[] = [];
    for (const wash of [false, true]) {
      const list = movers.filter(({ it }) => (wash ? it.kind === 'wash' : it.kind !== 'wash'));
      if (!list.length) continue;
      const body = this.instanced(shape(wash ? 'wash' : 'head', () => M.headBody(wash)), list.length, this.glowing);
      this.dynamic.push(body);
      list.forEach(({ it, light }, slot) => {
        const mount = quatOf(it.r).clone(), pos = new THREE.Vector3(...it.p);
        if (this.loose?.set.has(it.group)) feet.push({ item: it, f: 0, at: new THREE.Matrix4().compose(pos, mount, one) }); else if (it.content !== 'mirror') { (flies(it) ? hungLit : rootLit).push(piece(baseGeo, m.compose(pos, mount, one))); }
        this.heads.push({ flies: flies(it), bare: it.content === 'mirror', light, mount, inv: mount.clone().invert(), pos, pan: 0, yoke: yoke!, ySlot: ySlot++, body, slot });
        if (this.loose?.set.has(it.group)) this.loose.heads.push({ item: it, head: this.heads.at(-1)!, pos: pos.clone(), mount: mount.clone() });
      });
    }
    if (feet.length) this.apart(baseGeo, feet, this.lit);
    for (const [kind, make] of [['strobe', M.strobe], ['blinder', M.blinder], ['laser', M.laserBox]] as const) {
      const list = mixer.items.map((it, light) => ({ it, light })).filter(({ it }) => it.kind === kind && !(kind === 'laser' && it.content === 'mirror'));
      if (!list.length) continue;
      const mesh = this.instanced(shape(kind, make), list.length, this.glowing);
      this.dynamic.push(mesh);
      list.forEach(({ it, light }, slot) => {
        const aim = it.aim ?? [0, 0];
        q.setFromEuler(new THREE.Euler((-aim[1] * Math.PI) / 180, (aim[0] * Math.PI) / 180, 0, 'YXZ'));
        q.premultiply(quatOf(it.r));
        mesh.setMatrixAt(slot, m.compose(p.set(...it.p), q, one));
        const d = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
        this.lensPos.set([it.p[0] + d.x * 0.1, it.p[1] + d.y * 0.1, it.p[2] + d.z * 0.1], light * 3);
        this.lensDir.set([d.x, d.y, d.z], light * 3);
        this.panels.push({ light, mesh, slot });
      });
    }
  }

  /** Ground, sky line and rooms: everything that belongs to the place, not to the show. */
  private buildVenue(v: Venue) {
    const flat = (x0: number, z0: number, x1: number, z1: number, y: number, c: number | [number, number, number], rough: number, mat: THREE.Material) => {
      const g = new ModelBuilder().add(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2), { c, rough, metal: 0 }).build();
      const m = new THREE.Mesh(g, mat);
      m.matrixAutoUpdate = false;
      m.userData.owned = true;
      m.renderOrder = 5; // big surfaces last: most of them is hidden behind people
      this.place.add(m);
    };
    const [x0, z0, x1, z1] = v.mirror.rect;
    this.scene = v.scene?.(this.shared) ?? null;
    if (this.scene) this.place.add(this.scene.root);
    else if (v.lake) flat(x0, z0, x1, z1, v.mirror.y + 0.004, [0.5, 0.45, 0.47], 0.3, (this.water ??= createLitMaterial(this.shared, { mirror: true, lake: true })));
    else flat(x0, z0, x1, z1, v.mirror.y + 0.004, !v.aged && v.floorRough && v.floorRough > 5 ? 0.038 : 0.018, v.aged ? 2.62 : v.floorRough ?? 0.42, this.mirror);
    this.wall = null;
    if (v.mirrorWall) { this.wall = new THREE.Mesh(v.mirrorWall.build(), (this.glassy ??= createWallMaterial(this.shared))); this.wall.frustumCulled = false; this.wall.renderOrder = 7; this.wall.userData.owned = true; this.place.add(this.wall); }
    if (v.ground === 'field') flat(-420, -420, 420, 300, 0, v.soil ?? [0.028, 0.032, 0.017], 7.92, this.matte);
    else if (v.ground === 'street') flat(-60, -90, 60, 60, -0.02, 0.05, 8.78, this.matte);
    else if (v.mirror.y > 0 && !v.scene) flat(-60, -40, 60, 90, 0, 0.05, 0.55, this.lit);
    const b = new ModelBuilder();
    const r = v.room;
    if (v.ground === 'street' || v.ground === 'void') { /* The street draws its own surroundings. */ }
    else if (!r && !v.fabric) {
      // Distant tree line and two delay towers in the field.
      for (let i = 0; i < 90; i++) {
        const a = -0.35 + (i / 89) * (Math.PI + 0.7), R = 120 + hash(i, 1) * 18, h = 3.5 + hash(i, 2) * 4;
        b.add(new THREE.IcosahedronGeometry(1, 2), { c: [0.014, 0.02, 0.011], rough: 1, metal: 0 }, [Math.cos(a) * R, h * 0.4, 14 - Math.sin(a) * R], [0, hash(i, 3) * 6, 0], [6 + hash(i, 4) * 6, h, 6]);
      }
      for (const s of [-1, 1]) {
        for (const dx of [-1, 1]) for (const dz of [-1, 1]) b.tube([s * 23 + dx, 0, 33 + dz], [s * 23 + dx, 10, 33 + dz], 0.05, FINISH.alu);
        for (let y = 1; y < 10; y += 2) for (const d of [-1, 1]) b.tube([s * 23 - 1, y, 33 + d], [s * 23 + 1, y + 2, 33 + d], 0.03, FINISH.alu).tube([s * 23 + d, y, 32], [s * 23 + d, y + 2, 34], 0.03, FINISH.alu);
        for (let n = 0; n < 8; n++) b.box(1.3, 0.34, 0.55, FINISH.black, [s * 23, 9.6 - n * 0.36, 34.4], [0.02 * n, 0, 0]);
      }
    } else if (!r || r.style === 'vault') { /* Brick by brick, in the venue's own file. */
    } else if (r.style === 'plain') {
      const wall = r.brick ? { c: r.wall ?? 0.03, rough: 2.84, metal: 0, course: (_: number, y: number) => y } : { c: r.wall ?? 0.03, rough: r.wallRough ?? 0.85, metal: 0 };
      const ceil = r.brick ? { c: r.wall ?? 0.03, rough: 6.85, metal: 0 } : wall;
      const L = r.front - r.back, mid = (r.front + r.back) / 2;
      if (!r.open) b.add(new THREE.BoxGeometry(2 * r.half, 0.2, L), ceil, [0, r.height + 0.1, mid]);
      for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.2, r.height, L), wall, [s * (r.half + 0.1), r.height / 2, mid]);
      for (const [z, s] of [[r.back, -1], [r.front, 1]]) b.add(new THREE.BoxGeometry(2 * r.half + 0.4, r.height, 0.2), wall, [0, r.height / 2, z + s * 0.1]);
    } else if (r.style === 'hall') {
      const wall = { c: 0.056, rough: 6.72, metal: 0 } as const, L = r.front - r.back, mid = (r.front + r.back) / 2, big = r.height > 14, gap = big ? 6 : 4.8;
      b.add(new THREE.BoxGeometry(2 * r.half, 0.4, L), wall, [0, r.height + 0.2, mid]);
      for (const s of [-1, 1]) {
        b.add(new THREE.BoxGeometry(0.4, r.height, L), wall, [s * r.half, r.height / 2, mid]);
        for (let z = r.back + gap / 2; z < r.front; z += gap) b.box(0.3, r.height, 0.36, FINISH.darkAlu, [s * (r.half - 0.36), r.height / 2, z]);
      }
      for (const z of [r.back, r.front]) b.add(new THREE.BoxGeometry(2 * r.half, r.height, 0.4), wall, [0, r.height / 2, z]);
      const deep = big ? 1.7 : 0.5;
      for (let z = r.back + gap / 2; z < r.front; z += gap) {
        b.box(2 * r.half, 0.24, 0.26, FINISH.darkAlu, [0, r.height - 0.14, z]).box(2 * r.half, 0.2, 0.26, FINISH.darkAlu, [0, r.height - deep, z]);
        if (big) for (let x = -r.half + 1; x < r.half - 2; x += 3.4) b.tube([x, r.height - deep, z], [x + 1.7, r.height - 0.2, z], 0.06, FINISH.darkAlu).tube([x + 1.7, r.height - 0.2, z], [x + 3.4, r.height - deep, z], 0.06, FINISH.darkAlu);
      }
    } else if (r.style === 'arena') {
      const seat = { c: 0.042, rough: 6.75, metal: 0 } as const, wall = { c: 0.048, rough: 6.72, metal: 0 } as const;
      b.add(new THREE.BoxGeometry(2 * r.half, 0.4, r.front - r.back), wall, [0, r.height + 0.2, (r.front + r.back) / 2]);
      for (const s of [-1, 1]) {
        b.add(new THREE.BoxGeometry(0.4, r.height, r.front - r.back), wall, [s * r.half, r.height / 2, (r.front + r.back) / 2]);
        for (let i = 0; i < 20; i++) b.add(new THREE.BoxGeometry(0.82, 2.1 + i * 0.5, 52), seat, [s * (19.9 + i * 0.82), (2.1 + i * 0.5) / 2, 20.5]);
        b.add(new THREE.BoxGeometry(0.25, 1.05, 52), wall, [s * 19.35, 2.6, 20.5]);
      }
      for (let i = 0; i < 18; i++) b.add(new THREE.BoxGeometry(68, 2.1 + i * 0.5, 0.95), seat, [0, (2.1 + i * 0.5) / 2, 48.8 + i * 0.95]);
      b.add(new THREE.BoxGeometry(2 * r.half, r.height, 0.4), wall, [0, r.height / 2, r.back]).add(new THREE.BoxGeometry(2 * r.half, r.height, 0.4), wall, [0, r.height / 2, r.front]);
      for (let z = r.back + 4; z < r.front; z += 7) {
        b.box(2 * r.half, 0.35, 0.3, FINISH.darkAlu, [0, r.height - 0.4, z]).box(2 * r.half, 0.3, 0.3, FINISH.darkAlu, [0, r.height - 2.2, z]);
        for (let x = -r.half + 2; x < r.half; x += 4) b.tube([x, r.height - 2.2, z], [x + 2, r.height - 0.4, z], 0.07, FINISH.darkAlu).tube([x + 2, r.height - 0.4, z], [x + 4, r.height - 2.2, z], 0.07, FINISH.darkAlu);
      }
    } else {
      const con = { c: 0.125, rough: 6.72, metal: 0 } as const, L = r.front - r.back, mid = (r.front + r.back) / 2;
      b.add(new THREE.BoxGeometry(2 * r.half, 0.3, L), con, [0, r.height + 0.15, mid]);
      for (const s of [-1, 1]) {
        b.add(new THREE.BoxGeometry(0.3, r.height, L), con, [s * r.half, r.height / 2, mid]);
        for (let z = r.back + 4; z < r.front; z += 6) b.box(0.55, r.height, 0.55, con, [s * (r.half - 1.4), r.height / 2, z], undefined, 0.03);
        b.tube([s * (r.half - 0.7), r.height - 0.6, r.back], [s * (r.half - 0.7), r.height - 0.6, r.front], 0.3, FINISH.alu, 18);
        for (let z = r.back + 1; z < r.front; z += 1.5) b.add(new THREE.TorusGeometry(0.31, 0.02, 5, 18), FINISH.alu, [s * (r.half - 0.7), r.height - 0.6, z]);
        b.tube([s * 2.3, r.height - 0.12, r.back], [s * 2.3, r.height - 0.12, r.front], 0.04, FINISH.darkAlu, 8);
      }
      for (let z = r.back + 4; z < r.front; z += 6) b.box(2 * r.half, 0.42, 0.45, con, [0, r.height - 0.21, z], undefined, 0.03);
      b.add(new THREE.BoxGeometry(2 * r.half, r.height, 0.3), con, [0, r.height / 2, r.back]).add(new THREE.BoxGeometry(2 * r.half, r.height, 0.3), con, [0, r.height / 2, r.front]);
    }
    this.furnish(v, b);
    if (v.sculpture) { const m = new THREE.Mesh(v.sculpture(), (this.clay ??= createLitMaterial(this.shared, { matte: true, glow: true }))); m.frustumCulled = false; m.renderOrder = 4; this.place.add(m); }
    const shell = new THREE.Mesh(b.build(), v.contact ? (this.paved ??= createLitMaterial(this.shared, { paved: true })) : v.ground === 'void' || ['club', 'plain', 'vault'].includes(v.room?.style ?? '') ? this.lit : this.matte);
    shell.frustumCulled = false;
    shell.matrixAutoUpdate = false;
    shell.userData.owned = true;
    shell.renderOrder = 6;
    this.shell = shell;
    this.place.add(shell);
  }

  private streetLamps: { l: World['lamps'][number]; c: RGB }[] = [];
  /** In places lit by their own ground, street lamps go out in full sun; the big ones under a roof stay on, lower. */
  dimLamps(day: number) { const off = Math.min(1, day * 1.15); for (const { l, c } of this.streetLamps) { const k = c[0] > 20 ? 1 - 0.6 * off : 1 - off; l.r = c[0] * k; l.g = c[1] * k; l.b = c[2] * k; } }
  /** Doors, furniture, signs and lamps of the place. */
  private furnish(v: Venue, b: ModelBuilder) {
    this.lamps.length = 0;
    const shine: { m: THREE.Matrix4; c: [number, number, number] }[] = [], Y = Math.PI / 180;
    const glow = (p: RGB, size: RGB, ry: number, c: RGB, rx = 0) => { shine.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry * Y, 0, 'YXZ')), new THREE.Vector3(...size)), c }); };
    const line = (p: RGB, q: RGB, w: number, c: RGB) => { const A = new THREE.Vector3(...p), D = new THREE.Vector3(...q).sub(A), len = D.length(); shine.push({ m: new THREE.Matrix4().compose(A.addScaledVector(D, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), D.divideScalar(len)), new THREE.Vector3(len, w, w)), c }); };
    const sign = (text: string, p: RGB, ry: number, w: number, h: number, color: string, gain: number) => { const m = neonSign(text, w, h, color, gain, v.contact ? this.shared : undefined); m.position.set(...p); m.rotation.y = ry * Y; m.renderOrder = 7; m.userData.owned = m.userData.skin = true; this.place.add(m); };
    const ball = (p: RGB, r: number, color: string, label: string, gain: number) => { const m = balloon(label, r, color, gain, this.shared); m.position.set(...p); m.userData.owned = m.userData.skin = true; this.place.add(m); };
    const baskets: THREE.Vector4[] = [], gains: number[] = [], lantern = (p: RGB, r: number, gain: number) => { baskets.push(new THREE.Vector4(...p, r)); gains.push(gain); };
    this.streetLamps = []; const lamp = (p: RGB, c: RGB, radius: number) => { const l = { x: p[0], y: p[1], z: p[2], radius, r: c[0], g: c[1], b: c[2] }; this.lamps.push(l); if (v.contact) this.streetLamps.push({ l, c }); };
    const loose = new Map<string, { b: ModelBuilder; shine: typeof shine }>();
    this.parts.clear();
    const part: Decor['part'] = (name) => { const p = loose.get(name) ?? { b: new ModelBuilder(), shine: [] as typeof shine }; loose.set(name, p); return { b: p.b, line: (u, q, w, c) => { line(u, q, w, c); p.shine.push(shine.pop()!); }, glow: (u, s, ry, c, rx) => { glow(u, s, ry, c, rx); p.shine.push(shine.pop()!); } }; };
    const tools: Decor = { b, glow, line, sign, ball, lantern, lamp, part };
    if (this.scene) this.lamps.push(...this.scene.lamps);
    v.decor?.(tools);
    this.stairs(v, tools);
    for (const d of DOORS[v.id]) if (d.look) gate(tools, d, VENUES[d.to].en);
    else if (!d.own) {
      const a = d.n * Y, nx = Math.sin(a), nz = Math.cos(a), at = (side: number, y: number, out: number): RGB => [d.x + nz * side + nx * out, y, d.z - nx * side + nz * out];
      for (const s of [-1, 1]) b.box(0.14, 2.3, 0.3, FINISH.darkAlu, at(s * 0.72, 1.15, 0), [0, a, 0]);
      b.box(1.58, 0.14, 0.3, FINISH.darkAlu, at(0, 2.36, 0), [0, a, 0]).box(1.3, 2.3, 0.08, { c: 0.02, rough: 0.5, metal: 0.2 }, at(0, 1.15, -0.06), [0, a, 0]);
      b.tube(at(-0.45, 1.05, 0.08), at(0.45, 1.05, 0.08), 0.025, FINISH.steel, 8);
      sign('EXIT', at(0, 2.62, 0.1), d.n, 0.62, 0.24, '#5dffb0', 1.6);
      this.lamps.push({ x: d.x + nx * 0.5, y: 2.5, z: d.z + nz * 0.5, radius: 0.4, r: 0.12, g: 0.6, b: 0.32 });
    }
    this.baskets = baskets.length ? lanterns(baskets, gains) : null; if (this.baskets) { this.baskets.userData.owned = this.baskets.userData.skin = true; this.place.add(this.baskets); }
    const shining = (list: typeof shine) => {
      if (!list.length) return null;
      const m = this.instanced(shape('tape', () => M.panel({ c: 0.02, rough: 0.5, metal: 0, emit: 1 })), list.length, this.emissiveOnly, this.place), e = m.geometry.getAttribute('iEmit') as THREE.InstancedBufferAttribute;
      list.forEach((x, i) => { m.setMatrixAt(i, x.m); e.setXYZ(i, ...x.c); });
      return m;
    };
    shining(shine);
    for (const [name, p] of loose) {
      const solid = p.b.empty ? null : new THREE.Mesh(p.b.build(), this.lit);
      if (solid) { solid.frustumCulled = false; solid.matrixAutoUpdate = false; solid.userData.owned = true; solid.renderOrder = 6; this.place.add(solid); }
      this.parts.set(name, { solid, lines: shining(p.shine) });
    }
  }

  hasMedia(key: string) { return this.media.has(key); }
  setMedia(key: string, tex: THREE.Texture) { this.media.get(key)?.dispose(); this.media.set(key, tex); }

  /** Cuts one continuous picture across all "show" screens, by their real positions. */
  private mapScreens() {
    const show = this.screens.filter((s) => s.item.group === 'screens');
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const { item: i } of show) { x0 = Math.min(x0, i.p[0] - i.s[0] / 2); x1 = Math.max(x1, i.p[0] + i.s[0] / 2); y0 = Math.min(y0, i.p[1] - i.s[1] / 2); y1 = Math.max(y1, i.p[1] + i.s[1] / 2); }
    const w = Math.max(x1 - x0, (y1 - y0) * 2, 1), h = w / 2, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    for (const s of this.screens) {
      const i = s.item, r = s.material.uniforms.uRect.value as THREE.Vector4;
      if (i.group === 'screens') r.set((i.p[0] - i.s[0] / 2 - cx) / w + 0.5, (i.p[1] - i.s[1] / 2 - cy) / h + 0.5, (i.p[0] + i.s[0] / 2 - cx) / w + 0.5, (i.p[1] + i.s[1] / 2 - cy) / h + 0.5);
      else { const a = i.s[0] / i.s[1], vh = Math.min(1, 2 / a), vw = Math.min(1, a / 2); r.set(0.5 - vw / 2, 0.5 - vh / 2, 0.5 + vw / 2, 0.5 + vh / 2); }
    }
  }

  /** Strips animate in the vertex shader; CPU only updates uniforms and the handful of merged stripLamps. */
  private updateStrips(mixer: Mixer, beat: number, ambience: number) {
    if (!this.strips) return;
    const u = this.stripMat.uniforms, on = mixer.muted.has('strips') ? 0 : mixer.gate;
    (u.uStripAnim.value as THREE.Vector4).set(beat, on, mixer.energy, 0);
    if (this.stripAmb !== ambience) {
      this.stripAmb = ambience;
      const cols = AMBIENCES[ambience].colors, pal = u.uStripPal.value as THREE.Vector3[];
      u.uStripPalCount.value = cols.length;
      for (let i = 0; i < cols.length; i++) pal[i].set(...hexToLinear(cols[i]));
    }
    const { avgAt, sumGain } = this.strips, lamps = this.stripLamps, c = this._rgb;
    const gate = on, energy = mixer.energy, baseL = 0.1 + 0.16 * energy, waveL = 1.5 * energy, b5 = beat * 0.5, b02 = beat * 0.02;
    for (let k = 0; k < lamps.length; k++) {
      const t = avgAt[k], x = t * 0.8 - b5, w = Math.exp(-(1 - (x - Math.floor(x))) * 5), l = gate * (baseL + waveL * w) * sumGain[k] * 0.013;
      paletteColor(ambience, t * 0.3 + b02, c);
      const q = lamps[k]; q.r = c[0] * l; q.g = c[1] * l; q.b = c[2] * l;
    }
  }

  update(mixer: Mixer, beat: number, ambience: number) {
    this.updateStrips(mixer, beat, ambience);
    const d = this._d, q = this._q, qt = this._qt, m = this._m, p = this._p, one = this._one, X = this._X, Y = this._Y, none = this._none;
    for (let hi = 0; hi < this.heads.length; hi++) {
      const h = this.heads[hi], i = h.light, cp = Math.cos(mixer.pitch[i]);
      d.set(Math.sin(mixer.yaw[i]) * cp, Math.sin(mixer.pitch[i]), Math.cos(mixer.yaw[i]) * cp);
      const o = i * 3;
      // A lamp bolted to the hanging body cannot look through it: the head stops just before the face.
      if (h.flies && d.applyQuaternion(h.inv).y > -0.1) { d.y = 0; if (d.lengthSq() < 1e-6) d.z = 1; d.normalize().multiplyScalar(0.995).setY(-0.1); }
      if (h.flies) d.applyQuaternion(h.mount);
      this.lensDir[o] = d.x; this.lensDir[o + 1] = d.y; this.lensDir[o + 2] = d.z;
      // Motor angles: pan around the mount, tilt from straight down. Of the two solutions, take the nearer pan.
      d.applyQuaternion(h.inv);
      let tilt = Math.acos(Math.min(1, Math.max(-1, -d.y))), pan = Math.atan2(d.x, d.z);
      const turn = (a: number) => a - Math.round((a - h.pan) / (2 * Math.PI)) * 2 * Math.PI;
      pan = turn(pan);
      const other = turn(pan + Math.PI);
      if (Math.abs(other - h.pan) < Math.abs(pan - h.pan)) { pan = other; tilt = -tilt; }
      h.pan = pan;
      q.setFromAxisAngle(Y, pan).premultiply(h.mount);
      m.compose(h.pos, q, h.bare ? none : one); if (h.flies) m.premultiply(this.hung!.by);
      h.yoke.setMatrixAt(h.ySlot, m);
      p.set(0, h.bare ? 0 : -M.HEAD_DROP, 0).applyQuaternion(h.mount).add(h.pos);
      q.multiply(qt.setFromAxisAngle(X, Math.PI / 2 - tilt));
      m.compose(p, q, h.bare ? none : one);
      if (h.flies) { const f = this.hung!; m.premultiply(f.by); p.applyMatrix4(f.by); d.set(this.lensDir[o], this.lensDir[o + 1], this.lensDir[o + 2]).applyQuaternion(f.turn); this.lensDir[o] = d.x; this.lensDir[o + 1] = d.y; this.lensDir[o + 2] = d.z; }
      h.body.setMatrixAt(h.slot, m);
      this.lensPos[o] = p.x + this.lensDir[o] * M.LENS_AHEAD; this.lensPos[o + 1] = p.y + this.lensDir[o + 1] * M.LENS_AHEAD; this.lensPos[o + 2] = p.z + this.lensDir[o + 2] * M.LENS_AHEAD;
      this.emit(h.body, h.slot, mixer, i, 9);
    }
    for (let i = 0; i < this.panels.length; i++) { const s = this.panels[i]; this.emit(s.mesh, s.slot, mixer, s.light, 11); }
    for (let i = 0; i < this.dynamic.length; i++) { const m2 = this.dynamic[i]; m2.instanceMatrix.needsUpdate = true; const e = m2.geometry.getAttribute('iEmit'); if (e) e.needsUpdate = true; }
    if (this.dj) {
      const b = Math.abs(Math.sin(Math.PI * beat));
      this.dj.position.copy(this.djBase).add(p.set(Math.sin(beat * 0.8) * 0.05, -b * 0.035 * (0.4 + mixer.energy), 0));
      this.dj.rotation.x = 0.06 + b * 0.05 * mixer.energy;
      this.dj.updateMatrix();
      this.dj.updateMatrixWorld(true);
    }
  }
  /** Lamps of the rig without their own shine, for a picture taken in the dark. */
  dim(on: boolean) {
    for (const m of this.dynamic) {
      const e = m.geometry.getAttribute('iEmit') as THREE.InstancedBufferAttribute | undefined; if (!e) continue;
      const a = e.array as Float32Array;
      if (on) { this.lit0.set(m, a.slice()); a.fill(0.004); } else { const was = this.lit0.get(m); if (was) a.set(was); }
      e.needsUpdate = true;
    }
    if (!on) this.lit0.clear();
  }
  private lit0 = new Map<THREE.InstancedMesh, Float32Array>();
  private emit(mesh: THREE.InstancedMesh, slot: number, mixer: Mixer, i: number, gain: number) {
    const arr = (mesh.geometry.getAttribute('iEmit') as THREE.InstancedBufferAttribute).array as Float32Array, l = mixer.level[i] ** 2 * gain, s3 = slot * 3, i3 = i * 3;
    arr[s3] = mixer.color[i3] * l + 0.004; arr[s3 + 1] = mixer.color[i3 + 1] * l + 0.004; arr[s3 + 2] = mixer.color[i3 + 2] * l + 0.004;
  }
}

/** Lines of light over a block: a diamond lattice drawn with short dashes, a dot in every cell, and bright corners. */
function latticeLines(w: Item, tape: THREE.Matrix4[], at: number[], gain: number[]) {
  const CELL = 1.2, q = quatOf(w.r).clone(), centre = new THREE.Vector3(...w.p), [W, H, D] = w.s;
  const faces: { n: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3; a: number; b: number; d: number; under: boolean }[] = [
    { n: new THREE.Vector3(0, -1, 0), u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 0, 1), a: W, b: D, d: H / 2, under: true },
    ...[1, -1].map((s) => ({ n: new THREE.Vector3(0, 0, s), u: new THREE.Vector3(s, 0, 0), v: new THREE.Vector3(0, 1, 0), a: W, b: H, d: D / 2, under: false })),
    ...[1, -1].map((s) => ({ n: new THREE.Vector3(s, 0, 0), u: new THREE.Vector3(0, 0, -s), v: new THREE.Vector3(0, 1, 0), a: D, b: H, d: W / 2, under: false })),
  ];
  for (const f of faces) {
    const basis = new THREE.Matrix4(), put = (x: number, y: number, dx: number, dy: number, len: number, thick: number, g: number) => {
      const dir = f.u.clone().multiplyScalar(dx).addScaledVector(f.v, dy).normalize(), side = dir.clone().cross(f.n);
      const p = f.u.clone().multiplyScalar(x).addScaledVector(f.v, y).addScaledVector(f.n, f.d + 0.012).applyQuaternion(q).add(centre);
      const turn = q.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(basis.makeBasis(dir, f.n, side)));
      tape.push(new THREE.Matrix4().compose(p, turn, new THREE.Vector3(len, 0.02, thick)));
      at.push(Math.hypot(p.x, p.z + 6) * 0.11 + p.y * 0.05); gain.push(g);
    };
    const nx = Math.max(1, Math.round(f.a / CELL)), ny = Math.max(1, Math.round(f.b / CELL)), cx = f.a / nx, cy = f.b / ny;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const x = (i + 0.5) * cx - f.a / 2, y = (j + 0.5) * cy - f.b / 2, side = Math.hypot(cx, cy) / 2;
      for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) put(x + (sx * cx) / 4, y + (sy * cy) / 4, sx * cx, -sy * cy, side * 0.74, 0.04, 2.4);
      put(x, y, 1, 0, 0.12, 0.12, 6);
    }
    // Outline, with a gap in the middle of every cell and a heavier mark at the corners.
    for (const e of [-1, 1]) {
      for (let i = 0; i < nx; i++) put((i + 0.5) * cx - f.a / 2, (e * f.b) / 2 - e * 0.04, 1, 0, cx * 0.78, 0.05, 4);
      if (e > 0) for (const c of [-1, 1]) for (let j = 0; j < ny; j++) put((c * f.a) / 2 - c * 0.04, (j + 0.5) * cy - f.b / 2, 0, 1, cy * 0.78, 0.05, 4);
    }
  }
}

/** Tube lettering drawn once into a texture: a white-hot core inside a coloured halo. With `sun`, the tubes are off by day and only their pale paint shows. */
function neonSign(text: string, w: number, h: number, color: string, gain: number, sun?: Uniforms) {
  const H = 160, W = Math.round((H * w) / h), c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = W; c.height = H;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${H * 0.62}px "Archivo Variable", sans-serif`;
  const fit = Math.min(1, (W * 0.92) / g.measureText(text).width);
  g.translate(W / 2, H / 2); g.scale(fit, fit);
  g.shadowColor = color; g.shadowBlur = 26; g.fillStyle = color; g.fillText(text, 0, 4); g.shadowBlur = 8; g.fillText(text, 0, 4);
  const tex = new THREE.CanvasTexture(c), k = new THREE.Color(color);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: tex }, uC: { value: new THREE.Vector3(k.r, k.g, k.b).multiplyScalar(gain) } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D uT; uniform vec3 uC; varying vec2 vUv; void main() { float a = texture2D(uT, vUv).a; gl_FragColor = vec4(uC * (a * a + 0.6 * smoothstep(0.8, 1.0, a)), 1.0); }' });
  if (sun) {
    Object.assign(m.uniforms, { uDayMix: sun.uDayMix, uSkyLight: sun.uSkyLight, uSunCol: sun.uSunCol });
    m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
    m.fragmentShader = 'uniform sampler2D uT; uniform vec3 uC, uSkyLight, uSunCol; uniform float uDayMix; varying vec2 vUv; void main() { float a = texture2D(uT, vUv).a, core = smoothstep(0.8, 1.0, a), off = min(1.0, uDayMix * 1.15), paint = core * off; gl_FragColor = vec4(uC * (a * a + 0.6 * core) * (1.0 - off) + vec3(0.8, 0.77, 0.7) * (uSkyLight * 0.5 + uSunCol * 0.13) * paint, paint); }';
  }
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
}

/** Inflated ball lit from inside, with panels, seams and a printed label that repeats around it. */
function balloon(label: string, r: number, color: string, gain: number, shared: Uniforms) {
  const W = 1536, H = 768, c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = W; c.height = H; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 3; i++) { const x = W * (i / 3 + 1 / 4), y = H * 0.47; g.fillStyle = '#f00'; g.beginPath(); g.arc(x, y, H * 0.135, 0, 7); g.fill(); g.fillStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${H * 0.2}px "Archivo Variable", sans-serif`; g.fillText(label, x, y + H * 0.012); }
  const k = new THREE.Color(color), tex = new THREE.CanvasTexture(c); tex.anisotropy = 4;
  const m = new THREE.ShaderMaterial({ uniforms: { uT: { value: tex }, uC: { value: new THREE.Vector3(k.r, k.g, k.b) }, uGain: { value: gain }, uSkyLight: shared.uSkyLight, uScreenLevel: shared.uScreenLevel },
    vertexShader: 'varying vec2 vUv; varying vec3 vN, vW; void main() { vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 p = modelMatrix * vec4(position, 1.0); vW = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `uniform sampler2D uT; uniform vec3 uC, uSkyLight; uniform float uGain, uScreenLevel; varying vec2 vUv; varying vec3 vN, vW; void main() {
      vec3 N = normalize(vN), V = normalize(cameraPosition - vW); float f = max(dot(N, V), 0.0), print = texture2D(uT, vUv).r;
      float seam = abs(fract(vUv.x * 12.0) - 0.5) * 2.0, line = smoothstep(0.965, 0.99, seam), puff = 0.9 + 0.1 * sqrt(max(0.0, 1.0 - pow(seam, 6.0)));
      vec3 c = mix(uC, vec3(0.92), print);
      // Lamp inside: brightest where you look straight through, darker at the rim; sky and stage gleam on the skin.
      vec3 col = c * (0.3 + 0.75 * pow(f, 0.8)) * puff * (1.0 - 0.3 * line) * uGain * (0.5 + 0.55 * uScreenLevel);
      col += uSkyLight * (0.05 * c + 0.12 * pow(1.0 - f, 3.0)) + 0.35 * pow(max(dot(reflect(-V, N), normalize(vec3(0.3, 0.75, 0.6))), 0.0), 60.0);
      gl_FragColor = vec4(col, 1.0); }` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32).scale(1, 0.95, 1), m);
  mesh.rotation.y = 0; return mesh;
}

/** Basket lanterns: strands wound around a sphere at random angles, seen against the bulb. */
export function lanterns(at: THREE.Vector4[], gains: number[]) {
  const m = new THREE.ShaderMaterial({ side: THREE.FrontSide,
    vertexShader: 'attribute float aGain, aSeed; varying vec3 vO, vN, vW; varying float vG, vSeed; void main() { vec4 p = instanceMatrix * vec4(position, 1.0); vO = position; vN = position; vW = p.xyz; vG = aGain; vSeed = aSeed; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `varying vec3 vO, vN, vW; varying float vG, vSeed;
      vec3 rnd(float n) { return fract(sin(vec3(n, n + 1.7, n + 3.1) * vec3(43.13, 71.7, 27.9)) * 4375.5) * 2.0 - 1.0; }
      float strands(vec3 p, float px) { float s = 0.0; for (int i = 0; i < 15; i++) { vec3 r = rnd(floor(vSeed * 9.0) + float(i) * 2.3); float d = abs(dot(p, normalize(r + 1e-3)) - r.x * 0.45); s = max(s, 1.0 - smoothstep(0.045, 0.045 + px, d)); } return s; }
      void main() {
        vec3 P = normalize(vO), V = normalize(cameraPosition - vW); float f = max(dot(P, V), 0.0), px = clamp(fwidth(vO.x) + fwidth(vO.y), 0.012, 0.5);
        // Look through the front weave to the back of the basket.
        vec3 B = normalize(P - 2.0 * f * V); float front = strands(P, px), back = strands(B, px);
        float bulb = pow(f, 30.0) * 7.0 + pow(f, 4.0) * 0.9 + 0.24;
        vec3 c = vec3(1.0, 0.43, 0.1) * bulb * mix(1.0, 0.45, back);
        c = mix(c, vec3(0.5, 0.21, 0.05) * (0.25 + 0.55 * f), front * 0.9);
        gl_FragColor = vec4(c * vG * 1.25, 1.0); }` });
  const g = new THREE.SphereGeometry(1, 28, 20), mesh = new THREE.InstancedMesh(g, m, at.length), q = new THREE.Matrix4();
  g.setAttribute('aGain', new THREE.InstancedBufferAttribute(new Float32Array(gains), 1)); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(at.map((v) => v.x * 1.7 + v.z)), 1));
  at.forEach((v, i) => mesh.setMatrixAt(i, q.makeScale(v.w, v.w * 0.94, v.w).setPosition(v.x, v.y, v.z)));
  mesh.frustumCulled = false; return mesh;
}
