/** The one surface material. Colour, roughness, metalness and emission come from vertex attributes. */
import * as THREE from 'three';
import { LIGHTS_GLSL, SKY_GLSL } from './glsl';

const VERT = /* glsl */ `
attribute vec3 aAlbedo;
attribute vec3 aSurface; // roughness, metalness, emission
#ifdef GLOW
attribute vec3 aGlow; // hidden light: main colour, second colour, daylight
uniform vec3 uGlowA, uGlowB, uGlowSky;
varying vec3 vGlow;
#endif
#ifdef EMISSIVE
attribute vec3 iEmit;
varying vec3 vEmit;
#endif
varying vec3 vW, vN, vAlbedo, vSurface, vObj;
void main() {
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
  vObj = position;
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    n = mat3(instanceMatrix) * n;
    vObj += instanceMatrix[3].xyz * 1.7;
  #endif
  p = modelMatrix * p;
  vW = p.xyz;
  vN = mat3(modelMatrix) * n;
  vAlbedo = aAlbedo;
  vSurface = aSurface;
  #ifdef GLOW
    vGlow = uGlowA * aGlow.x + uGlowB * aGlow.y + uGlowSky * aGlow.z;
  #endif
  #ifdef EMISSIVE
    vEmit = iEmit * aSurface.z;
  #endif
  gl_Position = projectionMatrix * viewMatrix * p;
}`;

