/**
 * Nine thousand metal birds on thin lines that together make one bird, 190 m from wing tip to wing tip.
 * Every bird has its own place, speed and light, kept in small pictures that the graphics chip redraws each
 * frame, so the whole flock costs a handful of draws. Around it: black sand, a heavy sea and an organ of basalt.
 */
import * as THREE from 'three';
import { TAU, clamp, hash, hexToLinear, lerp, smooth } from '../core/math';
import { AMBIENCES } from '../core/palettes';
import { KEY_ROWS } from '../core/keymap';
import type { RGB, Vec3 } from '../core/types';
import { FULLSCREEN_VERT, LIGHTS_GLSL, SKY_GLSL } from './glsl';
import type { Uniforms } from './lit';
import type { Lamp, VenueScene } from './springs';

/** Hexagonal column of basalt: foot, radius, height, turn. */
export interface Column { x: number; z: number; r: number; y: number; h: number; turn: number }
/** Tube of light between two columns; `u` runs from -1 to 1 across the organ. */
export interface Pipe { x: number; z: number; y: number; h: number; u: number; row: number }
export interface Bando {
  organ: Column[]; pipes: Pipe[];
  /** Floor lamps that paint the flock. */
  floods: { p: Vec3; side: number }[];
  /** Lines of the cable net that are not worth a tube. */
  net: [Vec3, Vec3][];
  /** Where the tide stops, in metres of x. */
  shore: number;
}

/** The net sags towards the middle. The same numbers are used on the graphics chip below. */
export const NET = { top: 111, sag: 13, x: 104, z: 166, cz: 30 };
export const netAt = (x: number, z: number) => NET.top - NET.sag * Math.max(0, 1 - Math.hypot(x / NET.x, (z - NET.cz) / NET.z) ** 2);
const NET_GLSL = `float netAt(vec2 p) { vec2 q = vec2(p.x / ${NET.x.toFixed(1)}, (p.y - ${NET.cz.toFixed(1)}) / ${NET.z.toFixed(1)}); return ${NET.top.toFixed(1)} - ${NET.sag.toFixed(1)} * max(0.0, 1.0 - dot(q, q)); }`;

const COLS = 96, COUNT = 9000, ROWS = Math.ceil(COUNT / COLS), FLOODS = 8;

/** The great bird in its own metres: x across the wings, n out of its back, b from head to tail; the rest circles over the organ. */
function homes() {
  const a = new Float32Array(COLS * ROWS * 4), c = new Float32Array(COLS * ROWS * 4), tones = new Float32Array(COLS * ROWS);
  /** Shoulder, wrist and hand. */
  const arm = (w: number): [number, number] => [4 + 57 * w, 1 - 17 * Math.sin(w * 2.35) + 5 * w];
  for (let i = 0; i < COUNT; i++) {
    let s = 0; const r = () => hash(i, ++s), g = () => (r() + r() + r()) / 1.5 - 1, k = r();
    let x = 0, n = 0, b = 0, tone = 1, kind = 0;
    if (k < 0.66) {
      // A wing: an arm, and feathers that leave it straight back near the body and fan out towards the tip.
      const side = r() < 0.5 ? -1 : 1, F = 21, long = r() < 0.7;
      if (long) {
        const f = Math.floor(r() ** 0.85 * F), w = f / (F - 1), t = 0.12 + 0.88 * r() ** 0.8, turn = 1.36 * smooth(0.2, 1, w) ** 1.25, L = 25 + 14 * Math.sin(w * 2.4) - 4 * w, wide = 1.45 * (1 - 0.55 * t * t);
        const [ax, ab] = arm(w), along = t * L, across = g() * wide; x = ax + Math.sin(turn) * along + Math.cos(turn) * across; b = ab + Math.cos(turn) * along - Math.sin(turn) * across; n = 7 * Math.sin(w * 2.3) - 5 * w * t + g() * 0.8 + (f % 2) * 1.3; tone = 0.5 + 0.5 * t - 0.22 * (f % 2);
      } else { const w = r(), t = r(), [ax, ab] = arm(w); x = ax + t * 5 * w; b = ab + t * (12 - 3 * w) - 1.5; n = 7 * Math.sin(w * 2.3) - 1.6 + g() * 1.6; tone = 1.05 - 0.45 * Math.abs(((t * 3) % 1) - 0.4); }
      x *= side;
    } else if (k < 0.8) {
      // Breast and neck, and a head that looks along the beach.
      const t = r(), w = r() * TAU, q = Math.sqrt(r());
      if (t < 0.7) { const v = t / 0.7, R = 7.4 * Math.sin(Math.PI * (0.2 + 0.72 * v)) ** 0.8; x = q * R * Math.cos(w); b = -9 + 33 * v; n = -2 + q * R * Math.sin(w) * 0.85; tone = 0.7 + 0.3 * Math.cos(v * 26); }
      else if (t < 0.86) { const v = (t - 0.7) / 0.16; x = 2.6 * Math.sin(v * 2.4) + q * (4 - 1.6 * v) * Math.cos(w); b = -9 - 14 * v; n = -2 + q * 2.6 * Math.sin(w); tone = 0.95; }
      else if (t < 0.955) { x = 2.2 + q * 3.7 * Math.cos(w); b = -25.5 + q * 3 * Math.sin(w); n = -2 + g() * 2; tone = 1.15; }
      else { const v = r(); x = 5.4 + 6.4 * v; b = -25.6 + 1.5 * v * v + (r() - 0.5) * 2 * (1 - v); n = -2 + g() * 0.5; tone = 1.5; }
    } else if (k < 0.92) {
      // Seven long tail feathers.
      const f = Math.floor(r() * 7) - 3, t = r() ** 0.85, L = 40 - 3.4 * Math.abs(f); x = f * (1 + 6.4 * t ** 1.4) + g() * (1.1 + 1.5 * smooth(0.7, 0.9, t) * smooth(1.02, 0.92, t)); b = 21 + t * L; n = -2 - 7 * t * t + g() * 0.7; tone = 0.55 + 0.6 * smooth(0.6, 0.9, t);
    } else { const t = r() ** 0.8; kind = 1; x = t; n = (r() < 0.5 ? 0 : Math.PI) + t * 5; b = (20 * (1 - t) + 7) * (1 + 0.3 * g()); tone = 0.8; }
    const u = kind ? (r() * 2 - 1) * 0.5 : x / 95; tones[i] = tone;
    a.set([x, n, b, kind], i * 4); c.set([u, r(), r(), r()], i * 4);
  }
  return { a, c, tones };
}

