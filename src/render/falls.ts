/**
 * A dam 180 m tall and what the show does with it: twelve falls of 150 m, a face of concrete to paint on,
 * five steel gates that swing open, the water under them and the mist where the falls land.
 * Water leaves the gates sideways and falls freely, so a key you press now lands five and a half seconds later.
 */
import * as THREE from 'three';
import { clamp, hash, hexToLinear, lerp, smooth } from '../core/math';
import { AMBIENCES } from '../core/palettes';
import { KEY_ROWS } from '../core/keymap';
import type { RGB, Vec3 } from '../core/types';
import { LIGHTS_GLSL, SKY_GLSL } from './glsl';
import type { Uniforms } from './lit';
import type { Lamp, VenueScene } from './springs';

// ---------- The dam: an arch that leans into the valley. The same numbers are used on the graphics chip. ----------

export const DAM = { h: 180, cz: 60, r: 262, lean: 34, falls: 12, step: 0.078, half: 0.024, lip: 150, out: 9, speed: 7.5 };
export const radiusAt = (y: number) => DAM.r - DAM.lean * Math.max(0, 1 - y / DAM.h) ** 1.6;
/** A point on the face: angle from the middle, height, metres out from the wall. */
export const onDam = (a: number, y: number, out = 0): Vec3 => { const r = radiusAt(y) - out; return [r * Math.sin(a), y, DAM.cz - r * Math.cos(a)]; };
export const fallAt = (i: number) => (i - (DAM.falls - 1) / 2) * DAM.step;
/** Seconds a drop needs to fall `d` metres. */
export const fallTime = (d: number) => Math.sqrt((2 * Math.max(0, d)) / 9.8);
/** Where the water of fall `i` lands. */
export const landing = (i: number): Vec3 => { const a = fallAt(i), p = onDam(a, DAM.lip), o = DAM.out + DAM.speed * fallTime(DAM.lip); return [p[0] - Math.sin(a) * o, 0.3, p[2] + Math.cos(a) * o]; };

/** Lamps along the walkways across the face. */
export const GALLERIES = [36, 72, 108, 140];
const LAMP_GAP = 0.035;

// ---------- The stage: five bays between six piers, each closed by a curved gate that turns on an axle. ----------

export const GATES = { z: -84, bay: 27, width: 21.4, r: 26, axle: [27, 34, 44, 34, 27], from: -0.62, to: 0.63, back: -98, sill: 3.6 };
export interface Falls {
  /** Height of the rock, and of the water that stands in the valley. */
  land(x: number, z: number): number; water: number;
  /** Lamps on the speaker towers, over the audience. */
  towers: Vec3[];
}

const f1 = (v: number) => v.toFixed(3);
const COMMON = /* glsl */ `
${LIGHTS_GLSL}
${SKY_GLSL}
uniform sampler2D uReflection; uniform mat4 uReflectMatrix; uniform float uPlain, uClipY; uniform vec3 uSunCol;
uniform sampler2D uFlow; uniform vec2 uHead; // how far each gate was open over the last eight seconds; column of now, seconds
uniform vec3 uFall[12]; uniform vec3 uGlow[5]; uniform vec3 uWarm, uCool; uniform float uOpen[5];
const float AXLE[5] = float[5](${GATES.axle.map(f1).join(', ')});
float n3(vec3 p) { return texture(uNoise, p).r; }
float flowAt(int i, float ago) { float c = uHead.x - ago * 32.0, f = floor(c); int a = int(mod(f, 256.0)), b = int(mod(f + 1.0, 256.0)); return mix(texelFetch(uFlow, ivec2(a, i), 0).r, texelFetch(uFlow, ivec2(b, i), 0).r, ago < 0.04 ? 0.0 : c - f); }
vec3 mirrored(vec3 P, vec3 R, vec2 bend, float blur) {
  vec4 q = uReflectMatrix * vec4(P, 1.0); vec2 st = q.xy / q.w * 0.5 + 0.5 + bend;
  return mix(skyAt(normalize(vec3(R.x, max(R.y, 0.004), R.z))), min(textureLod(uReflection, clamp(st, 0.004, 0.996), blur).rgb, vec3(5.0)), 1.0 - uPlain);
}
void rig(vec3 P, vec3 N, vec3 V, float gloss, out vec3 diff, out vec3 spec) {
  diff = vec3(0.0); spec = vec3(0.0); vec3 L, E; float slot;
  FOR_LIGHTS(P, if (spotAt(li, P, N, L, E, slot)) { float nl = max(dot(N, L), 0.0); diff += E * nl; spec += E * nl * pow(max(dot(N, normalize(L + V)), 0.0), gloss); })
  for (int i = 0; i < uPointCount; i++) { E = pointAt(i, P, L); float nl = max(dot(N, L), 0.0); diff += E * nl; spec += E * nl * pow(max(dot(N, normalize(L + V)), 0.0), gloss); }
}
/** The moon stands behind the audience and rims everything the show does not reach. */
vec3 moonOn(vec3 N) { return vec3(0.05, 0.07, 0.115) * uNight * (0.25 + max(dot(N, vec3(-0.48, 0.62, 0.62)), 0.0)); }
/** The wall of lit water behind gate i. */
vec3 curtain(vec2 p, int i) {
  float n = n3(vec3(p.x * 0.083, p.y * 0.017 + uHead.y * 0.21, float(i) * 0.31 + uHead.y * 0.013)) * 0.4 + n3(vec3(p.x * 0.31, p.y * 0.029 + uHead.y * 0.37, 0.4 + uHead.y * 0.021)) * 0.35 + n3(vec3(p.x * 1.07, p.y * 0.05 + uHead.y * 0.61, 0.7)) * 0.25;
  return uGlow[i] * (0.3 + 2.4 * smoothstep(0.32, 0.68, n)) * mix(1.25, 0.5, clamp((p.y - 3.0) / 26.0, 0.0, 1.0));
}
/** Height of the lower edge of gate i. */
float lipAt(int i) { return AXLE[i] + ${f1(GATES.r * 0.95)} * sin(${f1(GATES.from)} + uOpen[i]); }
`;

