/**
 * The audience. Lighting is computed once per frame into a small top-down map at head height, so
 * thousands of people cost two texture reads each instead of a light loop per vertex.
 */
import * as THREE from 'three';
import { character } from './character';
import { outfit, vibeAt, type Look } from '../core/wardrobe';
import type { StageId } from '../core/types';
import { hash } from '../core/math';
import { FULLSCREEN_VERT, LIGHTS_GLSL } from './glsl';
import type { Uniforms } from './lit';
import { CROWD_POSES, personGeometry } from './people';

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
}
const MAP = 160;
/** Body detail: mesh cell size, and the distance up to which it is used. */
const DETAIL = [{ cell: 0.062, to: 6 }, { cell: 0.102, to: 19 }, { cell: 0.15, to: 1e9 }];

const MAP_FRAG = /* glsl */ `
${LIGHTS_GLSL}
varying vec2 vUv;
uniform vec4 uMapRect;
uniform vec2 uMapY; // height at the front, rake
layout(location = 1) out highp vec4 oDir;
void main() {
  vec3 P = vec3(mix(uMapRect.xy, uMapRect.zw, vUv), 0.0).xzy;
  P.y = 1.62 + uMapY.x + max(P.z - uMapRect.y, 0.0) * uMapY.y;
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
#ifdef CLOSE
attribute vec3 aAlbedo;
#endif
vec3 unpackColor(float c) {
  vec3 rgb = mod(floor(c / vec3(256.,16.,1.)),16.) / 15.;
  return rgb*rgb;
}
void main() {
  // Nobody stands right in front of a raised camera; on foot you may come closer.
  if (distance(iPlace.xz, cameraPosition.xz) < (cameraPosition.y - iPlace.y > 2.2 ? 2.1 : 0.9)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 p = position, n = normal;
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
  int part = int(aInfo.x + 0.5);
  #ifdef CLOSE
    vCol = aAlbedo;
  #else
    float code = part == 0 ? iLook.w : part == 1 ? iLook.z : part == 2 ? iLook.z / 4096. : iLook.w / 4096.;
    vCol = part == 4 ? vec3(0.01) : unpackColor(code);
  #endif
  vPhone = part == 4 ? 1.0 : 0.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
const FRAG = /* glsl */ `
varying vec3 vN, vCol, vLight, vDir, vW;
varying float vPhone, vOpen;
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
  gl_FragColor = vec4(c, 1.0);
}`;

/** Running total of how common each pose is, in the order of CROWD_POSES. */
/** Poses with both arms down, for people who are just standing there. */
const CALM = [0, 5, 9, 10, 11];
const POSE_SHARE = [0.2, 0.34, 0.46, 0.52, 0.6, 0.7, 0.78, 0.87, 0.93, 1.01];

// Two RGB444 swatches fit exactly into a 24-bit float mantissa.
function pack(c: number) { return ((c >> 12) & 0xf00) | ((c >> 8) & 0xf0) | ((c >> 4) & 15); }
interface Guest { pose: number; look: Look }
export class Crowd {
  private closeMaterial: THREE.ShaderMaterial;
  private close = new Map<Guest, THREE.Mesh>();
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
  private shade: THREE.ShaderMaterial | null = null;
  private people: { guests: Guest[]; place: Float32Array; look: Float32Array; levels: THREE.InstancedBufferGeometry[]; meshes: THREE.Mesh[] }[] = [];
  private instGroup = new THREE.Group();
  private mergedRefl: THREE.Mesh | null = null;
  private sortedAt = new THREE.Vector3(1e9, 0, 0);
  private sortedDir = new THREE.Vector3();
  private rect = new THREE.Vector4(-40, 0, 40, 80);
  private slope = new THREE.Vector2();
  private static shapes: THREE.BufferGeometry[][] | null = null;

  constructor(shared: Uniforms) {
    this.mapMaterial = new THREE.ShaderMaterial({ uniforms: { ...shared, uMapRect: { value: this.rect }, uMapY: { value: this.slope } }, glslVersion: THREE.GLSL3, vertexShader: FULLSCREEN_VERT.replace('varying', 'out'), fragmentShader: MAP_FRAG.replace(/varying/g, 'in').replace('gl_FragColor', 'oLight').replace('layout(location = 1)', 'layout(location = 0) out highp vec4 oLight;\nlayout(location = 1)'), depthTest: false, depthWrite: false });
    const u = { ...shared, uMapRect: { value: this.rect }, uCrowdLight: { value: this.mapTarget.textures[0] }, uCrowdDir: { value: this.mapTarget.textures[1] } };
    this.closeMaterial = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, defines: { CLOSE: 1 } });
    this.material = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG });
  }

  /** Fills the zones, skipping any spot for which `blocked` is true. */
  build(zones: CrowdZone[], blocked: (x: number, z: number, y: number) => boolean) {
    this.mergedRefl?.geometry.dispose();
    this.mergedRefl = null;
    for (const p of this.people) for (const g of p.levels) g.dispose();
    for (const m of this.close.values()) m.geometry.dispose();
    this.close.clear();
    this.shadeMesh?.geometry.dispose();
    this.instGroup.clear();
    this.group.clear();
    this.instGroup.matrixAutoUpdate = false;
    this.group.add(this.instGroup);
    const shapes = (Crowd.shapes ??= CROWD_POSES.map((p) => DETAIL.map((d) => personGeometry(p, d.cell))));
    const guests: Guest[][] = shapes.map(() => []);
    const place: number[][] = shapes.map(() => []), look: number[][] = shapes.map(() => []);
    this.count = 0;
    let n = 0;
    const b = [1e9, 1e9, -1e9, -1e9];
    for (const z of zones) {
      b[0] = Math.min(b[0], z.x0); b[1] = Math.min(b[1], z.z0); b[2] = Math.max(b[2], z.x1); b[3] = Math.max(b[3], z.z1);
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
        const r = hash(n, 4), pose = crew ? 0 : z.mingle ? CALM[Math.floor(r * CALM.length)] : Math.max(0, POSE_SHARE.findIndex((s) => r < s));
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
          outfitAtSpot = outfit(n, vibe),
          c = outfitAtSpot.colors;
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
    this.slope.set(zones[0]?.y ?? 0, zones[0]?.rake ?? 0);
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
  }

  /** Switches small-venue crowd to its coarse single-draw-call mesh for floor reflections. */
  setReflection(on: boolean) {
    if (!this.mergedRefl) return;
    this.instGroup.visible = !on;
    this.mergedRefl.visible = on;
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
    for (const m of this.close.values()) m.visible = false;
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
        if (height < 2.25 && height > -.5 && dist < 4.2) {
          const guest = p.guests[i / 4];
          let m = this.close.get(guest);
          if (!m) {
            const g = character(guest.look, CROWD_POSES[guest.pose], false);
            const ig = new THREE.InstancedBufferGeometry();
            ig.index = g.index;
            for (const k of ['position', 'normal', 'aInfo', 'aAlbedo']) ig.setAttribute(k, g.getAttribute(k));
            ig.setAttribute('iPlace', new THREE.InstancedBufferAttribute(p.place.slice(i, i + 4), 4));
            ig.setAttribute('iLook', new THREE.InstancedBufferAttribute(p.look.slice(i, i + 4), 4));
            ig.instanceCount = 1;
            m = new THREE.Mesh(ig, this.closeMaterial);
            m.frustumCulled = false;
            m.matrixAutoUpdate = false;
            this.instGroup.add(m);
            this.close.set(guest, m);
          }
          m.visible = true;
          continue;
        }
        const lv = DETAIL.findIndex((q) => dist < q.to), g = p.levels[lv], k = n[lv]++ * 4;
        for (let c = 0; c < 4; c++) { (g.getAttribute('iPlace').array as Float32Array)[k + c] = p.place[i + c]; (g.getAttribute('iLook').array as Float32Array)[k + c] = p.look[i + c]; }
      }
      p.levels.forEach((g, i) => { g.instanceCount = n[i]; p.meshes[i].visible = n[i] > 0; if (n[i] > 0) { g.getAttribute('iPlace').needsUpdate = true; g.getAttribute('iLook').needsUpdate = true; } });
    }
    for (const [guest, m] of this.close) {
      if (this.close.size <= 96) break;
      if (!m.visible) {
        this.instGroup.remove(m);
        m.geometry.dispose();
        this.close.delete(guest);
      }
    }
  }
}