const FRAME = /* glsl */ `
uniform vec4 uBird;   // centre of the great bird, wing phase
uniform vec4 uBirdB;  // pitch, bank, wing amplitude, seconds
uniform vec4 uMove;   // vortex, cloud, turn of the vortex, energy
uniform vec4 uCall;   // birds on the sand before and after the last move, seconds since, how long the last ones wait
uniform vec4 uSite[2]; // where they sit: middle and half widths
uniform vec4 uNear;   // somebody on foot: x, z, and the foot of the vortex
vec3 headOf() { return vec3(0.0, sin(uBirdB.x), cos(uBirdB.x)); }
vec3 backOf() { return vec3(0.0, cos(uBirdB.x), -sin(uBirdB.x)); }
`;

const SIM = /* glsl */ `
${LIGHTS_GLSL}
${FRAME}
${NET_GLSL}
layout(location = 1) out highp vec4 oVel; layout(location = 2) out highp vec4 oLit; layout(location = 3) out highp vec4 oDir;
uniform sampler2D uPos, uVel, uHome, uSeed; uniform float uDt, uFresh; uniform vec4 uHit[4]; uniform vec4 uHitAt[4]; uniform vec4 uGlint;
uniform vec4 uFlood[${FLOODS}]; uniform vec3 uFloodColor[${FLOODS}];
vec3 great(vec3 h, float u) {
  float a = abs(u), ph = uBird.w - a * 1.15, amp = uBirdB.z, x = h.x * (1.0 - 0.1 * amp * a), n = h.y + amp * pow(a, 1.3) * 34.0 * sin(ph), cb = cos(uBirdB.y), sb = sin(uBirdB.y);
  vec2 q = vec2(cb * x - sb * n, sb * x + cb * n);
  return uBird.xyz + vec3(q.x, 0.0, 0.0) + backOf() * q.y - headOf() * h.z;
}
/** Seat number 'i' of 'n' on the sand: a sunflower, squeezed into the strip between the crowd and the sea. */
vec3 seat(float i, float n, vec4 at, vec4 s) {
  float a = i * 2.39996, r = sqrt((i + 0.5) / max(n, 1.0)) * step(1.5, n); vec2 q = at.xy + at.zw * r * vec2(cos(a), sin(a)) + (s.yz - 0.5) * 0.7 * step(1.5, n);
  for (int k = 0; k < 3; k++) { vec2 d = q - (k == 0 ? vec2(112.0, 40.0) : k == 1 ? vec2(110.0, -66.0) : vec2(108.0, 140.0)); float l = length(d); if (l < 8.5) q += d / max(l, 0.1) * (8.5 - l); }
  return vec3(q.x, 0.4, q.y);
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); vec4 pos = texelFetch(uPos, at, 0), vel = texelFetch(uVel, at, 0), h = texelFetch(uHome, at, 0), s = texelFetch(uSeed, at, 0); float t = uBirdB.w;
  // Where this bird belongs in each figure.
  vec3 want;
  if (h.w < 0.5) want = great(h.xyz, s.x);
  else { float a = h.y + t * (0.1 + 0.12 * (1.0 - h.x)); want = vec3(h.z * cos(a) * 1.5, 13.0 + 34.0 * h.x + 2.5 * sin(t * 0.4 + s.y * 6.28), -88.0 + 30.0 * h.x + h.z * sin(a) * 0.4); }
  float late = h.w > 0.5 ? 0.9 : 1.0 - abs(s.x);
  // The figure breaks up from the wing tips inwards, and comes together from the body outwards.
  float cloud = smoothstep(0.0, 1.0, uMove.y * 1.7 - 0.7 * late), spin = smoothstep(0.0, 1.0, uMove.x * 1.7 - 0.7 * late);
  if (cloud > 0.001) {
    float z = s.y * 2.0 - 1.0, w = s.z * 6.2832, r = pow(s.w, 0.4), c, q; vec3 p = r * vec3(sqrt(1.0 - z * z) * cos(w), z, sqrt(1.0 - z * z) * sin(w)); float a = t * 0.3 * (1.35 - 0.7 * r); c = cos(a); q = sin(a); p.xz = vec2(c * p.x - q * p.z, q * p.x + c * p.z);
    vec3 m = p * vec3(66.0, 19.0, 52.0) + vec3(sin(p.z * 3.1 + t * 0.8), 0.9 * sin(p.x * 4.0 + t) + 0.6 * sin(p.z * 5.0 - t * 0.7), sin(p.x * 3.0 + t * 0.6)) * vec3(22.0, 13.0, 20.0);
    want = mix(want, m + vec3(20.0 * sin(t * 0.27), 62.0 + 7.0 * sin(t * 0.37), 6.0 + 22.0 * sin(t * 0.19)), cloud);
  }
  if (spin > 0.001) { float y = s.y, R = 11.0 + 52.0 * pow(y, 1.35) + 9.0 * (s.z - 0.5), a = s.w * 6.2832 + uMove.z * 30.0 / R; vec2 eye = mix(uNear.zw, vec2(0.0, -14.0), pow(y, 0.7)); want = mix(want, vec3(eye.x + cos(a) * R + 6.0 * sin(y * 5.0 + t), 14.0 + 82.0 * y, eye.y + sin(a) * R + 6.0 * cos(y * 4.0 + t)), spin); }
  vec3 air = texture(uNoise, want * 0.011 + vec3(0.0, t * 0.02, 0.0)).rgb + texture(uNoise, want * 0.031 - vec3(t * 0.03)).rgb - 1.0; want += air * (2.6 + 5.0 * max(cloud, spin));
  // A hit on the keys is a wall of air that leaves the organ.
  for (int i = 0; i < 4; i++) if (uHit[i].w > 0.001) { vec3 d = want - uHitAt[i].xyz; float l = length(d), k = (l - uHit[i].x) / 13.0; want += d / l * uHit[i].w * 17.0 * exp(-k * k); }
  // Everything hangs from the net: never above it, beyond its edge, or down among the people.
  vec2 e = vec2(want.x / ${NET.x.toFixed(1)}, (want.z - ${NET.cz.toFixed(1)}) / ${NET.z.toFixed(1)}); float out_ = length(e) / 0.97; if (out_ > 1.0) { e /= out_; want.xz = vec2(e.x * ${NET.x.toFixed(1)}, e.y * ${NET.z.toFixed(1)} + ${NET.cz.toFixed(1)}); }
  want.y = clamp(want.y, 11.0, netAt(want.xz) - 2.5);
  // Some have come down to the sand. They go from seat to seat, and those nearest to your feet go first.
  float id = float(at.y * ${COLS} + at.x), down = 0.0;
  if (id < max(uCall.x, uCall.y)) {
    bool was = id < uCall.x, stays = id < uCall.y; vec3 A = was ? seat(id, uCall.x, uSite[0], s) : want, B = stays ? seat(id, uCall.y, uSite[1], s) : want;
    float wait = was ? min(distance(A.xz, uNear.xy) / 26.0, 5.0) + 0.5 * s.z : uCall.w * s.z, e = clamp((uCall.z - wait) / (was && stays ? 4.4 : was ? 3.2 : 6.5), 0.0, 1.0);
    want = mix(A, B, smoothstep(0.0, 1.0, e)); if (was && stays) want.y += (7.0 + 9.0 * s.w) * 4.0 * e * (1.0 - e);
    down = max(was ? 1.0 - smoothstep(0.0, 0.05, e) : 0.0, stays ? smoothstep(0.9, 1.0, e) : 0.0);
    vec2 d = want.xz - uNear.xy; float l = length(d); want.xz += d / max(l, 0.05) * max(0.0, 3.6 + 1.6 * s.y - l) * down; down *= smoothstep(3.0, 0.8, pos.y);
  }
  if (uFresh > 0.5) { pos = vec4(want, s.y * 6.2832); vel = vec4(0.0, 0.0, 0.0, 0.2); }
  else if (uDt > 0.0) {
    float k = mix(5.0, 11.0, s.z) * (1.0 + 0.7 * max(cloud, spin)), c = 1.75 * sqrt(k); vec3 v = vel.xyz + (want - pos.xyz) * k * uDt; v /= 1.0 + c * uDt; float l = length(v); if (l > 64.0) v *= 64.0 / l;
    float up = clamp(0.18 + 0.024 * l + 0.05 * max(v.y, 0.0), 0.0, 0.85); pos.xyz += v * uDt; pos.w = mod(pos.w + uDt * (1.6 + 1.2 * s.w + 0.28 * l), 6.2832); vel = vec4(v, mix(vel.w, up, min(1.0, uDt * 5.0)));
  }
  // Light is worked out once for a whole bird.
  vec3 P = pos.xyz, sum = vec3(0.0), dir = vec3(0.0), L, E; float shadow;
  for (int i = 0; i < ${FLOODS}; i++) { vec3 d = uFlood[i].xyz - P; float q = dot(d, d); E = uFloodColor[i] * 3400.0 / (q + 900.0); sum += E; dir += d * inversesqrt(q) * dot(E, vec3(0.333)); }
  for (int i = 0; i < uLightTotal; i++) if (spotAt(i, P, vec3(0.0), L, E, shadow)) { E = min(E * 9.0, vec3(9.0)); sum += E; dir += L * dot(E, vec3(0.333)); }
  for (int i = 0; i < uPointCount; i++) { E = pointAt(i, P, L); sum += E; dir += L * dot(E, vec3(0.333)); }
  // Those on the sand still shine with the great bird, which hangs over the beach like a lit cloud.
  if (id < max(uCall.x, uCall.y)) { vec3 d = normalize(vec3(P.x * 0.3, 60.0, -50.0) - P); E = (uFloodColor[0] + uFloodColor[3] + uFloodColor[6]) * mix(1.7, 0.62, smoothstep(1.0, 60.0, max(uCall.x, uCall.y))); sum += E; dir += d * dot(E, vec3(0.333)); }
  // Patterns that run through the flock: along the wings, up the body, or at random.
  float band = pow(0.5 + 0.5 * cos((abs(s.x) * 1.5 - uGlint.w) * 6.2832), 6.0), climb = pow(0.5 + 0.5 * cos((P.y * 0.012 - uGlint.w) * 6.2832), 6.0), spark = step(0.82, fract(s.w * 7.0 + floor(uGlint.w * 6.0) * 0.37 + s.y));
  float g = uGlint.x * band + uGlint.y * climb + uGlint.z * spark; sum *= 1.0 + 2.4 * g - 0.55 * max(uGlint.x, max(uGlint.y, uGlint.z)) * (1.0 - min(g, 1.0));
  gl_FragColor = pos; oVel = vel; oLit = vec4(sum, max(cloud, spin)); oDir = vec4(dir / (dot(sum, vec3(0.333)) + 1e-4), down);
}`;