const DAM_FACE = /* glsl */ `
${COMMON}
uniform vec4 uRing[4]; uniform vec3 uRingC[4]; uniform vec4 uFace; // bars, bars phase, panels, climbing line
varying vec3 vW; varying vec2 vAt; varying vec3 vN;
void main() {
  if (vW.y < uClipY) discard;
  vec3 V = cameraPosition - vW; float dist = length(V); V /= dist; float a = vAt.x, y = vAt.y, R = ${f1(DAM.r)} - 20.0 * (1.0 - y / 180.0), s = a * R;
  // Cast in blocks 15 m wide and 3 m high, each pour a little different; a century of rain runs down the face.
  vec2 g = vec2(s / 15.0, y / 3.0), id = floor(g), f = fract(g); float tone = skyHash(id), pour = skyHash(vec2(id.x, floor(y / 15.0)) + 9.0), aaX = fwidth(g.x), aaY = fwidth(g.y);
  float joint = max((1.0 - smoothstep(0.006, 0.012 + aaX, min(f.x, 1.0 - f.x))), (1.0 - smoothstep(0.03, 0.05 + aaY, min(f.y, 1.0 - f.y))) * 0.55 * smoothstep(0.6, 0.15, aaY));
  float run = n3(vec3(s * 0.045, y * 0.0035, 0.3)) * 0.6 + n3(vec3(s * 0.21, y * 0.008, 0.7)) * 0.4, grit = n3(vec3(s * 0.4, y * 0.4, 0.2)), broad = n3(vec3(s * 0.008, y * 0.011, 0.5));
  vec3 base = mix(vec3(0.27, 0.25, 0.225), vec3(0.36, 0.34, 0.31), pour) * (0.82 + 0.3 * tone) * (0.62 + 0.8 * broad) * (0.72 + 0.55 * grit);
  base *= mix(1.0, 0.34, smoothstep(0.5, 0.68, run) * (0.5 + 0.5 * smoothstep(20.0, 110.0, y))); base *= 1.0 - 0.6 * joint;
  float lime = smoothstep(0.62, 0.72, n3(vec3(s * 0.09 + 0.5, y * 0.006, 0.9))); base = mix(base, vec3(0.5, 0.48, 0.44), lime * 0.35);
  vec3 N = normalize(vN + vec3((n3(vec3(s * 0.3, y * 0.3, 0.6)) - 0.5) * 0.25, (grit - 0.5) * 0.3, 0.0)), diff, spec; rig(vW, N, V, 14.0, diff, spec);
  vec3 E = diff + moonOn(N) * 3.14 + uSkyLight + uSunCol * max(dot(N, uSunDir), 0.0);
  // Warm pools under the lamps of the walkways.
  float k = a / ${LAMP_GAP}, am; for (int j = 0; j < 4; j++) { float Y = j == 0 ? 36.0 : j == 1 ? 72.0 : j == 2 ? 108.0 : 140.0, dy = y - Y - 0.8; if (abs(dy) > 26.0) continue; am = 0.5 + Y / 330.0; if (abs(a) > am + 0.05) continue; for (float q = -1.0; q < 2.0; q++) { float dx = (k - floor(k + 0.5) - q) * ${LAMP_GAP} * R, d2 = dx * dx + dy * dy + 9.0; E += vec3(1.0, 0.56, 0.26) * 3.0 * 70.0 / (d2 * sqrt(d2)); } E *= 1.0 - 0.6 * smoothstep(1.4, 0.2, abs(dy + 1.6)); }
  // Every fall throws its own light, coloured and full of moving water, back on the wall it leaves.
  float near = a / ${f1(DAM.step)} + 5.5, d = ${f1(DAM.lip)} - y; for (float q = -1.0; q < 2.0; q++) { float c = floor(near + 0.5) + q; if (c < 0.0 || c > 11.0) continue; int i = int(c); float dx = (near - c) * ${f1(DAM.step)} * R, t = sqrt(max(d, 0.0) * 0.2041), o = 9.0 + 7.5 * t, up = max(-d, 0.0); E += uFall[i] * flowAt(i, t) * o * (d < 0.0 ? 9.0 : 9.0 * exp(-d * 0.011) + 2.5) / (dx * dx + o * o + up * up * 3.0) * (0.75 + 0.5 * n3(vec3(s * 0.08, y * 0.05 + uHead.y * 0.7, 0.1))); }
  // The show painted on it: rings that leave the place of the key, bars, panels and a line that climbs.
  vec3 paint = vec3(0.0); for (int i = 0; i < 4; i++) { if (uRing[i].w < 0.004) continue; float r = length(vec2(s - uRing[i].x, y - uRing[i].y)), x = uRing[i].z - r; paint += uRingC[i] * uRing[i].w * (exp(-x * x * 0.03) * 1.6 + (x > 0.0 ? exp(-x * 0.035) * (0.18 + 0.5 * pow(0.5 + 0.5 * cos(x * 0.42), 6.0)) : 0.0)); }
  float bar = fract(s / 60.0 - uFace.y); paint += uCool * uFace.x * smoothstep(0.0, 0.03, bar) * smoothstep(0.34, 0.28, bar) * (0.4 + 0.9 * bar);
  vec2 pid = floor(vec2(s / 15.0, y / 15.0)); float beat = floor(uFace.y * 4.0); paint += mix(uWarm, uCool, skyHash(pid + 3.0)) * uFace.z * step(0.62, skyHash(pid + beat * 1.7)) * (0.5 + 0.9 * fract(y / 15.0)) * (1.0 - 0.7 * smoothstep(0.44, 0.48, max(abs(fract(s / 15.0) - 0.5), abs(fract(y / 15.0) - 0.5))));
  float cl = y - uFace.w; paint += uWarm * (uFace.w > 0.5 ? exp(-abs(cl) * 0.22) * 2.0 + (cl < 0.0 ? exp(cl * 0.03) * 0.4 : 0.0) : 0.0);
  E += paint * 2.4;
  vec3 col = base * E * 0.3183 + spec * 0.03; gl_FragColor = vec4(col, 1.0);
}`;

const FALL_VERT = /* glsl */ `
${COMMON}
attribute vec3 aFall; // which, across -1..1, metres fallen
varying vec3 vL, vW; varying vec4 vF; varying float vSeed;
void main() {
  int i = int(aFall.x + 0.5); float d = aFall.z, t = sqrt(d * 0.2041), flow = flowAt(i, t), a = (aFall.x - 5.5) * ${f1(DAM.step)}, u = aFall.y;
  vec3 n = vec3(-sin(a), 0.0, cos(a)), side = vec3(cos(a), 0.0, sin(a)); float wide = 6.5 * (0.9 + 0.1 * min(flow, 1.3)) * (1.0 + d * 0.0034);
  float R0 = ${f1(radiusAt(DAM.lip))}; vec3 p = vec3(R0 * sin(a), ${f1(DAM.lip + 0.6)} - d, ${f1(DAM.cz)} - R0 * cos(a)) + n * (9.0 + 7.5 * t * (0.92 + 0.12 * flow) + (1.0 - u * u) * (0.8 + d * 0.014)) + side * (u * wide + (n3(vec3(d * 0.012 - uHead.y * 0.1, aFall.x * 0.37, 0.4)) - 0.5) * d * 0.045);
  // Lit by the lamps in its own gate, by the pool it falls into, and by whatever the rig sends through it.
  vec3 sum = vec3(0.0), L, E; float slot; FOR_LIGHTS(p, if (spotAt(li, p, vec3(0.0), L, E, slot)) sum += E * 0.11;) for (int q = 0; q < uPointCount; q++) sum += pointAt(q, p, L) * 0.1;
  vL = uFall[i] * (2.6 * exp(-d * 0.024) + 1.15 * exp(-d * 0.0035)) + sum + (uSkyLight + uSunCol * 0.4 + vec3(0.02, 0.028, 0.045) * uNight) * 0.7;
  vW = p; vF = vec4(u, d, uHead.y - t, flow); vSeed = aFall.x * 0.173; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const FALL = /* glsl */ `