const FRAG = /* glsl */ `
${LIGHTS_GLSL}
varying vec3 vW, vN, vAlbedo, vSurface, vObj;
#ifdef EMISSIVE
varying vec3 vEmit;
#endif
#ifdef GLOW
varying vec3 vGlow;
#endif
#ifdef MIRROR
uniform sampler2D uReflection;
uniform mat4 uReflectMatrix;
uniform float uWet;
#endif
#ifdef LAKE
${SKY_GLSL}
uniform float uPlain;
#endif
uniform sampler2D uShadow;
uniform mat4 uShadowMatrix[4];

float shadowAt(int slot, vec3 P) {
  vec4 s = uShadowMatrix[slot] * vec4(P, 1.0);
  if (s.w <= 0.0) return 1.0;
  vec3 c = s.xyz / s.w * 0.5 + 0.5;
  if (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0) return 1.0;
  vec2 base = vec2(float(slot & 1), float(slot >> 1)) * 0.5;
  float lit = 0.0;
  for (int k = 0; k < 4; k++) {
    vec2 o = (vec2(float(k & 1), float(k >> 1)) - 0.5) * 1.6 / 2048.0;
    lit += step(c.z - 0.0009, texture2D(uShadow, base + clamp(c.xy * 0.5 + o, 0.001, 0.499)).r);
  }
  return lit * 0.25;
}

void shade(vec3 E, vec3 L, vec3 N, vec3 V, float a2, vec3 F0, inout vec3 diff, inout vec3 spec) {
  float nl = dot(N, L);
  if (nl <= 0.0) return;
  diff += E * nl;
  vec3 H = normalize(L + V);
  float nh = max(dot(N, H), 0.0), vh = max(dot(V, H), 0.0), d = nh * nh * (a2 - 1.0) + 1.0;
  float D = a2 / (3.1416 * d * d), nv = max(dot(N, V), 0.05);
  float f = 1.0 - vh, f2 = f * f, G = 0.25 / (mix(nl, 1.0, 0.3) * mix(nv, 1.0, 0.3));
  spec += E * nl * min(D * G, 60.0) * (F0 + (1.0 - F0) * f * f2 * f2);
}

// Roughness above 1 marks masonry: courses and joints drawn in world space, fading out before they can shimmer.
float masonry(vec3 P, vec3 N) {
  if (vSurface.x < 1.2) return 1.0;
  vec2 q = vec2(abs(N.x) > abs(N.z) ? P.z : P.x, P.y) / vec2(0.36, 0.12);
  float fade = 1.0 - smoothstep(0.12, 0.5, fwidth(q.y));
  float row = floor(q.y); q.x += mod(row, 2.0) * 0.5;
  vec2 f = abs(fract(q) - 0.5); float h = fract(sin(dot(vec2(floor(q.x), row), vec2(12.99, 78.23))) * 43758.5);
  float joint = max(smoothstep(0.455, 0.48, f.x), smoothstep(0.4, 0.45, f.y));
  return mix(1.0, (0.72 + 0.56 * h) * (1.0 - 0.6 * joint), fade * step(abs(N.y), 0.5));
}
void main() {
  // No discard here: it would switch off hidden-surface removal on tile-based GPUs.
  vec3 N = normalize(vN), V = cameraPosition - vW;
  if (!gl_FrontFacing) N = -N;
  float dist = length(V);
  V /= dist;
  #ifdef MATTE
    // Far walls and thin truss tubes: no visible highlight detail, so only the diffuse part is worth paying for.
    vec3 sum = ambientAt(vW) * (0.7 + 0.3 * N.y), L, E; float slot;
    #ifdef GLOW
      sum = sum * vSurface.z + vGlow;
    #endif
    FOR_LIGHTS(vW, if (spotAt(li, vW, N, L, E, slot)) sum += E * max(dot(N, L), 0.0);)
    for (int i = 0; i < uPointCount; i++) { E = pointAt(i, vW, L); sum += E * max(dot(N, L), 0.0); }
    for (int i = 0; i < uScreenCount; i++) { E = screenAt(i, vW, N, L); sum += E * max(dot(N, L), 0.0); }
    gl_FragColor = vec4(vAlbedo * masonry(vW, N) * (0.62 + 0.42 * texture(uNoise, vObj * 0.17).r + 0.36 * texture(uNoise, vObj * vec3(0.9, 0.35, 0.9)).g) * sum * (0.3183 + 0.5 * vSurface.y), 1.0);
  #else
  vec3 albedo = vAlbedo * masonry(vW, N);
  float rough = vSurface.x, metal = vSurface.y;
  // Wear: fine scratches and dust from the shared noise volume, so nothing looks factory new.
  vec4 n1 = texture(uNoise, vObj * vec3(0.9, 1.3, 0.9)), n2 = texture(uNoise, vObj * vec3(0.21, 0.13, 0.17) + 0.3);
  float scratch = smoothstep(0.62, 0.7, n1.g) * smoothstep(0.45, 0.6, n2.r);
  albedo *= 0.72 + 0.56 * n2.r;
  albedo = mix(albedo, vec3(0.32), scratch * 0.35 * metal);
  rough = clamp(rough + (n1.r - 0.5) * 0.28 - scratch * 0.12, 0.12, 1.0);
  #ifdef MIRROR
    // Wet or lacquered floor: puddles are smoother and flatter than the surface around them.
    float puddle = smoothstep(0.42, 0.62, texture(uNoise, vW.xzx * vec3(0.045, 0.045, 0.0)).r) * uWet;
    #ifdef LAKE
    puddle = 0.55 + 0.45 * smoothstep(0.3, 0.55, texture(uNoise, vW.xzx * vec3(0.021, 0.021, 0.0)).r);
    #endif
    rough = mix(rough, 0.13, puddle);
    #ifndef LAKE
    vec2 seam = abs(fract(vW.xz / vec2(2.4, 1.2)) - 0.5);
    albedo *= 1.0 - 0.45 * smoothstep(0.492, 0.498, max(seam.x, seam.y)) * (1.0 - puddle);
    #endif
  #endif
  vec3 F0 = mix(vec3(0.04), albedo, metal);
  float a = rough * rough, a2 = a * a;
  vec3 diff = ambientAt(vW) * (0.55 + 0.45 * N.y), spec = vec3(0.0), L, E; float slot;
  FOR_LIGHTS(vW, if (spotAt(li, vW, N, L, E, slot)) {
    if (slot > -0.5) E *= shadowAt(int(slot + 0.5), vW);
    shade(E, L, N, V, a2, F0, diff, spec);
  })
  for (int i = 0; i < uPointCount; i++) { E = pointAt(i, vW, L); shade(E, L, N, V, a2, F0, diff, spec); }
  for (int i = 0; i < uScreenCount; i++) { E = screenAt(i, vW, N, L); shade(E, L, N, V, max(a2, 0.12), F0, diff, spec); }
  vec3 col = albedo * (1.0 - metal) * diff * 0.3183 + spec + F0 * (ambientAt(vW) - uSkyLight * 0.72) * (0.9 + 0.6 * pow(1.0 - max(dot(N, V), 0.0), 2.0));
  #ifdef MIRROR
    vec4 rp = uReflectMatrix * vec4(vW, 1.0); vec2 uv = rp.xy / rp.w * 0.5 + 0.5;
    vec2 wob = (texture(uNoise, vec3(vW.xz * 0.35, uTime * 0.02)).rg - 0.5) * 0.02 * (0.3 + rough);
    #ifdef LAKE
      // Shallow water over white salt: slow ripples, and the sky wherever the picture ends.
      vec2 rq = vW.xz * 1.1; float calm = 1.0 / (1.0 + dist * 0.09);
      vec2 rip = vec2(texture(uNoise, vec3(rq * 0.55, uTime * 0.05)).r - 0.5, texture(uNoise, vec3(rq * 0.55 + 0.37, uTime * 0.05 + 0.5)).r - 0.5) + 0.5 * vec2(texture(uNoise, vec3(rq * 1.7, uTime * 0.09)).g - 0.5, texture(uNoise, vec3(rq * 1.7 + 0.6, uTime * 0.09)).g - 0.5);
      vec3 R = reflect(-V, normalize(vec3(rip.x * 0.09 * calm, 1.0, rip.y * 0.09 * calm)));
      vec2 st = uv + rip * vec2(0.022, 0.05) * calm; float inside = step(0.0, st.x) * step(st.x, 1.0) * step(0.0, st.y) * step(st.y, 1.0) * (1.0 - uPlain);
      vec3 water = skyAt(normalize(vec3(R.x, max(R.y, 0.004), R.z)));
      if (inside > 0.5) water = textureLod(uReflection, st, (1.0 - puddle) * 5.0).rgb;
      col = col * 0.62 + water * (0.2 + 0.8 * pow(1.0 - max(dot(N, V), 0.0), 2.6)) * mix(0.72, 1.0, puddle);
    #else
    float fres = 0.035 + 0.9 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
    vec3 refl = textureLod(uReflection, vec2(uv.x, uv.y) + wob, rough * 7.0).rgb;
    col += refl * fres * mix(0.45, 1.0, puddle) * step(0.5, N.y);
    #endif
  #endif
  #ifdef EMISSIVE
    col += vEmit;
  #endif
  gl_FragColor = vec4(col, 1.0);
  #endif
}`;

export type Uniforms = Record<string, THREE.IUniform>;

export function createLitMaterial(shared: Uniforms, opts: { emissive?: boolean; mirror?: boolean; matte?: boolean; glow?: boolean; lake?: boolean; doubleSided?: boolean } = {}) {
  const defines: Record<string, string> = {};
  if (opts.emissive) defines.EMISSIVE = '';
  if (opts.mirror) defines.MIRROR = '';
  if (opts.matte) defines.MATTE = '';
  if (opts.lake) defines.LAKE = '';
  if (opts.glow) defines.GLOW = '';
  return new THREE.ShaderMaterial({ defines, uniforms: shared, vertexShader: VERT, fragmentShader: FRAG, side: opts.doubleSided ? THREE.DoubleSide : THREE.FrontSide });
}
