/**
 * The audience. Lighting is computed once per frame into a small top-down map at head height, so
 * thousands of people cost two texture reads each instead of a light loop per vertex.
 */
import * as THREE from 'three';
import { change, compatible, item, type Look, outfit, parts, type Slot, slots, vibeAt } from '../core/wardrobe';
import type { StageId } from '../core/types';
import { hash } from '../core/math';
import { FULLSCREEN_VERT, LIGHTS_GLSL } from './glsl';
import { even, type Folk, type Stroller } from '../explore/folk';
import type { Uniforms } from './lit';
import { CROWD_POSES, personGeometry } from './people';
import { type Actor, BONES, distant, guest as embody, type Motion, ready, silhouettes, solve, still } from './model';

export interface CrowdZone {
  x0: number; x1: number; z0: number; z1: number;
  /** Metres between people. */
  gap: number;
  y: number;
  /** Height gained per metre away from the stage (seating). */
  rake?: number;
  /** Turn towards this point instead of straight at the stage. */
  face?: [number, number];
  /** People standing around, each looking somewhere else. */
  mingle?: boolean;
  /** Those people stand in twos, threes and fours and talk. `gap` is then between groups. */
  groups?: boolean;
  /** Only these places (x, z, yaw), for people with a job behind a counter. */
  staff?: [number, number, number][];
}
const MAP = 160;
/** Body detail: mesh cell size, and the distance up to which it is used. */
const DETAIL = [{ cell: 0.062, to: 8 }, { cell: 0.102, to: 20 }, { cell: 0.15, to: 100 }, { cell: 0.26, to: 1e9 }], FAR = DETAIL[3];
/** Up to here everybody is a full person of their own: in a dense field, and where there is room to look at people. Closer still they get their finest model. */
const NEAR = 5, ROOMY = 18, FINE = 5.5, MOST = 40;
/** Walkers drawn one by one, at most. */
const STROLLERS = 26;

const MAP_FRAG = /* glsl */ `
${LIGHTS_GLSL}
varying vec2 vUv;
uniform vec4 uMapRect;
uniform vec3 uMapY; // height at the front, rake, where it starts to rise
layout(location = 1) out highp vec4 oDir;
void main() {
  vec3 P = vec3(mix(uMapRect.xy, uMapRect.zw, vUv), 0.0).xzy;
  P.y = 1.62 + uMapY.x + max(P.z - uMapY.z, 0.0) * uMapY.y;
  vec3 sum = vec3(0.0), dir = vec3(0.0), L, E; float shadow;
  FOR_LIGHTS(P, if (spotAt(li, P, vec3(0.0), L, E, shadow)) { sum += E; dir += L * dot(E, vec3(0.333)); })
  for (int i = 0; i < uPointCount; i++) { E = pointAt(i, P, L); sum += E; dir += L * dot(E, vec3(0.333)); }
  for (int i = 0; i < uScreenCount; i++) { E = screenAt(i, P, vec3(0.0), L); sum += E; dir += L * dot(E, vec3(0.333)); }
  // The smoke above the stage is itself a huge soft light behind everyone's heads.
  vec3 S = vec3(uStageBox.x, uStageBox.w + 6.0, uStageBox.y - 8.0) - P; float sd = length(S);
  E = uAmbient * 40.0 / (1.0 + sd * sd * 0.0016); sum += E; dir += S / sd * dot(E, vec3(0.333));
  gl_FragColor = vec4(sum, 1.0);
  oDir = vec4(dir / (dot(sum, vec3(0.333)) + 1e-5), 1.0);
}`;