precision highp sampler3D; uniform sampler3D uNoise; uniform float uClipY; varying vec3 vL, vW; varying vec4 vF; varying float vSeed;
float n3(vec3 p) { return texture(uNoise, p).r; }
float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float column(float i, float t, float s) { t += h2(vec2(i, s)) * 61.0; float f = floor(t), w = t - f; return mix(h2(vec2(i + s * 7.0, f)), h2(vec2(i + s * 7.0, f + 1.0)), w * w * (3.0 - 2.0 * w)); }
float strand(float x, float t, float s) { float i = floor(x), w = x - i; return mix(column(i, t, s), column(i + 1.0, t, s), w * w * (3.0 - 2.0 * w)); }
void main() {
  if (vW.y < max(uClipY, 0.2)) discard;
  // The pattern belongs to the moment the water left the gate, so it stretches as it speeds up, as real water does.
  float x = vF.x * 6.5, t = vF.z, down = vF.y / 150.0, near = 1.0 - smoothstep(0.02, 0.2, fwidth(x));
  // Strands side by side, each on its own clock, so no pattern ever lines up across the fall.
  float warp = (n3(vec3(x * 0.03 + vSeed, t * 0.21, vSeed + 0.8)) - 0.5) * 3.0, y = x + warp, big = strand(y * 0.34, t * 1.3, vSeed) * 0.6 + n3(vec3(x * 0.05, t * 0.27, vSeed)) * 0.4, mid = strand(y * 1.05, t * 2.7, vSeed + 3.0), fine = strand(y * 2.9, t * 5.3, vSeed + 7.0), hair = mix(0.5, strand(y * 7.0, t * 8.0, vSeed + 11.0), near);
  float n = big * 0.42 + mid * 0.33 + fine * 0.25, dens = vF.w * (0.4 + 1.35 * smoothstep(0.24, 0.66, n)) - down * 0.3 * (1.25 - n);
  float edge = 1.0 - smoothstep(0.55 + 0.4 * n3(vec3(t * 0.9, vSeed, x > 0.0 ? 0.2 : 0.7)), 1.0, abs(vF.x)), alpha = smoothstep(0.12, 0.85, dens) * edge * mix(0.97, 0.8, down);
  float thread = smoothstep(0.2, 0.8, fine * 0.45 + hair * 0.3 + mid * 0.25); vec3 c = vL * (0.36 + 1.05 * thread + 0.4 * smoothstep(0.45, 0.75, big)) * (0.6 + 0.5 * vF.w); c = c / (1.0 + 0.05 * max(c.r, max(c.g, c.b)));
  gl_FragColor = vec4(c, alpha);
}`;

const ROCK = /* glsl */ `
${COMMON}
varying vec3 vW, vN;
void main() {
  vec3 V = cameraPosition - vW; float dist = length(V); V /= dist; float near = 1.0 - smoothstep(20.0, 160.0, dist);
  vec3 q = vW * vec3(1.0, 1.5, 1.0); vec3 r1 = texture(uNoise, q * 0.022).rgb - 0.5, r2 = texture(uNoise, q * 0.09 + 0.3).rgb - 0.5, r3 = texture(uNoise, q * 0.42 + 0.6).rgb - 0.5;
  vec3 N = normalize(normalize(vN) + r1 * 1.5 + r2 * 1.5 + r3 * 0.8 * near);
  float bed = n3(vec3(vW.x * 0.004, vW.y * 0.017 + r1.x * 0.5 + r2.y * 0.12, vW.z * 0.004)), crack = smoothstep(0.62, 0.8, texture(uNoise, q * vec3(0.05, 0.017, 0.05) + r2 * 0.05).g) * 0.8 + smoothstep(0.62, 0.78, texture(uNoise, q * vec3(0.16, 0.05, 0.16) + 0.4).g) * 0.5;
  vec3 base = mix(vec3(0.09, 0.074, 0.06), vec3(0.24, 0.195, 0.155), smoothstep(0.3, 0.7, bed)) * (0.7 + 1.1 * (r2.z + 0.5) * (r3.z + 0.6)) * (1.0 - 0.55 * min(crack, 1.0));
  // Scrub on every ledge that is flat enough to hold soil; wet and dark by the water.
  float ledge = smoothstep(0.62, 0.8, normalize(vN).y + r2.y * 0.35) * smoothstep(3.0, 12.0, vW.y); base = mix(base, vec3(0.032, 0.04, 0.02) * (0.6 + 1.6 * (r3.x + 0.5)), ledge * 0.85);
  float wet = smoothstep(7.0, 0.5, vW.y) + smoothstep(-90.0, -170.0, vW.z) * smoothstep(60.0, 10.0, vW.y) * 0.7; wet = min(wet, 1.0); base *= 1.0 - 0.55 * wet;
  vec3 diff, spec; rig(vW, N, V, mix(8.0, 40.0, wet), diff, spec);
  vec3 col = base * (diff + moonOn(N) * 4.2 + uSkyLight * (0.6 + 0.4 * N.y) + uSunCol * max(dot(N, uSunDir), 0.0)) * 0.3183 + spec * mix(0.02, 0.16, wet) + moonOn(N) * 0.02;
  gl_FragColor = vec4(col, 1.0);
}`;

/** All the water that lies or runs: the pool, the bays, the steps in front of them and the channel before the audience. */
const WATER = /* glsl */ `
${COMMON}
uniform vec4 uLand[12]; varying vec3 vW; varying vec2 vKind; // 0 pool, 1 running over the floor of a bay, 2 falling down a step; metres down the step
void main() {
  vec3 V = cameraPosition - vW; float dist = length(V); V /= dist; float near = 1.0 / (1.0 + dist * 0.02), t = uHead.y; vec3 diff, spec, N; vec2 w; vec3 col; int bay = int(clamp(floor(vW.x / 27.0 + 0.5) + 2.0, 0.0, 4.0));
  if (vKind.x > 1.5) { // White water on the steps.
    float n = n3(vec3(vW.x * 0.113, vKind.y * 0.037 - t * 0.31, 0.2)) * 0.45 + n3(vec3(vW.x * 0.47, vKind.y * 0.083 - t * 0.67, 0.6)) * 0.35 + n3(vec3(vW.x * 1.4, vKind.y * 0.17 - t * 1.1, 0.4)) * 0.2; N = vec3(0.0, 0.7, 0.7); rig(vW, N, V, 20.0, diff, spec);
    col = vec3(0.7) * (0.12 + 1.35 * smoothstep(0.36, 0.62, n)) * (0.75 + 0.25 * sin(vKind.y * 3.0)) * (diff * 0.3183 + uGlow[bay] * 0.17 + moonOn(N) + uSkyLight * 0.3) + uGlow[bay] * 0.12 * smoothstep(0.5, 0.7, n); gl_FragColor = vec4(col, 1.0); return;
  }
  bool runs = vKind.x > 0.5; float foam = 0.0;
  if (runs) { w = (texture(uNoise, vec3(vW.x * 0.13, vW.z * 0.043 - t * 0.17, 0.3 + t * 0.03)).rg - 0.5) * 0.9 + (texture(uNoise, vec3(vW.x * 0.53, vW.z * 0.13 - t * 0.5, 0.8)).rg - 0.5) * 0.7 * near; foam = smoothstep(0.58, 0.74, n3(vec3(vW.x * 0.29, vW.z * 0.037 - t * 0.16, 0.5))) * 0.6 + smoothstep(-93.0, -98.0, vW.z); }
  else {
    w = (texture(uNoise, vec3(vW.xz * 0.05, t * 0.03)).rg - 0.5) * 0.7 + (texture(uNoise, vec3(vW.xz * 0.24 + 0.4, t * 0.09)).rg - 0.5) * 0.9 * near;
    float boil = 0.0; if (vW.z < -90.0) for (int i = 0; i < 12; i++) { vec2 q = vW.xz - uLand[i].xy; float d2 = dot(q, q); boil += flowAt(i, 5.6) * exp(-d2 * 0.006) + 0.35 * exp(-d2 * 0.0011); }
    float lace = n3(vec3(vW.xz * 0.09, t * 0.05)) * 0.55 + n3(vec3(vW.xz * 0.34 + w * 0.2, t * 0.12)) * 0.45, shore = smoothstep(-46.0, -51.0, vW.z) * smoothstep(-60.0, -51.0, vW.z) * smoothstep(72.0, 66.0, abs(vW.x));
    foam = smoothstep(0.62, 0.36, lace + 0.12 - 0.42 * min(boil, 1.6)) * min(boil * 1.6, 1.0); float froth = n3(vec3(vW.xz * 0.9, t * 0.16)) * 0.5 + lace * 0.5; foam = max(foam, smoothstep(0.47, 0.6, froth + shore * 0.2 - 0.07) * (0.04 + 0.75 * shore)); w *= 1.0 + 1.6 * min(boil, 1.5);
  }
  N = normalize(vec3(w.x * 0.34, 1.0, w.y * 0.34)); vec3 R = reflect(-V, N); R.y = abs(R.y); rig(vW, vec3(0.0, 1.0, 0.0), V, 110.0, diff, spec); float fr = 0.03 + 0.85 * pow(1.0 - max(dot(N, V), 0.0), 4.2);
  // In the bays the only thing to mirror is the burning wall behind the gate, found by following the ray to it.
  vec3 seen = vec3(0.0); if (runs) { if (R.z < -0.02) { float k = (${f1(GATES.back)} - vW.z) / R.z; vec2 h = vec2(vW.x + R.x * k, vW.y + R.y * k); float cx = (float(bay) - 2.0) * 27.0; seen = curtain(h, bay) * smoothstep(11.0, 10.0, abs(h.x - cx)) * smoothstep(1.5, -1.5, h.y - lipAt(bay)); } fr = 0.3 + 0.7 * fr; }
  else seen = mirrored(vW, R, w * vec2(0.02, 0.06) * (0.4 + near), 1.2);
  vec3 light = diff + moonOn(vec3(0.0, 1.0, 0.0)) * 3.0 + uSkyLight + uSunCol * uSunDir.y; if (runs) light += uGlow[bay] * 1.1 * exp((${f1(GATES.back)} - vW.z) * 0.05);
  col = (runs ? vec3(0.03, 0.03, 0.028) : vec3(0.004, 0.0115, 0.0135)) * light + seen * fr + spec * 0.3; col = mix(col, vec3(0.62, 0.66, 0.68) * light * 0.3183, clamp(foam, 0.0, 0.92)); gl_FragColor = vec4(col, 1.0);
}`;

/** The gates turn on their axles; everything on them turns along. Position is given as x, radius, angle. */
const GATE_VERT = /* glsl */ `
uniform float uOpen[5]; attribute vec3 aAt, aN; attribute vec3 aIs; // bay, emits, row
varying vec3 vW, vN; varying vec3 vIs; varying vec2 vP;
const float AXLE[5] = float[5](${GATES.axle.map(f1).join(', ')});
void main() { int i = int(aIs.x + 0.5); float t = aAt.z + uOpen[i], c = cos(t), s = sin(t); vec3 p = vec3((aIs.x - 2.0) * ${f1(GATES.bay)} + aAt.x, AXLE[i] + aAt.y * s * 0.95, ${f1(GATES.z - 22)} + aAt.y * c); vN = normalize(vec3(aN.x, aN.y * s + aN.z * c, aN.y * c - aN.z * s)); vW = p; vIs = aIs; vP = vec2(aAt.x, aAt.z * 26.0); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
const NOTE = /* glsl */ `
uniform vec4 uNote[4]; uniform vec4 uNoteAt[4]; uniform vec4 uBreath;
/** Lines of light on the stage: at rest they breathe upwards; a key lights the bay where it lies on the keyboard. */
vec3 lines(float u, float row) { vec3 c = uWarm * (0.3 + 0.45 * uBreath.y) * (0.55 + 0.45 * sin(uBreath.x * 1.5708 - row * 0.8)) * uBreath.z; for (int i = 0; i < 4; i++) { float d = abs(u - uNoteAt[i].x), run = uNoteAt[i].y * 1.6 - row * 0.12 - d * 0.8; c += uNote[i].rgb * (0.9 * exp(-d * d * 14.0) + (run > 0.0 ? 1.5 * exp(-fract(run) * 4.0) * exp(-d * 1.2) : 0.0)); } return c; }`;
const GATE = /* glsl */ `
${COMMON}
${NOTE}
varying vec3 vW, vN; varying vec3 vIs; varying vec2 vP;
void main() {
  if (vW.y < uClipY) discard;
  if (vIs.y > 0.5) { vec3 c = lines(clamp(vW.x / 66.0, -1.0, 1.0), vIs.z); float m = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * 5.0 + m * m * 0.5, 1.0); return; }
  vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if (dot(N, V) < 0.0) N = -N; vec3 diff, spec; rig(vW, N, V, 34.0, diff, spec);
  vec2 g = vec2(vP.x / 2.675, vP.y / 1.9), f = abs(fract(g) - 0.5); float seam = smoothstep(0.47, 0.49, max(f.x, f.y)), rust = smoothstep(0.48, 0.66, n3(vec3(vP * vec2(0.12, 0.05), 0.3)) * 0.6 + n3(vec3(vP * vec2(0.7, 0.16), 0.6)) * 0.4);
  vec3 base = mix(vec3(0.075, 0.085, 0.09), vec3(0.11, 0.05, 0.026), rust * 0.7) * (0.75 + 0.5 * skyHash(floor(g))) * (1.0 - 0.5 * seam);
  // Each line throws its glow on the plate above and below it.
  float to = abs(fract((vP.y + 14.3) / 4.94) - 0.5) * 2.0; vec3 spill = vIs.z < -0.5 ? lines(clamp(vW.x / 66.0, -1.0, 1.0), floor((vP.y + 14.3) / 4.94 + 0.5)) * exp(-(1.0 - to) * 5.0) * 0.8 : vec3(0.0);
  gl_FragColor = vec4(base * (diff + moonOn(N) * 3.14 + uSkyLight + spill * 3.0 + uSunCol * max(dot(N, uSunDir), 0.0)) * 0.3183 * 1.6 + spec * mix(0.22, 0.05, rust), 1.0);
}`;
const CURTAIN = `${COMMON} varying vec3 vW; varying vec2 vKind; void main() { if (vW.y < uClipY) discard; gl_FragColor = vec4(curtain(vW.xy, int(vKind.x + 0.5)), 1.0); }`;
const MOUTH = `${COMMON} varying vec3 vW; varying vec2 vKind; void main() { if (vW.y < uClipY) discard; int i = int(vKind.x + 0.5); gl_FragColor = vec4(uFall[i] * 2.6 * mix(0.55, 1.2, vKind.y) + dot(uFall[i], vec3(0.33)) * 0.8, 1.0); }`;
const PLAIN = 'attribute vec2 aKind; varying vec3 vW; varying vec2 vKind; void main() { vW = position; vKind = aKind; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }';

const STAFF_VERT = `attribute vec2 aKind; ${COMMON} ${NOTE} varying vec3 vC, vW; void main() { vW = position; vec3 c = lines(aKind.x, aKind.y); vC = c * 5.0 + pow(max(c.r, max(c.g, c.b)), 2.0) * 0.5; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const FLAT = 'varying vec3 vC, vW; uniform float uClipY; void main() { if (vW.y < uClipY) discard; gl_FragColor = vec4(vC, 1.0); }';
/** Street lamps on the crest and work lamps on the walkways, and lorries that still cross the dam at night. */
const LAMP_VERT = /* glsl */ `
attribute vec4 iLamp; attribute vec2 iKind; uniform vec4 uCrest; uniform float uTime; uniform vec2 uHead; varying vec3 vC, vW;
float h1(float x) { return fract(sin(x * 91.7) * 4375.5); }
void main() {
  vec3 p = iLamp.xyz, c = vec3(9.0, 5.0, 2.2); float s = iLamp.w;
  if (iKind.x < 0.5) { float run = fract(iKind.y * 3.0 - uCrest.y); c *= mix(1.0, 0.15 + 3.2 * exp(-run * 5.0), uCrest.x); }
  else if (iKind.x < 1.5) c *= mix(0.8, 0.1 + 3.0 * step(0.8, h1(iKind.y * 57.0 + floor(uCrest.w * 8.0))), uCrest.z);
  else { float a = (fract(iKind.y + uTime * 0.012 * (0.7 + 0.6 * h1(iKind.y))) - 0.5) * 1.9 * (h1(iKind.y + 3.0) > 0.5 ? 1.0 : -1.0), r = ${f1(DAM.r)} + 4.0; p = vec3(r * sin(a), 182.4, ${f1(DAM.cz)} - r * cos(a)); c = h1(iKind.y + 5.0) > 0.45 ? vec3(12.0, 11.0, 9.0) : vec3(9.0, 0.6, 0.3); }
  vW = p + position * s; vC = c; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;

const MIST_VERT = /* glsl */ `
${COMMON}
attribute vec4 iAt; attribute vec2 iOf; varying vec2 vP; varying vec4 vC; varying float vS; varying vec3 vW;
void main() {
  int i = int(iOf.x + 0.5); float seed = iOf.y, t = fract(uHead.y * (0.06 + 0.03 * seed) + seed * 7.0), flow = flowAt(i, 5.5);
  vec3 c = iAt.xyz + vec3(3.0 * sin(uHead.y * 0.2 + seed * 9.0) * t, t * (10.0 + 16.0 * flow), t * (12.0 + 20.0 * seed)); float s = iAt.w * (0.5 + 1.1 * t);
  vec3 L, E, sum = uFall[i] * 0.95 * exp(-t * 0.8) + uGlow[2] * 0.05 + moonOn(vec3(0.0, 1.0, 0.0)) + uSkyLight * 0.4; float slot; for (int q = 0; q < uPointCount; q++) sum += pointAt(q, c, L) * 0.12; FOR_LIGHTS(c, if (spotAt(li, c, vec3(0.0), L, E, slot)) sum += E * 0.04;) sum = sum / (1.0 + 0.2 * max(sum.r, max(sum.g, sum.b)));
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(0.0, 1.0, 0.0);
  vP = position.xy; vS = seed; vW = c + (right * position.x + up * position.y * 0.8) * s; vC = vec4(sum, 0.8 * sin(3.1416 * pow(t, 0.6)) * (0.25 + 0.75 * min(flow, 1.3)) * smoothstep(8.0, 40.0, distance(c, cameraPosition)));
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
const MIST = /* glsl */ `
precision highp sampler3D; uniform sampler3D uNoise; uniform vec2 uHead; uniform float uClipY; varying vec2 vP; varying vec4 vC; varying float vS; varying vec3 vW;
void main() {
  if (vW.y < uClipY) discard;
  vec3 q = vW * vec3(0.02, 0.016, 0.02) - vec3(0.0, uHead.y * 0.03, 0.0); vec2 w = texture(uNoise, q * 1.3 + vS).rg, b = vP + 0.9 * (w - 0.5); float r = dot(b, b), n = w.r * 0.55 + texture(uNoise, q * 3.4).r * 0.45, soft = max(0.0, 1.0 - r);
  gl_FragColor = vec4(vC.rgb, vC.a * soft * soft * smoothstep(1.0, 0.7, dot(vP, vP)) * smoothstep(0.34, 0.66, n) * 1.5 * smoothstep(0.0, 6.0, vW.y));
}`;

const GOLD: RGB = [1, 0.44, 0.12], ICE: RGB = [0.42, 0.7, 1], WARM: RGB = [1, 0.56, 0.24], PALE: RGB = [1, 0.8, 0.6];
/** Warm and cold falls, as in the model. */
const TONE = [1, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 1];
const PIER_STEPS = [[-100, -80, 52], [-80.5, -71.5, 44], [-72, -64, 30], [-64.5, -57.5, 15]];

export function falls(shared: Uniforms, w: Falls): VenueScene {
  const root = new THREE.Group(), low: THREE.Object3D[] = [], vec3s = (n: number) => ({ value: Array.from({ length: n }, () => new THREE.Vector3()) }), vec4s = (n: number) => ({ value: Array.from({ length: n }, () => new THREE.Vector4()) }), N = DAM.falls;
  const past = new Float32Array(256 * N).fill(0.5), flowTex = new THREE.DataTexture(past, 256, N, THREE.RedFormat, THREE.FloatType); flowTex.needsUpdate = true;
  const u: Uniforms = { ...shared, uFlow: { value: flowTex }, uHead: { value: new THREE.Vector2() }, uFall: vec3s(N), uGlow: vec3s(5), uWarm: { value: new THREE.Vector3() }, uCool: { value: new THREE.Vector3() }, uOpen: { value: [0, 0, 0, 0, 0] }, uRing: vec4s(4), uRingC: vec3s(4), uFace: { value: new THREE.Vector4() }, uNote: vec4s(4), uNoteAt: vec4s(4), uBreath: { value: new THREE.Vector4() }, uCrest: { value: new THREE.Vector4() }, uLand: { value: Array.from({ length: N }, (_, i) => { const p = landing(i); return new THREE.Vector4(p[0], p[2], 0, 0); }) } };
  const add = (g: THREE.BufferGeometry, vertexShader: string, fragmentShader: string, order: number, o: Partial<THREE.ShaderMaterialParameters> = {}) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader, fragmentShader, ...o })); m.frustumCulled = false; m.renderOrder = order; root.add(m); return m; };
  const make = (pos: number[], idx: number[] | null, extra: Record<string, [number[], number]> = {}) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); for (const [k, [v, n]] of Object.entries(extra)) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); if (idx) g.setIndex(idx); return g; };
  const sheet = (nu: number, nv: number, at: (u: number, v: number) => void) => { const idx: number[] = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) at(i / nu, j / nv); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; idx.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); } return idx; };

  // The face of the dam.
  { const pos: number[] = [], at: number[] = [], idx = sheet(150, 24, (p, v) => { const a = (p - 0.5) * 2.2, y = v * DAM.h; pos.push(...onDam(a, y)); at.push(a, y); }), g = make(pos, idx, { aAt: [at, 2] }); g.computeVertexNormals(); add(g, 'attribute vec2 aAt; varying vec3 vW, vN; varying vec2 vAt; void main() { vW = position; vN = normal; vAt = aAt; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', DAM_FACE, 5); }
  // The valley. Finer towards the middle, where people stand.
  { const pos: number[] = [], idx = sheet(260, 230, (p, v) => { const q = p * 2 - 1, x = 420 * (0.45 * q + 0.55 * q * Math.abs(q) ** 1.6), z = 340 - 730 * v; pos.push(x, w.land(x, z), z); }), g = make(pos, idx); g.computeVertexNormals(); add(g, 'varying vec3 vW, vN; void main() { vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', ROCK.replace('void main() {', 'void main() { if (vW.y < uClipY) discard;'), 7); }

  // Water: the pool and channel, the floors of the four outer bays, and five steps down from each.
  { const pos: number[] = [], kind: number[] = [], quad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3, k: number, s0 = 0, s1 = 0) => { [a, b, c, a, c, d].forEach((p, q) => { pos.push(...p); kind.push(k, q === 0 || q === 1 || q === 3 ? s1 : s0); }); };
    quad([-150, w.water, -34.4], [150, w.water, -34.4], [150, w.water, -230], [-150, w.water, -230], 0);
    for (const i of [-2, -1, 1, 2]) { const x0 = i * GATES.bay - 11, x1 = i * GATES.bay + 11, S = GATES.sill, n = 5, dy = (S - w.water) / n; quad([x0, S, -57], [x1, S, -57], [x1, S, GATES.back], [x0, S, GATES.back], 1);
      for (let k = 0; k < n; k++) { const z = -57 + k * 1.4, y = S - k * dy; quad([x0, y - dy, z + 0.4], [x1, y - dy, z + 0.4], [x1, y, z], [x0, y, z], 2, k * 1.8, k * 1.8 + 0.8); if (k < n - 1) quad([x0, y - dy, z + 1.4], [x1, y - dy, z + 1.4], [x1, y - dy, z + 0.4], [x0, y - dy, z + 0.4], 2, k * 1.8 + 0.8, k * 1.8 + 1.8); } }
    low.push(add(make(pos, null, { aKind: [kind, 2] }), PLAIN, WATER, 8, { side: THREE.DoubleSide })); }

  // Walls of lit water behind the gates, and the mouths the falls come from.
  { const pos: number[] = [], kind: number[] = [], m: number[] = [], mk: number[] = []; for (let i = 0; i < 5; i++) { const x = (i - 2) * GATES.bay, h = 13.4; for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { pos.push(x + a * h, 2 + b * 50, GATES.back); kind.push(i, 0); } }
    for (let i = 0; i < N; i++) { const a = fallAt(i), h = DAM.half; for (const [p, q] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { m.push(...onDam(a + p * h, 149 + q * 16, 0.5)); mk.push(i, q); } }
    add(make(pos, null, { aKind: [kind, 2] }), PLAIN, CURTAIN, 6, { side: THREE.DoubleSide }); add(make(m, null, { aKind: [mk, 2] }), PLAIN, MOUTH, 6, { side: THREE.DoubleSide }); }

  // Five gates: a curved skin with seven girders, each with a line of light along it, and the arms that carry it.
  { const at: number[] = [], nor: number[] = [], is: number[] = [], P = GATES, H = P.width / 2;
    const quad = (i: number, c: Vec3[], n: Vec3, e: number, row: number) => { for (const k of [0, 1, 2, 0, 2, 3]) { at.push(...c[k]); nor.push(...n); is.push(i, e, row); } };
    const bar = (i: number, x0: number, x1: number, r0: number, r1: number, t0: number, t1: number, e = 0, row = 0) => { quad(i, [[x0, r1, t0], [x1, r1, t0], [x1, r1, t1], [x0, r1, t1]], [0, 1, 0], e, row); quad(i, [[x0, r0, t1], [x1, r0, t1], [x1, r1, t1], [x0, r1, t1]], [0, 0, 1], e, row); quad(i, [[x0, r0, t0], [x1, r0, t0], [x1, r1, t0], [x0, r1, t0]], [0, 0, -1], e, row); for (const [x, s] of [[x0, -1], [x1, 1]] as const) quad(i, [[x, r0, t0], [x, r1, t0], [x, r1, t1], [x, r0, t1]], [s, 0, 0], e, row); };
    for (let i = 0; i < 5; i++) {
      for (let k = 0; k < 16; k++) { const t0 = lerp(P.from, P.to, k / 16), t1 = lerp(P.from, P.to, (k + 1) / 16); quad(i, [[-H, P.r, t0], [H, P.r, t0], [H, P.r, t1], [-H, P.r, t1]], [0, 1, 0], 0, -1); }
      for (let r = 0; r < 7; r++) { const t = -0.55 + r * 0.19; bar(i, -H, H, P.r, P.r + 0.95, t - 0.016, t + 0.016, 0, r); bar(i, -H + 0.5, H - 0.5, P.r + 0.55, P.r + 0.98, t - 0.0235, t - 0.0165, 1, r); }
      for (const x of [-7, 0, 7]) bar(i, x - 0.25, x + 0.25, P.r, P.r + 0.6, P.from, P.to); for (const x of [-H + 1, H - 1.6]) for (const t of [-0.35, 0.3]) bar(i, x, x + 0.6, 3, P.r, t - 0.02, t + 0.02);
    }
    const g = make(at, null, { aAt: [at, 3], aN: [nor, 3], aIs: [is, 3] }); add(g, GATE_VERT, GATE, 4, { side: THREE.DoubleSide }); }
  // Lines of light down the stepped noses of the piers, along the bridge and around the deck.
  { const pos: number[] = [], kind: number[] = [], rod = (c: Vec3, s: Vec3, row: (y: number) => number) => { const g = new THREE.BoxGeometry(...s, 1, Math.max(1, Math.round(s[1] / 4)), 1).translate(...c).toNonIndexed(), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); kind.push(clamp(c[0] / 66, -1, 1), row(p.getY(i))); } };
    for (let i = -3; i < 3; i++) { const x = (i + 0.5) * GATES.bay; for (const [a, b] of [[1, 15], [16.4, 29.6], [31.4, 43.4]] as const) { const front = [...PIER_STEPS].reverse().find((q) => q[2] >= b)![1]; rod([x, (a + b) / 2, front + 0.14], [0.5, b - a, 0.24], (y) => y / 7.5); } }
    rod([0, 3.8, -34.9], [27, 0.12, 0.12], () => 0); for (const s of [-1, 1]) rod([s * 14.94, 3.8, -46], [0.12, 0.12, 22], () => 0); rod([0, 5.8, -41.4], [14, 0.12, 0.12], () => 1);
    for (let i = -2; i <= 2; i++) rod([i * GATES.bay, 57.3, -82.9], [22, 0.16, 0.16], () => 8);
    add(make(pos, null, { aKind: [kind, 2] }), STAFF_VERT, FLAT, 3); }

  // Lamps on the dam.
  { const P: number[] = [], K: number[] = []; for (let i = -36; i <= 36; i++) { const p = onDam(i * 0.03, DAM.h, 0.4); P.push(p[0], p[1] + 8, p[2], 1); K.push(0, (i + 36) / 72); } GALLERIES.forEach((y) => { const am = 0.5 + y / 330; for (let k = -Math.floor(am / LAMP_GAP); k <= am / LAMP_GAP; k++) { P.push(...onDam(k * LAMP_GAP, y + 0.8, 3), 0.7); K.push(1, Math.abs(k * 0.037 + y * 0.011)); } }); for (let i = 0; i < 9; i++) { P.push(0, 0, 0, 0.9); K.push(2, hash(i, 3)); }
    const g = new THREE.InstancedBufferGeometry(), b = new THREE.BoxGeometry(1, 0.6, 1); g.index = b.index; g.setAttribute('position', b.getAttribute('position')); g.setAttribute('iLamp', new THREE.InstancedBufferAttribute(new Float32Array(P), 4)); g.setAttribute('iKind', new THREE.InstancedBufferAttribute(new Float32Array(K), 2)); g.instanceCount = K.length / 2; add(g, LAMP_VERT, FLAT, 4); }

  // Twelve falls, and mist where they land.
  { const at: number[] = [], pos: number[] = [], idx: number[] = [], A = 8, D = 56; for (let i = 0; i < N; i++) { const o = pos.length / 3; for (let j = 0; j <= D; j++) for (let k = 0; k <= A; k++) { pos.push(0, 0, 0); at.push(i, (k / A) * 2 - 1, (DAM.lip + 2) * (j / D) ** 1.35); } for (let j = 0; j < D; j++) for (let k = 0; k < A; k++) { const a = o + j * (A + 1) + k; idx.push(a, a + 1, a + A + 1, a + 1, a + A + 2, a + A + 1); } }
    add(make(pos, idx, { aFall: [at, 3] }), FALL_VERT, FALL, 11, { transparent: true, depthWrite: false, side: THREE.DoubleSide }); }
  { const P: number[] = [], K: number[] = []; for (let i = 0; i < N; i++) { const p = landing(i); for (let k = 0; k < 3; k++) { P.push(p[0] + 10 * (hash(i, k + 11) - 0.5), 3 + k * 3, p[2] + 6 * k - 4, 20 + 12 * hash(i, k + 21)); K.push(i, hash(i, k + 31)); } }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iAt', new THREE.InstancedBufferAttribute(new Float32Array(P), 4)); g.setAttribute('iOf', new THREE.InstancedBufferAttribute(new Float32Array(K), 2)); g.instanceCount = K.length / 2; low.push(add(g, MIST_VERT, MIST, 12, { transparent: true, depthWrite: false, side: THREE.DoubleSide })); }

  const lamps: Lamp[] = [...[-2, -1, 0, 1, 2].map((i) => ({ x: i * GATES.bay, y: 15, z: -58, radius: 12, r: 0, g: 0, b: 0 })), ...[-66, 0, 66].map((x) => ({ x, y: 46, z: -142 + 18 * Math.abs(x / 66), radius: 26, r: 0, g: 0, b: 0 })), ...[-1, 1].map((s) => ({ x: s * 80, y: 26, z: -46, radius: 14, r: 0, g: 0, b: 0 })), ...w.towers.map(([x, y, z]) => ({ x, y, z, radius: 12, r: 0, g: 0, b: 0 }))];
  const flow = Array.from({ length: N }, () => 0.5), glow = Array.from({ length: N }, () => 0.5), open = [0, 0, 0, 0, 0], rings: { age: number; key: string; at: number; c: RGB }[] = [], P = { bars: 0, panels: 0, climb: 0, crest: 0, spark: 0, gate: 0 };
  const ease = (from: number, to: number, dt: number, up: number, down: number) => from + (to - from) * (1 - Math.exp(-dt / (to > from ? up : down)));
  const place = (code: string) => { for (const row of KEY_ROWS) { const i = row.indexOf(code); if (i >= 0) return ((i + 0.5) / row.length) * 2 - 1; } return 0; };
  let now = 0, head = 0;
  return {
    root, lamps, low,
    model() {
      const out: ReturnType<NonNullable<VenueScene['model']>> = [], tri = (a: Vec3, b: Vec3, c: Vec3, k: RGB, kind: 'plain' | 'cloth' = 'plain') => out.push({ t: [...a, ...b, ...c], c: k, kind }), quad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3, k: RGB) => { tri(a, b, c, k); tri(a, c, d, k); };
      const A = 0.62, n = 44; for (let i = 0; i < n; i++) for (let j = 0; j < 9; j++) { const a0 = lerp(-A, A, i / n), a1 = lerp(-A, A, (i + 1) / n), y0 = j * 20, y1 = y0 + 20, k = 0.4 + 0.1 * hash(i, j); quad(onDam(a0, y0), onDam(a1, y0), onDam(a1, y1), onDam(a0, y1), [k, k * 0.96, k * 0.9]); }
      for (let i = 0; i < N; i++) { const a = fallAt(i), n0: Vec3 = [-Math.sin(a), 0, Math.cos(a)], c: RGB = TONE[i] ? [1, 0.62, 0.3] : [0.6, 0.82, 1], p = (s: number, d: number): Vec3 => { const q = onDam(a + s * DAM.half * 1.05, DAM.lip), o = DAM.out + DAM.speed * fallTime(d); return [q[0] + n0[0] * o, DAM.lip - d, q[2] + n0[2] * o]; }; for (let k = 0; k < 8; k++) quad(p(-1, k * 18.7), p(1, k * 18.7), p(1, (k + 1) * 18.7), p(-1, (k + 1) * 18.7), c); out.push({ line: [new THREE.Vector3(...p(0, 4)), new THREE.Vector3(...p(0, 60))], c, kind: 'lamp' }); }
      for (let i = 0; i < 5; i++) { const x = (i - 2) * GATES.bay, H = GATES.width / 2, p = (s: number, t: number, r = GATES.r): Vec3 => [x + s * H, GATES.axle[i] + r * 0.95 * Math.sin(t), GATES.z - 22 + r * Math.cos(t)]; for (let k = 0; k < 8; k++) quad(p(-1, lerp(GATES.from, GATES.to, k / 8)), p(1, lerp(GATES.from, GATES.to, k / 8)), p(1, lerp(GATES.from, GATES.to, (k + 1) / 8)), p(-1, lerp(GATES.from, GATES.to, (k + 1) / 8)), [0.2, 0.21, 0.22]); for (let r = 0; r < 7; r += 2) out.push({ line: [new THREE.Vector3(...p(-0.95, -0.55 + r * 0.19, 27)), new THREE.Vector3(...p(0.95, -0.55 + r * 0.19, 27))], c: [1, 0.55, 0.22], kind: 'lamp' }); }
      quad([-95, 0.4, -34], [95, 0.4, -34], [95, 0.4, -200], [-95, 0.4, -200], [0.05, 0.1, 0.12]);
      return out;
    },
    update(x) {
      const pal = AMBIENCES[x.ambience].colors.map((h) => hexToLinear(h)), dt = Math.min(x.dt, 0.05), held = x.voices.filter((v) => v.env > 0.01), before = Math.floor(now * 32); now += dt; head = now * 32;
      const of = (...ids: string[]) => held.reduce((m, v) => (ids.includes(v.anim.id) ? Math.max(m, v.releasing ? v.env * 0.6 : 1) : m), 0);
      const all = of('fan', 'cross', 'hit', 'confetti', 'fireworks'), wave = of('wave', 'breathe'), turn = of('tornado', 'swirl', 'spiral', 'circle'), left = of('sweepLeft'), right = of('sweepRight'), notes = held.slice(-4), hot = x.own ? WARM : pal[0], cold = x.own ? ICE : pal[2 % pal.length], c12 = x.level;
      for (let i = 0; i < N; i++) {
        const s = (i - 5.5) / 5.5; let t = 0.42 + 0.2 * x.energy + 0.1 * Math.sin(x.beat * 0.7854 + i * 1.7);
        const band = (at: number, w: number) => Math.exp(-(((s - at) / w) ** 2)), swing = (q: number) => ((q % 1) + 1) % 1;
        if (wave) t = lerp(t, 0.12 + 1.5 * (0.5 + 0.5 * Math.sin(s * 4.5 - x.beat * 1.5708)) ** 2, wave); if (turn) t = lerp(t, 0.1 + 1.6 * (band(Math.sin(x.beat * 0.7854) * 1.05, 0.3) + band(-Math.sin(x.beat * 0.7854) * 1.05, 0.3)), turn);
        if (left) t = lerp(t, 0.08 + 1.8 * band(1.3 - 2.6 * swing(x.beat / 4), 0.28), left); if (right) t = lerp(t, 0.08 + 1.8 * band(-1.3 + 2.6 * swing(x.beat / 4), 0.28), right);
        for (const v of notes) if (!['wave', 'breathe', 'tornado', 'swirl', 'spiral', 'circle', 'sweepLeft', 'sweepRight'].includes(v.anim.id)) t += v.env * 1.05 * band(place(v.code), 0.2);
        t = lerp(t, 1.7, all); flow[i] = ease(flow[i], Math.min(t, 1.8), dt, 0.13, 0.4); glow[i] = ease(glow[i], t, dt, 0.05, 0.3);
        const c = x.own ? (TONE[i] ? GOLD : ICE) : pal[TONE[i] ? 0 : 1 + (i % (pal.length - 1 || 1))] ?? pal[0], k = c12 * (0.3 + 1.0 * glow[i]); u.uFall.value[i].set(c[0] * k, c[1] * k, c[2] * k);
        for (let q = before + 1; q <= Math.floor(head); q++) past[i * 256 + (q % 256)] = flow[i];
        past[i * 256 + ((Math.floor(head) + 1) % 256)] = flow[i];
      }
      flowTex.needsUpdate = true; u.uHead.value.set(head % 256, now);
      // The gates swing open on the hard keys; a little, near any other key.
      P.gate = ease(P.gate, of('fan', 'hit', 'blinders', 'flames', 'co2', 'cross'), dt, 0.22, 0.9); const mid: RGB = [0, 0, 0];
      for (let i = 0; i < 5; i++) { let k = 0; for (const v of notes) k += v.env * Math.exp(-((place(v.code) - (i - 2) / 2) ** 2) * 7); open[i] = ease(open[i], 0.02 + 0.36 * P.gate + 0.1 * Math.min(1, k), dt, 0.16, 0.7); u.uOpen.value[i] = open[i];
        const c = i === 2 ? (x.own ? PALE : hot) : hot, g = c12 * (0.55 + 0.45 * x.energy + 0.9 * Math.min(1, k) + 0.9 * P.gate) * (i === 2 ? 1.25 : 1); u.uGlow.value[i].set(c[0] * g * 1.7, c[1] * g * 1.7, c[2] * g * 1.7); const l = lamps[i], q = 1600 * g; l.r = c[0] * q; l.g = c[1] * q; l.b = c[2] * q; }
      for (let j = 0; j < 3; j++) { mid.fill(0); for (let i = 0; i < 4; i++) { const f = u.uFall.value[j * 4 + i] as THREE.Vector3; mid[0] += f.x; mid[1] += f.y; mid[2] += f.z; } const l = lamps[5 + j], q = 5200; l.r = mid[0] * q; l.g = mid[1] * q; l.b = mid[2] * q; }
      for (const j of [8, 9]) { const l = lamps[j], q = 2600 * c12 * (0.5 + 0.7 * x.energy + 0.6 * P.gate); l.r = cold[0] * q; l.g = cold[1] * q; l.b = cold[2] * q; }
      for (let j = 10; j < lamps.length; j++) { const l = lamps[j], c = j % 2 ? hot : cold, q = c12 * (420 + 900 * x.energy + 900 * P.gate); l.r = c[0] * q; l.g = c[1] * q; l.b = c[2] * q; }
      // What is painted on the wall.
      for (const r of rings) r.age += dt; for (let i = rings.length - 1; i >= 0; i--) if (rings[i].age > 3.6) rings.splice(i, 1);
      for (const v of held) if (['pulse', 'hit', 'blinders', 'co2', 'flames', 'fan'].includes(v.anim.id) && !v.releasing) { const n = Math.floor(v.travel * (v.anim.id === 'pulse' ? 1 : 0.5)), key = `${v.order}${v.anim.id}${n}`; if (!rings.some((r) => r.key === key)) { rings.push({ age: 0, key, at: place(v.code), c: rings.length % 2 ? cold : hot }); if (rings.length > 4) rings.shift(); } }
      for (let i = 0; i < 4; i++) { const r = rings[i]; if (r) { u.uRing.value[i].set(r.at * 105, 88, r.age * 92, c12 * Math.exp(-r.age * 0.85) * smooth(0, 0.08, r.age)); u.uRingC.value[i].set(...r.c); } else u.uRing.value[i].set(0, 0, 0, 0); }
      P.bars = ease(P.bars, Math.max(of('chase', 'oddEven'), 0.8 * Math.max(left, right)), dt, 0.1, 0.4); P.panels = ease(P.panels, of('sparkle', 'randomStrobe', 'sparks'), dt, 0.08, 0.35); P.crest = ease(P.crest, of('chase', 'oddEven', 'tornado', 'swirl', 'spiral', 'circle'), dt, 0.15, 0.5); P.spark = ease(P.spark, of('sparkle', 'sparks'), dt, 0.1, 0.4);
      const up = held.find((v) => v.anim.id === 'rise' && !v.releasing); P.climb = up ? 1 + ((x.beat / 4) % 1) * 200 : 0;
      u.uFace.value.set(P.bars * c12, (left > right ? -1 : 1) * x.beat * 0.25, P.panels * c12, P.climb); u.uCrest.value.set(P.crest, x.beat * 0.5, P.spark, now % 512);
      u.uWarm.value.set(...hot); u.uCool.value.set(...cold); u.uBreath.value.set(x.beat, Math.min(1, x.energy * 1.3), c12, 0);
      for (let i = 0; i < 4; i++) { const v = notes[i], c = x.own ? (i % 2 ? PALE : WARM) : pal[i % pal.length], k = v ? v.env * c12 : 0; u.uNote.value[i].set(c[0] * k, c[1] * k, c[2] * k, 0); u.uNoteAt.value[i].set(v ? place(v.code) : 0, v ? v.travel + 0.001 : 0, 0, 0); }
    },
    dispose() { flowTex.dispose(); },
  };
}