const FETCH = /* glsl */ `
uniform highp sampler2D uPos, uVel, uLit, uDir, uSeed;
ivec2 cellOf(int i) { return ivec2(i % ${COLS}, i / ${COLS}); }`;
const BIRD_VERT = /* glsl */ `
${FETCH}
${FRAME}
attribute float iTone; varying vec3 vW, vLight, vDir; varying float vTone;
void main() {
  ivec2 c = cellOf(gl_InstanceID); vec4 P = texelFetch(uPos, c, 0), v = texelFetch(uVel, c, 0), lit = texelFetch(uLit, c, 0), s = texelFetch(uSeed, c, 0);
  float speed = length(v.xyz), fly = smoothstep(4.0, 17.0, speed);
  // At rest they all lie along the great bird; on the move each one looks where it goes.
  vec3 j = vec3(s.w - 0.5, s.y - 0.5, s.z - 0.5), f = normalize(mix(headOf() + j * 0.55, v.xyz / max(speed, 0.01) + j * 0.2, fly)), up = normalize(mix(backOf(), vec3(0.0, 1.0, 0.0), fly) + j.zxy * 0.6);
  // On the sand: into the wind, and with one eye on you.
  vec4 D = texelFetch(uDir, c, 0); if (D.w > 0.0) { vec2 to = uNear.xy - P.xz; float q = length(to); vec3 g = normalize(mix(vec3(0.8, 0.0, 0.5) + j * vec3(0.9, 0.0, 0.9), vec3(to.x, 0.0, to.y) / max(q, 0.1) + j * vec3(0.3, 0.0, 0.3), smoothstep(34.0, 14.0, q))); f = normalize(mix(f, g, D.w)); up = normalize(mix(up, vec3(0.0, 1.0, 0.0), D.w)); lit.a *= 1.0 - D.w; }
  float roll = lit.a * 0.95 * sin(dot(P.xyz, vec3(0.06, 0.02, 0.045)) - uBirdB.w * 2.6); vec3 r = normalize(cross(f, up)); up = cross(r, f); vec3 r2 = r * cos(roll) + up * sin(roll); up = up * cos(roll) - r * sin(roll);
  vec3 p = position; float a = abs(p.x); p.y += (0.75 * a + 0.3 * a * a) * sin(P.w - 0.5 * a) * v.w * (1.0 - D.w); if (D.w > 0.0) p = mix(p, vec3(sign(p.x) * (a > 1.0 ? 0.13 : a > 0.5 ? 0.3 : a), a > 1.0 ? -0.08 : a > 0.5 ? (position.z > 0.0 ? -0.3 : -0.12) : a > 0.05 ? -0.26 : position.z < -0.6 ? 0.44 : position.z < -0.1 ? 0.2 : 0.08 - 0.16 * position.z, a > 1.0 ? 1.05 : a > 0.5 ? position.z * 1.6 : position.z < -0.6 ? -0.66 : position.z), D.w); p *= 1.18 + 0.42 * s.y;
  vW = P.xyz + r2 * p.x + up * p.y - f * p.z; vLight = lit.rgb; vDir = D.xyz; vTone = mix(iTone * iTone, 0.8, lit.a) * (0.8 + 0.2 * s.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
const BIRD_FRAG = /* glsl */ `
varying vec3 vW, vLight, vDir; varying float vTone; uniform vec3 uSkyLight, uSunDir, uSunCol; uniform float uClipY;
void main() {
  if (vW.y < uClipY) discard;
  vec3 V = normalize(cameraPosition - vW), N = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(N, V) < 0.0) N = -N;
  // Brushed steel: a broad shine towards the lamp, the sky on top and the dark beach below.
  float dl = length(vDir); vec3 L = vDir / max(dl, 1e-3), R = reflect(-V, N); float nl = max(dot(N, L), 0.0), sp = max(dot(N, normalize(L + V)), 0.0); sp *= sp; sp *= sp; sp *= sp; sp *= sp;
  vec3 c = vLight * vTone * (0.03 + 0.31 * nl + 1.4 * sp * nl) * 0.72;
  c += uSkyLight * vTone * (0.04 + 0.42 * smoothstep(-0.15, 0.85, R.y)) + uSunCol * vTone * (0.1 * max(dot(N, uSunDir), 0.0) + 0.25 * pow(max(dot(R, uSunDir), 0.0), 14.0));
  gl_FragColor = vec4(c, 1.0);
}`;
const LINE_VERT = /* glsl */ `
${FETCH}
${NET_GLSL}
varying float vUp;
void main() { ivec2 c = cellOf(gl_InstanceID); vec4 P = texelFetch(uPos, c, 0); vec3 p = P.xyz; vUp = position.y; if (position.y > 0.5) { p.xz -= texelFetch(uVel, c, 0).xz * 0.12; vec2 e = vec2(p.x / ${NET.x.toFixed(1)}, (p.z - ${NET.cz.toFixed(1)}) / ${NET.z.toFixed(1)}); float l = length(e); if (l > 0.98) { e *= 0.98 / l; p.xz = vec2(e.x * ${NET.x.toFixed(1)}, e.y * ${NET.z.toFixed(1)} + ${NET.cz.toFixed(1)}); } p.y = netAt(p.xz); } gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;

const COMMON = /* glsl */ `
${LIGHTS_GLSL}
${SKY_GLSL}
uniform sampler2D uReflection; uniform mat4 uReflectMatrix; uniform float uPlain, uClipY; uniform vec3 uSunCol;
float n3(vec3 p) { return texture(uNoise, p).r; }
vec3 mirrored(vec3 P, vec3 R, vec2 bend, float blur) {
  vec4 q = uReflectMatrix * vec4(P, 1.0); vec2 st = q.xy / q.w * 0.5 + 0.5 + bend;
  return mix(skyAt(normalize(vec3(R.x, max(R.y, 0.004), R.z))), min(textureLod(uReflection, clamp(st, 0.004, 0.996), blur).rgb, vec3(4.0)), 1.0 - uPlain);
}
void rig(vec3 P, vec3 N, vec3 V, float gloss, out vec3 diff, out vec3 spec) {
  diff = vec3(0.0); spec = vec3(0.0); vec3 L, E; float slot;
  FOR_LIGHTS(P, if (spotAt(li, P, N, L, E, slot)) { float nl = max(dot(N, L), 0.0); diff += E * nl; spec += E * nl * pow(max(dot(N, normalize(L + V)), 0.0), gloss); })
  for (int i = 0; i < uPointCount; i++) { E = pointAt(i, P, L); float nl = max(dot(N, L), 0.0); diff += E * nl; spec += E * nl * pow(max(dot(N, normalize(L + V)), 0.0), gloss); }
}
uniform float uShore;
/** Metres out to sea; the edge wanders along the beach and the swash runs up and back. */
float seaAt(vec2 p) { return p.x - uShore - 13.0 * (n3(vec3(p.y * 0.011, 0.3, 0.2)) - 0.5) - 3.0 * (n3(vec3(p.y * 0.05, 0.7, 0.4)) - 0.5); }
float swash(vec2 p) { return 3.6 * sin(uTime * 0.42 + 9.0 * n3(vec3(p.y * 0.008, 0.1, 0.9))); }
`;
const SAND = /* glsl */ `
${COMMON}
varying vec3 vW;
void main() {
  vec3 V = cameraPosition - vW; float dist = length(V); V /= dist; float near = 1.0 / (1.0 + dist * 0.03), a = n3(vec3(vW.xz * 0.013, 0.2)), b = n3(vec3(vW.xz * 0.06, 0.5)), c = n3(vec3(vW.xz * 0.9, 0.7)), sea = seaAt(vW.xz) - swash(vW.xz);
  // Wet where the sea has just been, and in the hollows that thousands of feet have made.
  float wet = max(smoothstep(-26.0, -3.0, sea), smoothstep(0.54, 0.68, a * 0.6 + b * 0.45) * 0.85);
  vec2 w = (texture(uNoise, vec3(vW.xz * 0.35, 0.3)).rg - 0.5) * 0.5 + (texture(uNoise, vec3(vW.xz * 2.1, 0.8)).rg - 0.5) * 0.7 * near; vec3 N = normalize(vec3(w.x * mix(0.8, 0.05, wet), 1.0, w.y * mix(0.8, 0.05, wet))), diff, spec; rig(vW, N, V, mix(12.0, 200.0, wet), diff, spec);
  vec3 base = mix(vec3(0.052, 0.05, 0.052), vec3(0.02, 0.021, 0.024), wet) * (0.65 + 0.7 * c), R = reflect(-V, N); float fr = 0.04 + 0.8 * pow(1.0 - max(dot(N, V), 0.0), 4.2);
  vec3 col = base * (uSkyLight + uSunCol * max(dot(N, uSunDir), 0.0) + diff + uAmbient) * 0.3183 * 1.25 + spec * mix(0.02, 0.35, wet);
  if (wet > 0.02) col += mirrored(vW, R, w * vec2(0.01, 0.03), 1.0 + 2.0 * b) * fr * wet;
  // The last lace of foam, left on the sand.
  float lace = smoothstep(0.05, 0.0, abs(sea + 1.2 + 1.5 * c) * 0.12) * smoothstep(0.42, 0.6, n3(vec3(vW.xz * 0.5, 0.4))); col = mix(col, vec3(0.55) * (uSkyLight + diff + uSunCol * uSunDir.y) * 0.3183, lace * 0.6 * step(-9.0, sea));
  gl_FragColor = vec4(col, 1.0);
}`;
const SEA_VERT = /* glsl */ `
precision highp sampler3D; uniform sampler3D uNoise; uniform float uTime, uShore; varying vec3 vW; varying vec2 vSwell;
float n3(vec3 p) { return texture(uNoise, p).r; }
void main() {
  vec3 p = position; float edge = p.x - uShore, ph = edge * 0.085 + uTime * 0.5 + 7.0 * n3(vec3(p.z * 0.004, edge * 0.001, 0.3)), big = 0.5 + 0.9 * n3(vec3(p.z * 0.006, uTime * 0.01, 0.8));
  // Swell stands up as the bottom rises, breaks, and dies on the sand.
  float crest = pow(0.5 + 0.5 * sin(ph), 4.0), tall = 3.1 * big * smoothstep(3.0, 34.0, edge) * mix(1.0, 0.4, smoothstep(50.0, 240.0, edge)); p.y += crest * tall - 0.25 * smoothstep(0.0, 14.0, edge);
  vW = p; vSwell = vec2(crest, cos(ph)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const SEA = /* glsl */ `
${COMMON}
varying vec3 vW; varying vec2 vSwell;
void main() {
  float sea = seaAt(vW.xz) - swash(vW.xz); if (sea < 0.0) discard;
  vec3 V = cameraPosition - vW; float dist = length(V); V /= dist; float near = 1.0 / (1.0 + dist * 0.012);
  vec2 w = (texture(uNoise, vec3(vW.xz * 0.045, uTime * 0.02)).rg - 0.5) * 0.7 + (texture(uNoise, vec3(vW.xz * 0.23, uTime * 0.06)).rg - 0.5) * 0.8 * near; float body = smoothstep(2.0, 30.0, sea);
  vec3 N = normalize(vec3(w.x * 0.55 - vSwell.y * vSwell.x * 0.7 * body, 1.0, w.y * 0.55)), R = reflect(-V, N); R.y = abs(R.y); float fr = 0.02 + 0.9 * pow(1.0 - max(dot(N, V), 0.0), 4.6);
  vec3 diff, spec; rig(vW, vec3(0.0, 1.0, 0.0), V, 90.0, diff, spec); vec3 day = uSkyLight + uSunCol * uSunDir.y;
  vec3 col = mix(vec3(0.05, 0.075, 0.078), vec3(0.012, 0.035, 0.045), body) * (day + diff) * 0.6 + vec3(0.02, 0.07, 0.065) * day * vSwell.x * body + mirrored(vW, R, w * vec2(0.02, 0.05), 1.5) * fr + spec * 0.25;
  // Broken water: on the lips of the waves, in streaks behind them, and all over the last few metres.
  float tex = n3(vec3(vW.xz * vec2(0.09, 0.16), uTime * 0.03)) * 0.6 + n3(vec3(vW.xz * vec2(0.4, 0.55), uTime * 0.05)) * 0.4, surf = smoothstep(0.52, 0.66, tex + 0.5 * vSwell.x * smoothstep(90.0, 20.0, sea) * smoothstep(4.0, 16.0, sea) + 0.24 * exp(-sea * 0.06) + 0.35 * exp(-sea * 0.5) - 0.08 * smoothstep(60.0, 200.0, sea));
  col = mix(col, vec3(0.62, 0.66, 0.68) * (day * 1.1 + diff) * 0.3183 * (0.55 + 0.8 * tex), surf * 0.88); gl_FragColor = vec4(col, 1.0);
}`;

/** How bright the organ is at `u` across it. A key plays the pipes that stand where the key lies on the keyboard. */
const ORGAN = /* glsl */ `
uniform vec4 uNote[4]; uniform vec4 uNoteAt[4]; uniform vec3 uWarm, uEdge; uniform vec4 uBreath; // beat, energy, level
vec3 organ(float u, float row) {
  float a = abs(u), wave = 0.62 + 0.38 * sin(uBreath.x * 1.5708 - a * 7.0 + row * 0.6); vec3 c = mix(uWarm, uEdge, smoothstep(0.1, 0.95, a)) * (0.34 + 0.4 * uBreath.y) * wave * uBreath.z;
  for (int i = 0; i < 4; i++) { float d = abs(u - uNoteAt[i].x), run = uNoteAt[i].y - d * 2.6; c += uNote[i].rgb * (1.7 * exp(-d * d * 90.0) + (run > 0.0 ? 0.9 * exp(-fract(run) * 3.4) * exp(-d * 1.4) : 0.0)); }
  return c;
}`;
const PIPE_VERT = `attribute vec4 iPipe; attribute vec2 iAt; ${ORGAN} varying vec3 vC, vW, vN; void main() { vec3 p = vec3(iPipe.x + position.x * 0.32, iPipe.y + position.y * iPipe.w, iPipe.z + position.z * 0.32); vN = normal; vW = p; vC = organ(iAt.x, iAt.y); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
const PIPE_FRAG = 'varying vec3 vC, vW, vN; uniform float uClipY; void main() { if (vW.y < uClipY) discard; float m = max(vC.r, max(vC.g, vC.b)); gl_FragColor = vec4(vC * 5.5 + m * m * 0.7, 1.0); }';
const SPILL_VERT = `attribute float aGlow; attribute vec2 aAt; ${ORGAN} varying vec3 vC, vW; void main() { vW = position; vC = organ(aAt.x, aAt.y) * aGlow; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const SPILL_FRAG = 'precision highp sampler3D; varying vec3 vC, vW; uniform float uClipY; uniform sampler3D uNoise; void main() { if (vW.y < uClipY) discard; float n = 0.7 + 0.6 * texture(uNoise, vW * vec3(0.5, 0.13, 0.5)).r; gl_FragColor = vec4(vC * n * vec3(0.17, 0.165, 0.16), 1.0); }';

/** One bird, 3 m across: two bent wings, a body and a tail. Nose towards -z. */
function birdMesh() {
  const v: Vec3[] = [[0, 0, -0.32], [0, 0, 0.3], [0, 0.07, -0.85], [-0.13, 0, 0.1], [0.13, 0, 0.1], [0, 0.02, 0.85]], ix = [2, 3, 4, 3, 5, 4];
  for (const s of [-1, 1]) { const o = v.length; v.push([s * 0.75, 0.24, -0.05], [s * 0.75, 0.24, 0.22], [s * 1.55, 0.1, 0.42]); ix.push(0, 1, o, 1, o + 1, o, o, o + 1, o + 2); }
  return { v, ix };
}

export function flock(shared: Uniforms, w: Bando): VenueScene {
  const root = new THREE.Group(), vec = (k: number) => ({ value: Array.from({ length: k }, () => new THREE.Vector4()) }), v4 = () => ({ value: new THREE.Vector4() }), { a: homeA, c: homeC, tones } = homes();
  const tex = (d: Float32Array) => { const t = new THREE.DataTexture(d, COLS, ROWS, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
  const target = () => new THREE.WebGLRenderTarget(COLS, ROWS, { count: 4, type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), state = [target(), target()];
  const own = { uBird: v4(), uBirdB: v4(), uMove: v4(), uCall: v4(), uSite: vec(2), uNear: { value: new THREE.Vector4(0, 1e4, 0, -14) }, uPos: { value: state[0].textures[0] }, uVel: { value: state[0].textures[1] }, uLit: { value: state[0].textures[2] }, uDir: { value: state[0].textures[3] }, uSeed: { value: tex(homeC) }, uShore: { value: w.shore }, uNote: vec(4), uNoteAt: vec(4), uWarm: { value: new THREE.Vector3() }, uEdge: { value: new THREE.Vector3() }, uBreath: v4() }, u: Uniforms = { ...shared, ...own };
  const add = (g: THREE.BufferGeometry, vertexShader: string, fragmentShader: string, order: number, o: Partial<THREE.ShaderMaterialParameters> = {}, line = false) => { const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader, fragmentShader, ...o }), q = line ? new THREE.LineSegments(g, m) : new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = order; root.add(q); return q; };

  // Beach and sea.
  { const g = new THREE.PlaneGeometry(1500, 1700, 1, 1).rotateX(-Math.PI / 2).translate(-750 + w.shore + 22, 0, -100); add(g, 'varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', SAND, 8); }
  { const X = 130, Z = 190, pos: number[] = [], idx: number[] = []; for (let j = 0; j <= Z; j++) for (let i = 0; i <= X; i++) { const q = i / X, r = (j / Z) * 2 - 1; pos.push(w.shore - 14 + 90 * q + 760 * q ** 4, 0.02, 20 + 330 * r + 470 * r ** 5); } for (let j = 0; j < Z; j++) for (let i = 0; i < X; i++) { const a = j * (X + 1) + i; idx.push(a, a + X + 1, a + 1, a + 1, a + X + 1, a + X + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); add(g, SEA_VERT, SEA, 7); }
  const low = [...root.children];

  // The organ: tubes of light, and what they throw on the columns beside them, worked out once per corner.
  { const g = new THREE.InstancedBufferGeometry(), b = new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1, true).translate(0, 0.5, 0); g.index = b.index; g.setAttribute('position', b.getAttribute('position')); g.setAttribute('normal', b.getAttribute('normal'));
    g.setAttribute('iPipe', new THREE.InstancedBufferAttribute(new Float32Array(w.pipes.flatMap((p) => [p.x, p.y, p.z, p.h])), 4)); g.setAttribute('iAt', new THREE.InstancedBufferAttribute(new Float32Array(w.pipes.flatMap((p) => [p.u, p.row])), 2)); g.instanceCount = w.pipes.length; add(g, PIPE_VERT, PIPE_FRAG, 3); }
  { const pos: number[] = [], glow: number[] = [], at: number[] = [], STEPS = 4;
    for (const c of w.organ) {
      const near = w.pipes.filter((p) => Math.hypot(p.x - c.x, p.z - c.z) < 5.5); if (!near.length) continue;
      const best = near.reduce((a, p) => (Math.hypot(p.x - c.x, p.z - c.z) < Math.hypot(a.x - c.x, a.z - c.z) ? p : a)), corner = (k: number) => { const a = c.turn + (k * Math.PI) / 3; return [c.x + Math.sin(a) * (c.r + 0.015), c.z + Math.cos(a) * (c.r + 0.015)]; };
      const light = (x: number, y: number, z: number, nx: number, nz: number) => { let s = 0; for (const p of near) { const dx = p.x - x, dz = p.z - z, d2 = dx * dx + dz * dz + 0.12, d = Math.sqrt(d2), n = Math.max(0, (dx * nx + dz * nz) / d + 0.12), over = smooth(p.h + p.y + 2, p.h + p.y - 1, y); s += (n / d) * over; } return s; };
      for (let k = 0; k < 6; k++) { const [x0, z0] = corner(k), [x1, z1] = corner(k + 1), m = c.turn + ((k + 0.5) * Math.PI) / 3, nx = Math.sin(m), nz = Math.cos(m); if (light((x0 + x1) / 2, c.y + c.h * 0.4, (z0 + z1) / 2, nx, nz) < 0.02) continue;
        for (let j = 0; j < STEPS; j++) { const y0 = c.y + (c.h * j) / STEPS, y1 = c.y + (c.h * (j + 1)) / STEPS; for (const [x, y, z] of [[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y0, z0], [x1, y1, z1], [x0, y1, z0]]) { pos.push(x, y, z); glow.push(light(x, y, z, nx, nz)); at.push(best.u, best.row); } } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 1)); g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 2));
    add(g, SPILL_VERT, SPILL_FRAG, 5, { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); }

  // The flock and its lines.
  const B = birdMesh();
  { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.v.flat(), 3)); g.setIndex(B.ix); g.setAttribute('iTone', new THREE.InstancedBufferAttribute(tones, 1)); g.instanceCount = COUNT; add(g, BIRD_VERT, BIRD_FRAG, 4, { side: THREE.DoubleSide }); }
  { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 0], 3)); g.instanceCount = COUNT; low.push(add(g, LINE_VERT, 'varying float vUp; uniform vec3 uSkyLight; void main() { gl_FragColor = vec4(uSkyLight * 0.02, 0.03); }', 12, { transparent: true, depthWrite: false }, true)); }
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(w.net.flat(2), 3)); low.push(add(g, 'void main() { gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', 'uniform vec3 uSkyLight; void main() { gl_FragColor = vec4(uSkyLight * 0.03, 0.6); }', 11, { transparent: true, depthWrite: false }, true)); }

  const flood = w.floods.slice(0, FLOODS), sim = new THREE.ShaderMaterial({
    uniforms: { ...u, uHome: { value: tex(homeA) }, uDt: { value: 0 }, uFresh: { value: 1 }, uHit: vec(4), uHitAt: vec(4), uGlint: v4(), uLightTotal: { value: 0 }, uFlood: { value: Array.from({ length: FLOODS }, (_, i) => new THREE.Vector4(...(flood[i]?.p ?? [0, -999, 0]), 1)) }, uFloodColor: { value: Array.from({ length: FLOODS }, () => new THREE.Vector3()) } },
    glslVersion: THREE.GLSL3, vertexShader: FULLSCREEN_VERT.replace('varying', 'out'), fragmentShader: SIM.replace(/gl_FragColor/g, 'oPos').replace('layout(location = 1)', 'uniform int uLightTotal;\nlayout(location = 0) out highp vec4 oPos;\nlayout(location = 1)'), depthTest: false, depthWrite: false,
  }), su = sim.uniforms;
  const lamps: Lamp[] = [-1, -0.55, -0.18, 0.18, 0.55, 1].map((k) => ({ x: k * 74, y: 9 + 20 * Math.abs(k), z: -100 + 34 * k * k, radius: 7, r: 0, g: 0, b: 0 }));
  const GOLD: RGB = [1, 0.47, 0.13], WARM: RGB = [1, 0.62, 0.3], ROSE: RGB = [1, 0.34, 0.2], P = { vortex: 0, cloud: 0, dive: 0, flap: 0, bank: 0, wing: 0, spin: 0, glint: 0, beat: 0, paint: 0.5 }, hits: { age: number; k: number; key: string; at: number }[] = [];
  const ease = (from: number, to: number, dt: number, up: number, down: number) => from + (to - from) * (1 - Math.exp(-dt / (to > from ? up : down)));
  /** Where a key lies on the keyboard, from -1 on the left to 1 on the right. */
  const place = (code: string) => { for (const row of KEY_ROWS) { const i = row.indexOf(code); if (i >= 0) return ((i + 0.5) / row.length) * 2 - 1; } return 0; };
  let step = 0, now = 0, fresh = true;
  return {
    root, lamps, low,
    model() {
      const out: ReturnType<NonNullable<VenueScene['model']>> = [], th = Math.asin(0.84), sin = Math.sin(th), cos = Math.cos(th);
      for (let i = 0; i < COUNT; i += 4) { const [x, n, b, kind] = homeA.subarray(i * 4, i * 4 + 4); if (kind) continue; const c = [x, 66 - b * sin + n * cos, -56 - b * cos - n * sin], k = 2.5, f = [0, sin, cos], up = [0, cos, -sin]; for (let j = 6; j < B.ix.length; j += 3) out.push({ t: B.ix.slice(j, j + 3).flatMap((q) => [0, 1, 2].map((d) => c[d] + k * ((d ? 0 : B.v[q][0]) + up[d] * B.v[q][1] - f[d] * B.v[q][2]))), c: [0.86, 0.62, 0.36], kind: 'plain' }); }
      for (const p of w.pipes) out.push({ line: [new THREE.Vector3(p.x, p.y, p.z + 0.4), new THREE.Vector3(p.x, p.y + p.h, p.z + 0.4)], c: [1, 0.55, 0.22], kind: 'lamp' });
      return out;
    },
    update(x) {
      const pal = AMBIENCES[x.ambience].colors.map((h) => hexToLinear(h)), dt = Math.min(x.dt, 0.05), held = x.voices.filter((v) => v.env > 0.01), beats = clamp(x.beat - P.beat, 0, 0.5); step = dt; now += dt; P.beat = x.beat;
      const of = (...ids: string[]) => held.reduce((m, v) => (ids.includes(v.anim.id) ? Math.max(m, v.releasing ? v.env * 0.6 : 1) : m), 0), dive = of('fan'), left = of('sweepLeft'), right = of('sweepRight');
      P.dive = ease(P.dive, dive, dt, 0.5, 0.9); P.vortex = ease(P.vortex, dive ? 0 : of('tornado', 'swirl', 'spiral', 'circle'), dt, 0.35, 0.7); P.cloud = ease(P.cloud, dive ? 0 : of('cross', 'confetti', 'fireworks'), dt, 0.3, 0.7); P.flap = ease(P.flap, of('wave', 'breathe'), dt, 0.25, 0.7); P.bank = ease(P.bank, left - right, dt, 0.4, 0.8) ;
      P.wing += beats * TAU * (0.25 + 0.25 * P.flap); P.spin += dt * (0.8 + 0.7 * x.energy); P.glint += beats * 0.5;
      const D = smooth(0, 1, P.dive), sway = Math.sin(now * 0.5);
      u.uBird.value.set(-26 * P.bank + 2.5 * Math.sin(now * 0.31), lerp(66, 55, D) - 9 * Math.sin(D * Math.PI) + 1.4 * sway, lerp(-56, 26, D) + D * 9 * Math.sin(now * 0.8), P.wing);
      u.uBirdB.value.set(lerp(1, 0.1, D), -0.5 * P.bank + 0.03 * Math.sin(now * 0.4), 0.13 + 0.62 * P.flap + 0.3 * D, now); u.uMove.value.set(P.vortex, P.cloud, P.spin, x.energy);
      // Walls of air: one for every press of a hard key.
      for (const h of hits) h.age += dt; for (let i = hits.length - 1; i >= 0; i--) if (hits[i].age > 3.2) hits.splice(i, 1);
      for (const v of held) if (['pulse', 'hit', 'blinders', 'flames', 'co2', 'rise'].includes(v.anim.id) && !v.releasing) { const n = Math.floor(v.travel * (v.anim.id === 'pulse' ? 1 : 0.5)), key = `${v.order}${v.anim.id}${n}`; if (!hits.some((h) => h.key === key)) { hits.push({ age: 0, k: 1, key, at: place(v.code) }); if (hits.length > 4) hits.shift(); } }
      for (let i = 0; i < 4; i++) { const h = hits[i]; if (h) { su.uHit.value[i].set(h.age * 78, 0, 0, Math.exp(-h.age * 1.1) * smooth(0, 0.08, h.age)); su.uHitAt.value[i].set(h.at * 70, 14, -112, 0); } else su.uHit.value[i].set(0, 0, 0, 0); }
      su.uGlint.value.set(of('chase', 'oddEven'), of('rise'), of('sparkle', 'sparks'), P.glint);
      // Lamps on the sand paint the flock; they follow the music slowly, never flash.
      P.paint = ease(P.paint, 0.55 + 0.75 * x.energy + 0.35 * of('blinders', 'hit'), dt, 0.12, 0.5);
      flood.forEach((f, i) => { const c = x.own ? (f.side === 0 ? WARM : GOLD) : pal[(f.side === 0 ? 1 : f.side < 0 ? 0 : 2) % pal.length], k = x.level * P.paint; su.uFloodColor.value[i].set(c[0] * k, c[1] * k, c[2] * k); });
      const A = x.own ? WARM : pal[0], E = x.own ? ROSE : pal[2 % pal.length]; u.uWarm.value.set(...A); u.uEdge.value.set(...E); u.uBreath.value.set(x.beat, Math.min(1, x.energy * 1.3), x.level, 0);
      const notes = held.slice(-4); for (let i = 0; i < 4; i++) { const v = notes[i], c = x.own ? (i % 2 ? GOLD : WARM) : pal[i % pal.length], k = v ? v.env * x.level : 0; u.uNote.value[i].set(c[0] * k, c[1] * k, c[2] * k, 0); u.uNoteAt.value[i].set(v ? place(v.code) : 0, v ? v.travel + 0.001 : 0, 0, 0); }
      lamps.forEach((l, i) => { const t = Math.abs(l.x) / 74; let k = 0.4 + 0.45 * x.energy; for (const v of notes) k += v.env * 0.9 * Math.exp(-((place(v.code) - l.x / 74) ** 2) * 5); k *= 1150 * x.level; const c = [0, 1, 2].map((j) => lerp(A[j], E[j], t) * k); l.r = c[0]; l.g = c[1]; l.b = c[2]; void i; });
    },
    simulate(draw, lights) {
      const [from, to] = state; su.uDt.value = step; su.uFresh.value = fresh ? 1 : 0; su.uLightTotal.value = lights; u.uPos.value = from.textures[0]; u.uVel.value = from.textures[1]; draw(sim, to); fresh = false;
      [u.uPos.value, u.uVel.value, u.uLit.value, u.uDir.value] = to.textures; state.reverse(); step = 0;
    },
    dispose() { for (const t of state) t.dispose(); sim.dispose(); },
  };
}
