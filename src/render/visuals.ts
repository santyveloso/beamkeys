/** What the LED screens show: one shared canvas, drawn by a shader, that every panel cuts a piece from. */
import * as THREE from 'three';
import { FULLSCREEN_VERT } from './glsl';
import type { Uniforms } from './lit';
import { PACKED } from './post';

export const VISUAL_W = 1024;
export const VISUAL_H = 512;

const FRAG = /* glsl */ `
precision highp sampler3D;
varying vec2 vUv;
uniform sampler3D uNoise;
uniform float uTime, uBeat, uEnergy, uLevel;
uniform int uVisualId;
uniform vec3 uPalette[6];
uniform int uPaletteCount;
vec3 pal(float x) { x = fract(x) * float(uPaletteCount); int i = int(x); return mix(uPalette[i], uPalette[(i + 1) % uPaletteCount], smoothstep(0.0, 1.0, fract(x))); }
float n3(vec2 p, float z) { return texture(uNoise, vec3(p, z)).r; }
float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
vec2 h2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float line(float d, float w) { float a = fwidth(d) + 1e-4; return 1.0 - smoothstep(w, w + a * 1.5, abs(d)); }
void main() {
  vec2 p = (vUv - 0.5) * vec2(2.0, 1.0);
  float t = uTime, kick = exp(-fract(uBeat) * 3.5), bar = uBeat * 0.25;
  vec3 c = vec3(0.0);
  if (uVisualId == 0) { // ice: cracks of light racing through black ice
    vec2 q = p * 1.1 + 0.12 * (vec2(n3(p * 0.9, t * 0.02), n3(p.yx * 0.9 + 0.4, t * 0.02)) - 0.5);
    float r1 = abs(n3(q * 0.8, 0.2 + t * 0.012) - 0.5), r2 = abs(n3(q * 1.3 + 0.3, 0.7 + t * 0.02) - 0.5);
    float run = smoothstep(0.35, 0.0, abs(fract(length(p - vec2(0.0, -0.4)) * 0.55 - uBeat * 0.25) - 0.5)), core = smoothstep(0.011, 0.0, r1), glow = smoothstep(0.09, 0.0, r1);
    c = uPalette[0] * core * (0.35 + 1.5 * run) + uPalette[2] * glow * glow * (0.12 + 0.7 * run) + uPalette[1] * smoothstep(0.012, 0.0, r2) * run * 0.6;
  } else if (uVisualId == 1) { // fire: rolling flames
    float y = vUv.y, w = n3(vec2(p.x * 0.7, y * 0.5 - t * 0.22), t * 0.05), v = n3(vec2(p.x * 1.6 + w * 0.4, y * 0.9 - t * 0.5), t * 0.09);
    float f = smoothstep(0.32, 0.78, v + 0.32 - y * 0.55);
    c = mix(uPalette[1] * 0.6, uPalette[0], f) * f * 1.5 + uPalette[2] * smoothstep(0.75, 1.0, f) * 1.2;
  } else if (uVisualId == 2) { // neon: endless corridor of frames
    vec2 q = abs(p); float r = max(q.x * 0.62, q.y) + 1e-3, z = 0.8 / r + t * 0.9;
    float k = fract(z), ring = smoothstep(0.86, 0.93, k) * smoothstep(1.0, 0.97, k);
    c = pal(floor(z) * 0.31) * ring * smoothstep(0.0, 0.25, r) * (1.2 + kick) + pal(0.4) * line(abs(q.x * 0.62 - q.y), 0.004) * 0.5 * r;
    c += pal(z * 0.05) * 0.05;
  } else if (uVisualId == 3) { // gold: falling light curtain
    float x = p.x * 26.0, id = floor(x), s = 0.15 + 0.5 * h1(id), y = fract(vUv.y * (0.5 + h1(id + 3.0)) + t * s + h1(id + 9.0));
    float d = smoothstep(0.5, 0.0, abs(fract(x) - 0.5)) * pow(y, 5.0);
    c = pal(h1(id)) * d * 1.8 + uPalette[1] * 0.05 * (1.0 + sin(p.x * 3.0 + t));
  } else if (uVisualId == 4) { // rainbow: ribbons of colour folding over each other
    for (int i = 0; i < 6; i++) {
      float k = float(i), y = 0.34 * sin(p.x * (1.6 + 0.35 * k) + t * (0.5 + 0.07 * k) + k * 1.7) * cos(p.x * 0.7 - t * 0.21 + k), w = 0.012 + 0.05 * (0.5 + 0.5 * sin(p.x * 2.3 + k * 2.0 + t * 0.6)), d = abs(p.y - y);
      c += uPalette[i % uPaletteCount] * (smoothstep(w, w * 0.4, d) * (0.55 + 0.7 * kick) + 0.05 * exp(-d * 9.0));
    }
  } else if (uVisualId == 5) { // ocean: caustics
    vec2 q = p * 2.4; float v = 0.0;
    for (int i = 0; i < 4; i++) { q += 0.32 * sin(q.yx * 2.1 + t * (0.5 + 0.12 * float(i)) + float(i)); v += 1.0 / (0.06 + abs(sin(q.x + q.y))); }
    v = pow(v * 0.028, 1.7); c = mix(uPalette[1] * 0.12, uPalette[0], clamp(v, 0.0, 1.0)) + uPalette[2] * smoothstep(0.7, 1.6, v);
  } else if (uVisualId == 6) { // acid: melting blobs
    float v = 0.0; for (int i = 0; i < 7; i++) { float k = float(i); vec2 o = vec2(sin(t * (0.3 + k * 0.07) + k * 2.0) * 0.9, cos(t * (0.4 + k * 0.05) + k * 1.3) * 0.36); v += 0.035 / (dot(p - o, p - o) + 0.01); }
    float b = fract(v * 0.55 - t * 0.15);
    c = pal(floor(v * 0.55 - t * 0.15) * 0.37) * smoothstep(0.0, 0.08, b) * smoothstep(0.55, 0.45, b);
  } else if (uVisualId == 7) { // red: shockwaves on the beat
    float r = length(p), a = atan(p.y, p.x);
    for (int i = 0; i < 3; i++) { float k = fract(uBeat * 0.5) + float(i) * 0.5 - 0.5; c += pal(float(i) * 0.3) * smoothstep(0.09, 0.0, abs(r - k)) * (1.2 - k) * step(0.0, k); }
    c += uPalette[2] * 0.5 * smoothstep(0.35, 0.65, n3(vec2(a * 0.32, r * 0.4 - t * 0.12), t * 0.03)) * smoothstep(1.3, 0.2, r);
  } else if (uVisualId == 8) { // violet: kaleidoscope
    float r = length(p), a = abs(mod(atan(p.y, p.x) + t * 0.08, 0.7854) - 0.3927); vec2 k = vec2(cos(a), sin(a)) * r;
    float v = n3(k * 0.9 + vec2(-t * 0.05, 0.0), t * 0.04), w = abs(fract(v * 5.0) - 0.5);
    c = pal(v * 1.6 + bar * 0.2) * smoothstep(0.28, 0.02, w) * (0.5 + 0.8 * kick);
  } else { // white: architectural scan lines
    float a = line(fract(p.x * 1.5 - t * 0.12) - 0.5, 0.012) + line(fract(p.y * 3.0 + t * 0.1) - 0.5, 0.012);
    float b = step(0.82, h1(floor(vUv.x * 32.0) + floor(uBeat) * 13.0)) * exp(-fract(uBeat) * 2.0);
    c = uPalette[0] * (a * 0.9 + b * 0.8 + 0.02);
  }
  gl_FragColor = vec4(c * uLevel * (0.75 + 0.6 * uEnergy), 1.0);
}`;