const VERT = /* glsl */ `
attribute vec2 aInfo;
attribute vec4 iPlace;  // x, y, z, yaw
attribute vec4 iLook;   // dance + seed, height, packed clothing, packed skin/hair
uniform sampler2D uCrowdLight, uCrowdDir;
uniform vec4 uMapRect;
uniform float uTime, uBeat, uEnergy;
uniform vec3 uAmbient;
uniform vec4 uStageBox;
varying vec3 vN, vCol, vLight, vDir, vW;
varying float vPhone, vOpen;
#ifdef WALK
attribute vec2 iStep; // phase and swing of the stride
#endif
#ifdef CLOSE
attribute vec3 aAlbedo, aSurface;
attribute vec4 aBone, aWeight;
uniform mat4 uBones[BONES];
varying float vRough;
#endif
vec3 unpackColor(float c) {
  vec3 rgb = mod(floor(c / vec3(256.,16.,1.)),16.) / 15.;
  return rgb*rgb;
}
void main() {
  // Nobody stands right in front of a raised camera; on foot you may come closer.
  if (distance(iPlace.xz, cameraPosition.xz) < (cameraPosition.y - iPlace.y > 2.2 ? 2.1 : 0.9)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 p = position, n = normal;
  #ifdef CLOSE
  // The bones already carry the dance, with the weight on the feet.
  mat4 M = uBones[int(aBone.x)] * aWeight.x + uBones[int(aBone.y)] * aWeight.y + uBones[int(aBone.z)] * aWeight.z + uBones[int(aBone.w)] * aWeight.w;
  p = (M * vec4(p, 1.0)).xyz; n = mat3(M) * n;
  #else
  #ifdef WALK
  {
    // Seen from afar, two legs and two arms that swing are enough.
    float sd = p.x > 0.0 ? 1.0 : -1.0, q = sin(iStep.x) * sd * iStep.y, ax = abs(p.x), a = 0.0, top = 0.9;
    if (p.y < 0.92 && ax < 0.24) { a = -0.46 * q; float k = iStep.y * 0.75 * max(0.0, sin(iStep.x + (sd > 0.0 ? 2.2416 : -0.9))) * smoothstep(0.56, 0.4, p.y); p.z -= sin(k) * (0.48 - min(p.y, 0.48)); p.y += (1.0 - cos(k)) * (0.48 - min(p.y, 0.48)); }
    else if (ax > 0.17 && p.y < 1.42) { a = 0.42 * q; top = 1.42; }
    float ca = cos(a), sa = sin(a); vec2 h = p.yz - vec2(top, 0.0); p.yz = vec2(ca * h.x - sa * h.y, sa * h.x + ca * h.y) + vec2(top, 0.0); n.yz = vec2(ca * n.y - sa * n.z, sa * n.y + ca * n.z);
    p.y -= 0.86 * (1.0 - cos(0.46 * iStep.y * sin(iStep.x)));
  }
  #endif
  float dance = floor(iLook.x), s = fract(iLook.x), e = uEnergy, own = 0.75 + 0.5 * fract(s * 7.3);
  // Everyone feels the same beat with their own delay; energy decides how high they jump.
  float b = uBeat + (fract(s * 3.7) - 0.5) * 0.22, hop = abs(sin(3.14159 * b));
  float jump = smoothstep(0.35, 0.9, e * own) * step(0.35, fract(s * 5.1));
  float sway = sin(uTime * (0.7 + 0.5 * s) + s * 40.0);
  if (dance == 1.) { sway = sin(b * 3.14159 + s) * 1.5; hop *= 0.62; }
  if (dance == 2.) { hop = hop * hop; jump = max(jump, 0.48 * e); }
  if (dance == 3.) { sway += 1.6 * sin(b * 1.5708 + s); jump *= 0.25; }
  if (aInfo.y > 0.0) {
    // Arms come down in front of the chest. Both sides turn together, so joined hands never tear apart.
    float up = smoothstep(0.12, 0.42, e * own + 0.12 * sway), w = smoothstep(0.0, 0.3, aInfo.y);
    float a = (1.0 - up) * 2.2 * w + (0.1 + 0.16 * up) * sin(3.14159 * b + s * 6.0) * aInfo.y, ca = cos(a), sa = sin(a);
    vec2 q = p.yz - vec2(1.4, 0.0); p.yz = vec2(ca * q.x - sa * q.y, sa * q.x + ca * q.y) + vec2(1.4, 0.0);
    n.yz = vec2(ca * n.y - sa * n.z, sa * n.y + ca * n.z);
  }
  p.x += sway * 0.03 * smoothstep(0.4, 1.7, p.y);
  p.z += 0.035 * hop * smoothstep(1.2, 1.7, p.y) * (0.4 + e);
  p.y += hop * (0.02 + 0.24 * jump) - 0.02;
  #endif
  p *= iLook.y;
  float cy = cos(iPlace.w), sy = sin(iPlace.w);
  mat3 R = mat3(cy, 0, -sy, 0, 1, 0, sy, 0, cy);
  vW = R * p + iPlace.xyz;
  vN = R * n;
  vec2 uv = (iPlace.xz - uMapRect.xy) / (uMapRect.zw - uMapRect.xy);
  vLight = texture2D(uCrowdLight, uv).rgb; vDir = texture2D(uCrowdDir, uv).xyz;
  // Heads and hands catch the light; bodies stand in the shadow of the people in front.
  float open = smoothstep(0.9, 1.75, p.y);
  vOpen = open;
  vLight *= 0.08 + 0.92 * open * open;
  vec2 bd = (iPlace.xz - uStageBox.xy) / uStageBox.z;
  vLight += uAmbient * 0.8 * open / (1.0 + 2.5 * dot(bd, bd));
  int part = int(aInfo.x + 0.01);
  #ifdef CLOSE
    vCol = aAlbedo; vRough = aSurface.x;
  #else
    float code = part == 0 ? iLook.w : part == 1 ? iLook.z : part == 2 ? iLook.z / 4096. : iLook.w / 4096.;
    // The rest of the number is how dark the fold or how pale the seam is.
    float tone = fract(aInfo.x) / 0.9 * 1.5;
    vCol = part == 4 ? vec3(0.01) : part == 5 ? vec3(tone) : min(unpackColor(code) * tone, vec3(0.92));
  #endif
  vPhone = part == 4 ? 1.0 : 0.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
const FRAG = /* glsl */ `
varying vec3 vN, vCol, vLight, vDir, vW;
varying float vPhone, vOpen;
#ifdef CLOSE
varying float vRough;
#endif
uniform vec3 uFogColor, uSkyLight, uSunDir, uSunCol;
void main() {
  mediump vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
  mediump float dl = length(vDir), focus = min(dl, 1.0); mediump vec3 L = vDir / max(dl, 1e-3);
  mediump float nl = dot(N, L), wrap = max(nl * 0.8 + 0.2, 0.0) * focus + (0.25 + 0.15 * N.y) * (1.0 - focus);
  // Hair and fabric glow at the edge when lit from behind: this draws the silhouettes.
  mediump float rim = pow(1.0 - max(dot(N, V), 0.0), 2.2) * smoothstep(-0.2, 0.6, nl) * max(dot(-V, L), 0.0);
  mediump vec3 c = vCol * vLight * wrap * 0.3183 + vLight * rim * 0.26 * (vCol + 0.08);
  c += vPhone * vec3(0.07, 0.085, 0.11) * max(dot(N, V), 0.0) * step(0.0, V.z);
  c += vCol * uSkyLight * (0.75 + 0.45 * N.y) * (0.25 + 0.75 * vOpen) * 0.62;
  if (uSunCol.r > 0.0) c += vCol * uSunCol * (max(dot(N, uSunDir), 0.0) * 0.9 + 0.06) * 0.3183;
  #ifdef CLOSE
    // Skin, leather, glass and steel each catch the light in their own way.
    mediump float gloss = 1.0 - vRough, tight = exp2(1.5 + 8.0 * gloss), amount = 0.008 + 0.09 * gloss * gloss;
    c += vLight * focus * pow(max(dot(N, normalize(L + V)), 0.0), tight) * (tight + 8.0) * 0.04 * amount;
    if (uSunCol.r > 0.0) c += uSunCol * pow(max(dot(N, normalize(uSunDir + V)), 0.0), tight) * (tight + 8.0) * 0.04 * amount * step(0.0, dot(N, uSunDir));
  #endif
  // One bad sum in the reflections would show as a white dot in a dark room.
  float sum = c.r + c.g + c.b; if (!(sum >= 0.0 && sum < 1e4)) c = vec3(0.0);
  gl_FragColor = vec4(c, 1.0);
}`;

/** Running total of how common each pose is, in the order of CROWD_POSES. */
/** Poses with both arms down, for people who are just standing there. */
const CALM = [0, 5, 9, 10, 11];
const POSE_SHARE = [0.2, 0.34, 0.46, 0.52, 0.6, 0.7, 0.78, 0.87, 0.93, 1.01];

// Two RGB444 swatches fit exactly into a 24-bit float mantissa.
function pack(c: number) { return ((c >> 12) & 0xf00) | ((c >> 8) & 0xf0) | ((c >> 4) & 15); }
/** The people somebody is talking to: where each of them stands, and which one this is. Staff talk to whoever is at the counter. */
interface Talk { at: [number, number][]; me: number; seed: number; staff?: boolean }
interface Guest { pose: number; look: Look; talk?: Talk }
interface Close { mesh: THREE.Mesh; actor: Actor; matrices: Float32Array; seed: number; dance: number; place: Float32Array; look: number; talk?: Talk; say: number }
interface Wanted { guest: Guest; place: Float32Array; look: Float32Array; dist: number; fine: boolean }
/** Those who walk: who they are, and one set of figures for each pose, at every distance and once for the mirror in the floor. */
interface Walking { folk: Folk; guests: Guest[]; looks: Float32Array; groups: { ids: number[]; levels: THREE.InstancedBufferGeometry[]; meshes: THREE.Mesh[] }[]; group: THREE.Group; mirror: THREE.Group; shade: THREE.InstancedBufferGeometry | null }
const WORN = ['top', 'bottom', 'hat', 'bag', 'shoes'] as const, SUMMER = [0xe4dfd2, 0xc9b48f, 0x8f8a74, 0x5d6f84];
/** Washed out by the sun; some of the loudest are swapped for linen, sand, khaki or denim. */
function faded(hex: number, h: number) {
  const r = hex >> 16, g = (hex >> 8) & 255, b = hex & 255, loud = Math.max(r, g, b) - Math.min(r, g, b);
  if (loud < 60) return hex;
  if (h < 0.4) return SUMMER[Math.floor(h * 10)];
  const grey = r * 0.3 + g * 0.55 + b * 0.15, f = (v: number, warm: number) => Math.round(v * 0.4 + grey * 0.45 + warm * 0.15);
  return (f(r, 190) << 16) | (f(g, 175) << 8) | f(b, 150);
}

export class Crowd {
  private closeMaterial: THREE.ShaderMaterial;
  private close = new Map<Guest, Close>();
  /** The same people with every fold and finger, for those right in front of you. */
  private finest = new Map<Guest, Close>();
  private walking: Walking | null = null;
  private then = 0;
  /** Where the visitor stands, if they are on foot. */
  you: { x: number; y: number; z: number } | null = null;
  /** Guests about to be met, waiting for their clothes. */
  private queue: Wanted[] = [];
  private motion: Motion = still();
  private last: [CrowdZone[], (x: number, z: number, y: number) => boolean] | null = null;
  private real = false;
  stage: StageId = 'festival';
  readonly group = new THREE.Group();
  readonly mapTarget = new THREE.WebGLRenderTarget(MAP, MAP, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter });
  readonly mapMaterial: THREE.ShaderMaterial;
  count = 0;
  /** 1 = as designed. Fewer people leave gaps; more people stand closer together. */
  density = 1;
  /** Keep people behind the camera too: a standing mirror shows them. */
  all = false;
  /** Everyone throws a shadow on the floor. */
  sunny = false;
  /** Shadows of the people, only drawn while the sun is up. */
  shadeMesh: THREE.Mesh | null = null;
  private material: THREE.ShaderMaterial;
  private strideMaterial: THREE.ShaderMaterial;
  private shade: THREE.ShaderMaterial | null = null;
  private people: { guests: Guest[]; place: Float32Array; look: Float32Array; levels: THREE.InstancedBufferGeometry[]; meshes: THREE.Mesh[] }[] = [];
  private instGroup = new THREE.Group();
  private mergedRefl: THREE.Mesh | null = null;
  private sortedAt = new THREE.Vector3(1e9, 0, 0);
  private sortedDir = new THREE.Vector3();
  private rect = new THREE.Vector4(-40, 0, 40, 80);
  private slope = new THREE.Vector3();
  private static shapes: THREE.BufferGeometry[][] | null = null;
  private static models: THREE.BufferGeometry[][] | null = null;

  constructor(shared: Uniforms) {
    this.mapMaterial = new THREE.ShaderMaterial({ uniforms: { ...shared, uMapRect: { value: this.rect }, uMapY: { value: this.slope } }, glslVersion: THREE.GLSL3, vertexShader: FULLSCREEN_VERT.replace('varying', 'out'), fragmentShader: MAP_FRAG.replace(/varying/g, 'in').replace('gl_FragColor', 'oLight').replace('layout(location = 1)', 'layout(location = 0) out highp vec4 oLight;\nlayout(location = 1)'), depthTest: false, depthWrite: false });
    const u = { ...shared, uMapRect: { value: this.rect }, uCrowdLight: { value: this.mapTarget.textures[0] }, uCrowdDir: { value: this.mapTarget.textures[1] } };
    this.closeMaterial = new THREE.ShaderMaterial({ uniforms: { ...u, uBones: { value: new Float32Array(BONES * 16) } }, vertexShader: VERT, fragmentShader: FRAG, defines: { CLOSE: 1, BONES }, side: THREE.DoubleSide });
    this.material = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG });
    this.strideMaterial = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, defines: { WALK: 1 } });
  }

  /** The modelled figures once they have arrived, simple ones until then. */
  private shapes() {
    const real = silhouettes(CROWD_POSES), simple = (p: (typeof CROWD_POSES)[number], cell: number) => { const g = personGeometry(p, cell), a = g.getAttribute('aInfo'); for (let i = 0; i < a.count; i++) a.setX(i, a.getX(i) + 0.6); return g; };
    this.real = !!real;
    if (real) { Crowd.shapes?.flat().forEach((g) => g.dispose()); Crowd.shapes = null; return (Crowd.models ??= real.map((l, i) => [...l, simple(CROWD_POSES[i], FAR.cell)])); }
    return (Crowd.shapes ??= CROWD_POSES.map((p) => DETAIL.map((d) => simple(p, d.cell))));
  }
  private fade(l: Look, n: number) { for (const k of WORN) l.colors[k] = faded(l.colors[k], hash(n, 60 + k.length)); }
  /** Fills the zones, skipping any spot for which `blocked` is true. */
  build(zones: CrowdZone[], blocked: (x: number, z: number, y: number) => boolean) {
    this.last = [zones, blocked];
    this.queue.length = 0;
    this.mergedRefl?.geometry.dispose();
    this.mergedRefl = null;
    for (const p of this.people) for (const g of p.levels) g.dispose();
    for (const l of [this.close, this.finest]) { for (const m of l.values()) m.mesh.geometry.dispose(); l.clear(); }
    for (const w of this.walking?.groups ?? []) for (const g of w.levels) g.dispose();
    this.walking?.shade?.dispose(); this.walking = null;
    this.shadeMesh?.geometry.dispose();
    this.instGroup.clear();
    this.group.clear();
    this.instGroup.matrixAutoUpdate = false;
    this.group.add(this.instGroup);
    const shapes = this.shapes();
    const guests: Guest[][] = shapes.map(() => []);
    const place: number[][] = shapes.map(() => []), look: number[][] = shapes.map(() => []);
    this.count = 0;
    let n = 0;
    const b = [1e9, 1e9, -1e9, -1e9];
    const calm = (x: number, z: number, y: number, yaw: number, vibe: ReturnType<typeof vibeAt>, talk: Talk) => {
      n++; const pose = talk.staff ? 0 : CALM[Math.floor(hash(n, 4) * CALM.length)], l = suit(outfit(n, vibe), pose, n), c = l.colors; if (talk.me % 2 === 0) l.hand = 'none'; if (this.stage === 'town' && !talk.staff) this.fade(l, n);
      place[pose].push(x, y, z, yaw); guests[pose].push({ pose, look: l, talk });
      look[pose].push(hash(n, 6) * .99999, .9 + .17 * hash(n, 7), pack(c.top) + 4096 * pack(c.bottom), pack(c.skin) + 4096 * pack(c.hair || c.skin)); this.count++;
    };
    for (const z of zones) {
      if (z.staff) { z.staff.forEach(([x, pz, yaw], i) => calm(x, pz, z.y, yaw, 'bar', { at: [], me: 0, seed: hash(i, 91), staff: true })); continue; }
      if (z.groups) for (let pz = z.z0, row = 0; pz < z.z1; pz += z.gap * .9, row++) for (let px = z.x0 + (row % 2) * z.gap * .5; px < z.x1; px += z.gap) {
        const k = n * 7 + row, r = hash(k, 92), size = r < .38 ? 2 : r < .78 ? 3 : 4, wide = [0, 0, .46, .58, .7][size], cx = px + (hash(k, 93) - .5) * z.gap * .5, cz = pz + (hash(k, 94) - .5) * z.gap * .5, turn = hash(k, 95) * 6.283;
        n++; if (this.density < 1 && hash(k, 96) >= this.density) continue;
        const at = Array.from({ length: size }, (_, i): [number, number] => { const a = turn + ((i + (hash(k + i, 97) - .5) * .3) / size) * 6.283, d = wide * (.94 + .2 * hash(k + i, 98)); return [cx + Math.sin(a) * d, cz + Math.cos(a) * d]; });
        if (at.some(([x, q]) => blocked(x, q, z.y))) continue;
        at.forEach(([x, q], me) => calm(x, q, z.y, Math.atan2(cx - x, cz - q) + (hash(k + me, 99) - .5) * .35, vibeAt(this.stage, n), { at, me, seed: hash(k, 90) }));
      }
      b[0] = Math.min(b[0], z.x0); b[1] = Math.min(b[1], z.z0); b[2] = Math.max(b[2], z.x1); b[3] = Math.max(b[3], z.z1);
      if (z.groups) continue;
      let row = 0;
      const tight = Math.max(1, this.density), gx = z.gap / (z.rake ? tight : Math.sqrt(tight)), gz = (z.gap * 0.95) / (z.rake ? 1 : Math.sqrt(tight));
      for (let pz = z.z0; pz < z.z1; pz += gz, row++) for (let px = z.x0 + (row % 2) * gx * 0.5; px < z.x1; px += gx) {
        n++;
        if (this.density < 1 && hash(n, 11) >= this.density) continue;
        // The back of the field thins out, and gaps are never regular.
        const depth = (pz - z.z0) / Math.max(1, z.z1 - z.z0);
        if (hash(n, 1) < (z.rake ? 0.1 : 0.04 + 0.45 * depth * depth)) continue;
        const x = px + (hash(n, 2) - 0.5) * z.gap * 0.75, zz = pz + (hash(n, 3) - 0.5) * z.gap * (z.rake ? 0.1 : 0.75);
        if (blocked(x, zz, z.y)) continue;
        const crew = !z.rake && !z.mingle && row === 0 && hash(n, 17) < .11;
        const r = hash(n, 4), pose = crew ? 0 : z.mingle ? CALM[Math.floor(r * CALM.length)] : (p => (this.stage === 'works' && p === 3 ? 1 : p))(Math.max(0, POSE_SHARE.findIndex((s) => r < s)));
        const yaw = z.mingle
          ? hash(n, 10) * 6.283
          : z.face
          ? Math.atan2(z.face[0] - x, z.face[1] - zz)
          : Math.PI + Math.atan2(x * 0.45, zz + 14);
        place[pose].push(x, z.y + (z.rake ? Math.floor(pz - z.z0) * z.rake : 0), zz, yaw + (hash(n, 5) - 0.5) * 0.6);
        const vibe = crew
            ? (r < .4 ? 'photo' : r < .85 ? 'security' : 'light')
            : this.stage === 'cafe' && n % 13 === 0
            ? 'bar'
            : vibeAt(this.stage, n),
          outfitAtSpot = crew ? outfit(n, vibe) : suit(outfit(n, vibe), pose, n),
          c = outfitAtSpot.colors;
        // Pitch dark between looks: no lit screens.
        if (this.stage === 'works' && outfitAtSpot.hand !== 'none') outfitAtSpot.hand = 'none';
        // Clothes that have seen a few summers.
        if (this.stage === 'town' && !crew) this.fade(outfitAtSpot, n);
        if (pose === 3) {
          outfitAtSpot.hand = 'phone';
          c.hand = 0x26252b;
        }
        guests[pose].push({ pose, look: outfitAtSpot });
        const dance = z.mingle || crew
          ? 0
          : vibe === 'techno'
          ? 1
          : ['hard', 'bass', 'rave'].includes(vibe)
          ? 2
          : ['house', 'beach'].includes(vibe)
          ? 3
          : 0;
        look[pose].push(
          dance + hash(n, 6) * .99999,
          .9 + .17 * hash(n, 7),
          pack(c.top) + 4096 * pack(c.bottom),
          pack(c.skin) + 4096 * pack(c.hair || c.skin),
        );
        this.count++;
      }
    }
    this.rect.set(b[0] - 1, b[1] - 1, b[2] + 1, b[3] + 1);
    this.slope.set(zones[0]?.y ?? 0, zones[0]?.rake ?? 0, zones[0]?.z0 ?? 0);
    this.people = [];
    if (this.count > 0 && this.count <= 500) {
      // Coarse single-draw-call crowd used only in the 1/3-res blurred floor reflection.
      let totalV = 0, totalI = 0;
      for (let i = 0; i < place.length; i++) {
        const n = place[i].length / 4;
        if (!n) continue;
        const g = shapes[i][2];
        totalV += n * g.getAttribute('position').count;
        totalI += n * g.index!.count;
      }
      const pos = new Float32Array(totalV * 3), norm = new Float32Array(totalV * 3), info = new Float32Array(totalV * 2);
      const pl = new Float32Array(totalV * 4), lk = new Float32Array(totalV * 4);
      const idx = totalV > 65535 ? new Uint32Array(totalI) : new Uint16Array(totalI);
      let vOff = 0, iOff = 0;
      for (let i = 0; i < place.length; i++) {
        const pArr = place[i], lArr = look[i], n = pArr.length / 4;
        if (!n) continue;
        const g = shapes[i][2];
        const gPos = g.getAttribute('position').array as Float32Array;
        const gNorm = g.getAttribute('normal').array as Float32Array;
        const gInfo = g.getAttribute('aInfo').array as Float32Array;
        const gIdx = g.index!.array, gv = g.getAttribute('position').count, gi = gIdx.length;
        for (let j = 0; j < n; j++) {
          const p4 = j * 4, px = pArr[p4], py = pArr[p4 + 1], pz = pArr[p4 + 2], pw = pArr[p4 + 3];
          const ls = lArr[p4], lh = lArr[p4 + 1], lsh = lArr[p4 + 2], lsk = lArr[p4 + 3];
          pos.set(gPos, vOff * 3); norm.set(gNorm, vOff * 3); info.set(gInfo, vOff * 2);
          for (let v = 0, o = vOff * 4; v < gv; v++, o += 4) {
            pl[o] = px; pl[o + 1] = py; pl[o + 2] = pz; pl[o + 3] = pw;
            lk[o] = ls; lk[o + 1] = lh; lk[o + 2] = lsh; lk[o + 3] = lsk;
          }
          for (let k = 0; k < gi; k++) idx[iOff + k] = gIdx[k] + vOff;
          vOff += gv; iOff += gi;
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
      geo.setAttribute('aInfo', new THREE.BufferAttribute(info, 2));
      geo.setAttribute('iPlace', new THREE.BufferAttribute(pl, 4));
      geo.setAttribute('iLook', new THREE.BufferAttribute(lk, 4));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      const m = new THREE.Mesh(geo, this.material);
      m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = -1; m.visible = false;
      this.group.add(m);
      this.mergedRefl = m;
    }
    this.shadeMesh = null;
    if (this.sunny && this.count) {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 2, 1, 0, 3, 2]); g.setAttribute('iPlace', new THREE.InstancedBufferAttribute(new Float32Array(place.flat()), 4)); g.instanceCount = this.count;
      const m = new THREE.Mesh(g, (this.shade ??= new THREE.ShaderMaterial({ uniforms: this.material.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: 'attribute vec4 iPlace; uniform vec3 uSunDir; varying vec2 vP; void main() { vP = position.xy; vec2 a = -uSunDir.xz / uSunDir.y, d = normalize(a), s = vec2(-d.y, d.x); vec2 p = iPlace.xz - d * 0.2 + a * 1.65 * position.y + s * position.x * 0.3; gl_Position = projectionMatrix * viewMatrix * vec4(p.x, iPlace.y + 0.02, p.y, 1.0); }',
        fragmentShader: 'uniform vec3 uSunCol; varying vec2 vP; void main() { float w = mix(0.62, 0.95, smoothstep(0.1, 0.5, vP.y)) * (1.0 - 0.6 * smoothstep(0.78, 0.86, vP.y)); gl_FragColor = vec4(0.05, 0.03, 0.06, 0.42 * min(1.0, uSunCol.r * 0.3) * (1.0 - smoothstep(w * 0.55, w, abs(vP.x))) * smoothstep(0.0, 0.08, vP.y) * smoothstep(1.0, 0.9, vP.y)); }' })));
      m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = 10; this.instGroup.add(m); this.shadeMesh = m;
    }
    place.forEach((p, i) => {
      if (!p.length) return;
      const meshes: THREE.Mesh[] = [];
      const make = (g: THREE.BufferGeometry) => {
        const ig = new THREE.InstancedBufferGeometry();
        ig.index = g.index;
        for (const k of ['position', 'normal', 'aInfo']) ig.setAttribute(k, g.getAttribute(k));
        for (const k of ['iPlace', 'iLook']) ig.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(p.length), 4));
        const m = new THREE.Mesh(ig, this.material);
        m.frustumCulled = false;
        m.matrixAutoUpdate = false;
        m.renderOrder = -1;
        this.instGroup.add(m);
        meshes.push(m);
        return ig;
      };
      this.people.push({ guests: guests[i], place: new Float32Array(p), look: new Float32Array(look[i]), levels: shapes[i].map(make), meshes });
    });
    this.sortedAt.set(1e9, 0, 0);
    this.shapesNow = shapes;
    if (this.folk) this.stroll(this.folk);
  }
  private shapesNow: THREE.BufferGeometry[][] = [];
  private folk: Folk | null = null;
  /** Where everybody stands, for those who have to walk round them. */
  get standing(): [number, number][] { return this.people.flatMap((p) => p.guests.map((_, i): [number, number] => [p.place[i * 4], p.place[i * 4 + 2]])); }
  /** Lets people walk about. They are dressed like everybody else here. */
  stroll(folk: Folk | null) {
    this.folk = folk; if (this.walking) { this.instGroup.remove(this.walking.group); this.group.remove(this.walking.mirror); this.walking = null; } if (!folk?.people.length) return;
    const n = folk.people.length, looks = new Float32Array(n * 4), group = new THREE.Group(), mirror = new THREE.Group(); mirror.visible = false; this.instGroup.add(group); this.group.add(mirror);
    const guests = folk.people.map((p, i): Guest => {
      const id = 7000 + i, pose = CALM[Math.floor(hash(id, 4) * CALM.length)], look = suit(outfit(id, vibeAt(this.stage, id)), pose, id), c = look.colors; look.hand = 'none'; if (this.stage === 'town') this.fade(look, id);
      looks.set([p.seed * .99999, p.height, pack(c.top) + 4096 * pack(c.bottom), pack(c.skin) + 4096 * pack(c.hair || c.skin)], i * 4); return { pose, look };
    });
    const groups = CALM.flatMap((pose) => {
      const ids = guests.flatMap((g, i) => (g.pose === pose ? [i] : [])); if (!ids.length) return [];
      const meshes: THREE.Mesh[] = [], levels = [...this.shapesNow[pose], this.shapesNow[pose][2]].map((g, lv) => {
        const ig = new THREE.InstancedBufferGeometry(); ig.index = g.index; for (const k of ['position', 'normal', 'aInfo']) ig.setAttribute(k, g.getAttribute(k));
        for (const [k, size] of [['iPlace', 4], ['iLook', 4], ['iStep', 2]] as const) ig.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(ids.length * size), size).setUsage(THREE.DynamicDrawUsage));
        const m = new THREE.Mesh(ig, this.strideMaterial); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = -1; (lv === 4 ? mirror : group).add(m); meshes.push(m); return ig;
      });
      return [{ ids, levels, meshes }];
    });
    let shade: THREE.InstancedBufferGeometry | null = null;
    if (this.shadeMesh) { const old = this.shadeMesh.geometry; shade = new THREE.InstancedBufferGeometry(); shade.setAttribute('position', old.getAttribute('position')); shade.setIndex(old.index); shade.setAttribute('iPlace', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage)); shade.instanceCount = n; const m = new THREE.Mesh(shade, this.shade!); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = 10; this.shadeMesh.add(m); }
    this.walking = { folk, guests, looks, groups, group, mirror, shade };
  }
  /** Moves those who walk, and shares them out over the levels of detail. */
  private strollers(dt: number, cam: THREE.Vector3, dir: THREE.Vector3) {
    const w = this.walking!, all = w.folk.people; w.folk.update(dt, this.you); this.near.length = 0;
    const far = all.map((p) => Math.hypot(p.x - cam.x, p.z - cam.z)), up = Math.abs(dir.y) > .6, fl = Math.hypot(dir.x, dir.z) || 1, seen = (p: Stroller, d: number) => this.all || up || d < 2.5 || ((p.x - cam.x) * dir.x + (p.z - cam.z) * dir.z) / fl > d * .3;
    const order = all.map((_, i) => i).filter((i) => far[i] < ROOMY && Math.abs(cam.y - 1.2 - all[i].y) < 4 && seen(all[i], far[i])).sort((a, b) => far[a] - far[b]).slice(0, STROLLERS), alone = new Set<number>();
    for (const m of [this.close, this.finest]) for (const g of w.guests) { const c = m.get(g); if (c) c.mesh.visible = false; }
    if (ready()) for (const i of order) {
      const p = all[i], g = w.guests[i], fine = far[i] < FINE, best = (fine && this.finest.get(g)) || this.close.get(g) || this.finest.get(g);
      if (!best || (fine && !this.finest.has(g))) this.near.push({ guest: g, dist: far[i], fine, place: new Float32Array([p.x, p.y, p.z, p.yaw]), look: w.looks.slice(i * 4, i * 4 + 4) });
      if (!best) continue;
      best.place.set([p.x, p.y, p.z, p.yaw]); best.mesh.geometry.getAttribute('iPlace').needsUpdate = true; best.mesh.geometry.boundingSphere!.center.set(p.x, p.y + 1.1, p.z); best.mesh.visible = far[i] > .3; alone.add(i);
      const m = Object.assign(this.motion, still()), a = p.amount, t = this.then; m.phase = even(p.phase); m.amount = a; m.look = p.look; m.loose = .1 + .03 * a; m.lean = .025 * a; m.nod = .03;
      const idle = 1 - a; m.shift = (.016 * Math.sin(t * .6 + p.seed * 40) * idle) + .012 * a * Math.cos(p.phase); m.drop = .005; m.twist = .03 * Math.sin(t * .4 + p.seed * 9) * idle; 
      // Friends who have stopped somewhere talk too.
      const o = p.friend ?? p.mate; if (o && a < .15) { const mine = Math.floor(t / 4.2 + (p.mate ?? p).seed * 9) % 2 === (p.mate ? 1 : 0); best.say += ((mine ? 1 : 0) - best.say) * (1 - Math.exp(-dt * 3.2)); } else best.say *= Math.exp(-dt * 5);
      gesture(m, best.say * (1 - a), t, p.seed); solve(best.actor, m, best.matrices);
    }
    for (const g of w.groups) {
      const n = g.levels.map(() => 0), put = (lv: number, i: number) => { const p = all[i], l = g.levels[lv], k = n[lv]++; (l.getAttribute('iPlace').array as Float32Array).set([p.x, p.y, p.z, p.yaw], k * 4); (l.getAttribute('iLook').array as Float32Array).set(w.looks.subarray(i * 4, i * 4 + 4), k * 4); (l.getAttribute('iStep').array as Float32Array).set([even(p.phase), p.amount], k * 2); };
      for (const i of g.ids) { put(4, i); if (!alone.has(i) && seen(all[i], far[i])) put(DETAIL.findIndex((q) => far[i] < q.to), i); }
      g.levels.forEach((l, i) => { l.instanceCount = n[i]; g.meshes[i].visible = n[i] > 0; if (n[i]) for (const k of ['iPlace', 'iLook', 'iStep']) l.getAttribute(k).needsUpdate = true; });
    }
    if (w.shade) { const a = w.shade.getAttribute('iPlace'); all.forEach((p, i) => (a.array as Float32Array).set([p.x, p.y, p.z, p.yaw], i * 4)); a.needsUpdate = true; }
  }
  /** One speaks, with their hands; the others look at them and nod. Every few seconds the word goes round. Returns where the head turns. */
  private converse(m: Motion, c: Close, t: Talk, time: number, dt: number, glance: number) {
    const at = (x: number, z: number) => { const a = Math.atan2(x - c.place[0], z - c.place[2]) - c.place[3]; return Math.max(-1, Math.min(1, a - 2 * Math.PI * Math.round(a / (2 * Math.PI)))); };
    let speaks = false, to = 0;
    if (t.staff) {
      // Somebody at the counter gets served: a look, a word, busy hands. Otherwise they look out over the square.
      let best = 2.6, q: Stroller | null = null; for (const p of this.walking?.folk.people ?? []) { const d = Math.hypot(p.x - c.place[0], p.z - c.place[2]); if (p.v < .3 && d < best) { best = d; q = p; } }
      speaks = !!q; to = q ? at(q.x, q.z) : .7 * Math.sin(time * .23 + t.seed * 9);
    } else {
      const turn = Math.floor(time / 4.6 + t.seed * 9), who = Math.floor(hash(turn, t.seed * 977) * t.at.length); speaks = who === t.me;
      const other = t.at[speaks ? (t.me + 1 + (Math.floor(time / 1.7 + t.seed * 5) % (t.at.length - 1))) % t.at.length : who]; to = at(other[0], other[1]);
    }
    c.say += ((speaks ? 1 : 0) - c.say) * (1 - Math.exp(-dt * 3.2)); gesture(m, c.say, time, c.seed);
    return glance || to;
  }
  /** Walkers waiting for their clothes. */
  private near: Wanted[] = [];

  /** Switches small-venue crowd to its coarse single-draw-call mesh for floor reflections. */
  setReflection(on: boolean) {
    if (!this.mergedRefl) return;
    this.instGroup.visible = !on;
    this.mergedRefl.visible = on;
    if (this.walking) this.walking.mirror.visible = on;
  }

  /** Picks a body detail by distance and drops people behind the camera. Redone when the view really changes. */
  updateDetail(cam: THREE.PerspectiveCamera) {
    const p0 = cam.position, d = cam.getWorldDirection(new THREE.Vector3());
    if (this.sortedAt.distanceToSquared(p0) < .36 && this.sortedDir.dot(d) > 0.998) return;
    this.sortedAt.copy(p0);
    this.sortedDir.copy(d);
    // Half the horizontal view plus a margin for what can change before the next sort.
    const half = Math.min(3, Math.atan(Math.tan((cam.fov * Math.PI) / 360) * cam.aspect) + 0.14),
      steep = Math.abs(d.y) > 0.6,
      fl = Math.hypot(d.x, d.z) || 1;
    const cosHalf = Math.cos(half), sinHalf = Math.sin(half);
    for (const l of [this.close, this.finest]) for (const m of l.values()) m.mesh.visible = false;
    this.queue.length = 0;
    // As many whole people as there is time for, nearest first.
    let reach = this.count <= 600 ? ROOMY : NEAR;
    if (reach > NEAR) { const all: number[] = []; for (const p of this.people) for (let i = 0; i < p.place.length; i += 4) { const x = p.place[i] - p0.x, z = p.place[i + 2] - p0.z, l = Math.hypot(x, z); if (l < reach && (x * d.x + z * d.z) / fl > cosHalf * l - 1.2) all.push(l); } if (all.length > MOST) reach = Math.max(NEAR, all.sort((a, b) => a - b)[MOST]); }
    for (const p of this.people) {
      const n = p.levels.map(() => 0);
      for (let i = 0; i < p.place.length; i += 4) {
        const x = p.place[i] - p0.x, z = p.place[i + 2] - p0.z, dist = Math.hypot(x, z);
        // Include the shoulder radius and movement before the next sort, even on a narrow phone.
        if (
          !this.all && !steep && dist > 1.15 &&
          (x * d.x + z * d.z) / fl < cosHalf * Math.sqrt(dist * dist - 1.15 * 1.15) - sinHalf * 1.15
        ) continue;
        // Only nearby guests get individual meshes. Keep these across camera turns.
        const height = p0.y - p.place[i + 1];
        // The shader hides everyone within .9 m. Allow .6 m of movement between sorts.
        if (!this.all && dist < .3) continue;
        if (ready() && height < (reach > NEAR ? 5 : 2.25) && height > -.5 && dist < reach + 1.6) {
          const guest = p.guests[i / 4], fine = dist < FINE && reach > NEAR || dist < 3, f = this.finest.get(guest), m = (fine && f) || this.close.get(guest) || f;
          if (!m || (fine && !f)) this.queue.push({ guest, dist, fine, place: p.place.slice(i, i + 4), look: p.look.slice(i, i + 4) });
          if (m && dist < reach) { m.mesh.visible = true; continue; }
        }
        const lv = DETAIL.findIndex((q) => dist < q.to), g = p.levels[lv], k = n[lv]++ * 4;
        for (let c = 0; c < 4; c++) { (g.getAttribute('iPlace').array as Float32Array)[k + c] = p.place[i + c]; (g.getAttribute('iLook').array as Float32Array)[k + c] = p.look[i + c]; }
      }
      p.levels.forEach((g, i) => { g.instanceCount = n[i]; p.meshes[i].visible = n[i] > 0; if (n[i] > 0) { g.getAttribute('iPlace').needsUpdate = true; g.getAttribute('iLook').needsUpdate = true; } });
    }
    for (const [l, most] of [[this.close, 110], [this.finest, 18]] as const) for (const [guest, m] of l) {
      if (l.size <= most) break;
      if (!m.mesh.visible) { this.instGroup.remove(m.mesh); m.mesh.geometry.dispose(); l.delete(guest); }
    }
    this.queue.sort((a, b) => b.dist - a.dist);
  }

  /** Dresses the next guests in line and moves everybody nearby. Called once a frame. */
  animate(time: number, beat: number, energy: number, cam?: THREE.PerspectiveCamera) {
    if (!this.real && distant() && this.last) this.build(...this.last);
    const dt = Math.min(.1, Math.max(0, time - this.then)); this.then = time;
    if (this.walking && cam) this.strollers(dt, cam.position, cam.getWorldDirection(new THREE.Vector3()));
    const until = performance.now() + 3;
    let met = false;
    while (this.queue.length || this.near.length) {
      const walks = this.near.length > 0, { guest, place, look, dist, fine } = (walks ? this.near.shift() : this.queue.pop())!, home = fine ? this.finest : this.close; if (home.has(guest)) continue;
      const e = embody(guest.look, CROWD_POSES[guest.pose], fine);
      if (!e) break;
      const ig = new THREE.InstancedBufferGeometry();
      ig.index = e.geometry.index;
      for (const k of ['position', 'normal', 'aInfo', 'aAlbedo', 'aSurface', 'aBone', 'aWeight']) ig.setAttribute(k, e.geometry.getAttribute(k));
      ig.setAttribute('iPlace', new THREE.InstancedBufferAttribute(place, 4));
      ig.setAttribute('iLook', new THREE.InstancedBufferAttribute(look, 4));
      ig.instanceCount = 1;
      // Whoever is out of view costs nothing.
      ig.boundingSphere = new THREE.Sphere(new THREE.Vector3(place[0], place[1] + 1.1, place[2]), 1.6);
      const m = new THREE.Mesh(ig, this.closeMaterial);
      m.matrixAutoUpdate = false;
      m.visible = false;
      m.onBeforeRender = () => { this.closeMaterial.uniforms.uBones.value = e.matrices; this.closeMaterial.uniformsNeedUpdate = true; };
      this.instGroup.add(m);
      home.set(guest, { mesh: m, actor: e.actor, matrices: e.matrices, seed: look[0] % 1, dance: walks ? -1 : Math.floor(look[0]), place, look: 0, talk: guest.talk, say: 0 });
      met ||= !walks && dist < ROOMY;
      if (performance.now() > until) break;
    }
    if (met) this.sortedAt.set(1e9, 0, 0);
    for (const l of [this.close, this.finest]) for (const c of l.values()) if (c.mesh.visible && c.dance >= 0) {
      const m = dance(this.motion, c.dance, c.seed, time, beat, energy); m.phase = m.amount = 0;
      // Somebody who comes close gets looked at, now and then.
      let to = 0; if (this.you) { const x = this.you.x - c.place[0], z = this.you.z - c.place[2], a = Math.atan2(x, z) - c.place[3], b = a - 2 * Math.PI * Math.round(a / (2 * Math.PI)); if (x * x + z * z < 20 && Math.abs(b) < 1.6 && Math.sin(time * .7 + c.seed * 40) > (c.talk ? .45 : -.3)) to = Math.max(-1.05, Math.min(1.05, b)); }
      if (c.talk) to = this.converse(m, c, c.talk, time, dt, to);
      c.look += (to - c.look) * (1 - Math.exp(-dt * 4)); m.look = c.look; solve(c.actor, m, c.matrices);
    }
  }
}

const fract = (x: number) => x - Math.floor(x), ramp = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** The same steps as the shader gives to people further back, but with knees, hips and shoulders. */
export function dance(m: Motion, style: number, s: number, time: number, beat: number, e: number) {
  const own = 0.75 + 0.5 * fract(s * 7.3), b = beat + (fract(s * 3.7) - 0.5) * 0.22, lively = Math.min(1, e * own);
  let hop = Math.abs(Math.sin(Math.PI * b)), jump = ramp(0.35, 0.9, e * own) * (fract(s * 5.1) >= 0.35 ? 1 : 0), sway = Math.sin(time * (0.7 + 0.5 * s) + s * 40);
  if (style === 1) { sway = e > 0.02 ? Math.sin(b * Math.PI + s) * 1.5 : sway; hop *= 0.62; }
  if (style === 2) { hop *= hop; jump = Math.max(jump, 0.48 * e); }
  if (style === 3) { sway += 1.6 * Math.sin(b * Math.PI / 2 + s) * Math.min(1, e * 4); jump *= 0.25; }
  const down = (1 - hop) * (1 - hop), arms = Math.sin(Math.PI * b + s * 6);
  m.rise = hop * 0.24 * jump;
  m.drop = 0.006 + down * (0.008 + 0.062 * lively);
  m.shift = sway * (0.014 + 0.022 * lively);
  m.twist = sway * 0.05 + arms * 0.07 * lively;
  m.lean = 0.02 + 0.07 * lively * (0.5 + down);
  m.nod = 0.03 + down * 0.16 * lively;
  m.loose = 0.14 + lively * (0.55 + 0.35 * fract(s * 11.3)) + 0.12 * down * lively;
  m.swing = arms * 0.2 * lively;
  m.up = ramp(0.12, 0.42, e * own + 0.12 * sway);
  m.pump = (0.05 + 0.1 * m.up) * arms;
  return m;
}
/** Hands that go with words, each to a rhythm of its own, and a head that nods along. Those who listen only nod now and then. */
function gesture(m: Motion, say: number, time: number, s: number) {
  const t = time * (1 + .35 * s) + s * 60, beat = (k: number, o: number) => Math.max(0, Math.sin(t * k + o)) ** 2;
  m.left = say * (.35 + .75 * beat(1.9, 0) * (.6 + .4 * Math.sin(t * .5))) * (Math.sin(t * .37) > -.4 ? 1 : .15); m.right = say * (.3 + .9 * beat(1.55, 2)) * (Math.sin(t * .29 + 2) > -.5 ? 1 : .15); m.open = .25 + .3 * Math.sin(t * .8);
  m.nod += say * .07 * Math.sin(t * 3.1) + (1 - say) * .13 * beat(3.6, 0) * (Math.sin(t * .45) > .55 ? 1 : 0); m.lean += .05 * say * (.5 + .5 * Math.sin(t * 1.15)); m.twist += .11 * say * Math.sin(t * .9) + .035 * (1 - say) * Math.sin(t * .31);
  // Weight goes from one leg to the other, and rests there for a while.
  const rest = Math.sin(t * .42 + s * 9); m.shift += .032 * Math.sign(rest) * Math.min(1, Math.abs(rest) * 2.2) * (1 - m.amount); m.drop += .004 * Math.abs(rest);
}
/** What the figure of each pose wears, seen from a distance: a guest walking up to you must not change clothes. */
const SUITS: Partial<Record<Slot, string>>[] = [
  { body: 'm', hair: 'crop', hat: 'none' }, { body: 'm', hair: 'crop', hat: 'none', bottom: 'shorts' }, { body: 'f', hair: 'bob', hat: 'none' }, { body: 'f', hair: 'waves', hat: 'none' }, { body: 'm', hair: 'curls', hat: 'none' }, { body: 'f', hair: 'waves', hat: 'none' },
  { body: 'm', hair: 'none', hat: 'cap', bottom: 'shorts' }, { body: 'f', hair: 'curls', hat: 'none' }, { body: 'f', hair: 'bun', hat: 'none' }, { body: 'm', hair: 'none', hat: 'bucket' }, { body: 'm', hair: 'none', hat: 'cap' }, { body: 'f', hair: 'curls', hat: 'none', bottom: 'wrap' },
];
const LONG = ['jeans', 'cargo', 'jog', 'linenPants'], BODIES = { m: ['regular', 'broad', 'round'], f: ['slim', 'curve'] };
export function suit(l: Look, pose: number, n: number): Look {
  const w = SUITS[pose], pick = (k: Slot, id: string) => {
    const p = parts[k].find((x) => x.id === id)!;
    if (l[k] === id) return;
    // Whatever cannot be worn together goes.
    for (const o of slots) if (o !== k && !compatible({ ...l, [k]: id }, o, item(l, o))) l = change(l, o, parts[o][0]);
    l = change(l, k, p);
  };
  const bodies = BODIES[w.body as 'm' | 'f'];
  if (!bodies.includes(l.body)) pick('body', bodies[Math.floor(hash(n, 171) * bodies.length)]);
  if (w.body === 'f') pick('beard', 'none');
  pick('hat', w.hat!);
  pick('hair', w.hair === 'waves' && hash(n, 172) < 0.4 ? 'braids' : w.hair === 'none' && hash(n, 173) < 0.6 ? 'crop' : w.hair!);
  if (w.bottom) pick('bottom', w.bottom); else if (!LONG.includes(l.bottom)) pick('bottom', LONG[Math.floor(hash(n, 174) * LONG.length)]);
  if (l.hat !== 'none' && item(l, 'hat').colors.includes(l.colors.top)) l.colors.hat = l.colors.top;
  return l;
}