export class Visuals {
  readonly target = new THREE.WebGLRenderTarget(VISUAL_W, VISUAL_H, { ...PACKED, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  readonly material: THREE.ShaderMaterial;
  constructor(noise: THREE.Texture, time: THREE.IUniform) {
    this.material = new THREE.ShaderMaterial({
      uniforms: { uNoise: { value: noise }, uTime: time, uBeat: { value: 0 }, uEnergy: { value: 0 }, uLevel: { value: 1 }, uVisualId: { value: 0 }, uPalette: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) }, uPaletteCount: { value: 3 } },
      vertexShader: FULLSCREEN_VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false,
    });
  }
}

/** LED surface. Close up you see individual diodes; far away they fade out before they can shimmer. */
export function createScreenMaterial(shared: Uniforms) {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uMeters: { value: new THREE.Vector2(1, 1) }, uBright: shared.uScreenLevel, uMedia: { value: null }, uUseMedia: { value: 0 }, uMediaFit: { value: new THREE.Vector2(1, 1) }, uBulbs: { value: 0 } },
    vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vW, vN; void main() { vUv = uv; vec4 p = modelMatrix * vec4(position, 1.0); vW = p.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uVisual, uMedia; uniform vec4 uRect; uniform vec2 uMeters; uniform vec2 uMediaFit; uniform float uBright, uUseMedia, uBulbs, uBeat; uniform vec3 uSkyLight; varying vec2 vUv; varying vec3 vW, vN;
      void main() {
        const float PITCH = 0.03;
        if (uBulbs > 0.5 && uUseMedia < 0.5) {
          // A wall of big round lamps in front of a pale pink film: each lamp is one pixel of the picture.
          vec2 n = floor(uMeters / 1.09 + 0.5), g = vUv * n, id = floor(g), f = (g - id - 0.5) * uMeters / n; float d = length(f), aa = fwidth(g.x) * 1.1 + 0.01;
          vec3 pic = textureLod(uVisual, mix(uRect.xy, uRect.zw, (id + 0.5) / n), 3.0).rgb, haze = textureLod(uVisual, mix(uRect.xy, uRect.zw, vUv), 5.0).rgb;
          float h = fract(sin(dot(id, vec2(12.9, 78.2))) * 4375.8), beat = 0.8 + 0.35 * exp(-fract(uBeat + h * 0.15) * 3.0); vec3 warm = vec3(1.0, 0.8, 0.6);
          vec3 lamp = (warm * 4.6 * beat + pic * 5.5) * uBright, film = vec3(0.95, 0.46, 0.46) * (uSkyLight * 0.4 + (0.22 + haze * 1.6 + 0.24 * beat) * uBright);
          float disc = 1.0 - smoothstep(0.27 - aa, 0.27 + aa, d), ring = (1.0 - smoothstep(0.33 - aa, 0.33 + aa, d)) - disc, facing = max(dot(normalize(vN), normalize(cameraPosition - vW)), 0.0);
          gl_FragColor = vec4(mix(film + lamp * 0.34 * exp(-d * 5.5), lamp * (1.25 - 1.4 * d) * (0.45 + 0.55 * facing), disc) * (1.0 - 0.55 * ring) + 0.004, 1.0); return;
        }
        vec2 px = vUv * uMeters / PITCH, fw = fwidth(px); float detail = 1.0 - smoothstep(0.25, 0.7, max(fw.x, fw.y));
        vec2 q = mix(vUv, (floor(px) + 0.5) * PITCH / uMeters, detail);
        vec3 c = uUseMedia > 0.5 ? pow(texture2D(uMedia, (q - 0.5) * uMediaFit + 0.5).rgb, vec3(2.2)) * 1.1 : texture2D(uVisual, mix(uRect.xy, uRect.zw, q)).rgb;
        vec2 f = fract(px) - 0.5; float dotMask = smoothstep(0.36, 0.2, length(f)) * 3.6 + 0.05;
        // Three diodes per pixel, readable only up close.
        vec3 rgb = vec3(smoothstep(0.2, 0.05, length(f - vec2(-0.2, -0.1))), smoothstep(0.2, 0.05, length(f - vec2(0.2, -0.1))), smoothstep(0.2, 0.05, length(f - vec2(0.0, 0.2)))) * 7.0;
        float close = 1.0 - smoothstep(0.03, 0.12, max(fw.x, fw.y));
        c *= mix(vec3(1.0), mix(vec3(dotMask), rgb, close), detail);
        vec2 seam = abs(fract(vUv * uMeters) - 0.5); c *= 1.0 - 0.35 * step(0.494, max(seam.x, seam.y)) * detail;
        float facing = max(dot(normalize(vN), normalize(cameraPosition - vW)), 0.0);
        gl_FragColor = vec4(c * uBright * (0.35 + 0.65 * facing) + 0.004, 1.0);
      }`,
  });
}
