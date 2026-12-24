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

#ifndef MATTE
/**
 * Roughness above 2 marks old surfaces with real relief, drawn in world space: 2 brick (and the worn floor), 3 timber, 4 iron.
 * Bricks: height in metres at (along, course), plus which brick it is and how much of it is mortar.
 */
float brickHeight(vec2 p, out vec2 id, out float mortar) {
  vec2 q = p / vec2(0.262, 0.088); float row = floor(q.y); q.x += mod(row, 2.0) * 0.5 + 0.06 * sin(row * 7.3);
  id = vec2(floor(q.x), row); vec2 f = (fract(q) - 0.5) * vec2(0.262, 0.088);
  float r1 = fract(sin(dot(id, vec2(12.99, 78.23))) * 43758.5), r2 = fract(r1 * 57.31), rough = texture(uNoise, vec3(p * 2.3, r1)).g, grit = texture(uNoise, vec3(p * 9.0, 0.4)).b;
  vec2 e = vec2(0.1245, 0.0385) - abs(f) - (rough - 0.45) * 0.011;
  float edge = min(e.x, e.y); mortar = 1.0 - smoothstep(-0.0015, 0.003, edge);
  float chip = smoothstep(0.6, 0.72, texture(uNoise, vec3(p * 1.7, 0.8)).g) * 0.004;
  float face = 0.011 + 0.006 * (r1 - 0.5) + dot(f, vec2(r2 - 0.5, r1 - 0.5)) * 0.045 + (rough - 0.5) * 0.004 + (grit - 0.5) * 0.0018 - chip;
  return mix(face * smoothstep(0.0, 0.007, edge), 0.0015 * grit, mortar);
}
float slabHeight(vec2 p) {
  float crack = 1.0 - smoothstep(0.0, 0.035, abs(texture(uNoise, vec3(p * 0.16, 0.15)).r - 0.5 + 0.06 * (texture(uNoise, vec3(p * 0.9, 0.5)).r - 0.5)));
  return texture(uNoise, vec3(p * 3.1, 0.2)).b * 0.0016 + texture(uNoise, vec3(p * 0.8, 0.6)).r * 0.007 - crack * 0.006;
}
/** Boards 14 cm wide running along p.x, with gaps, grain and a little cupping. */
float boardHeight(vec2 p, out float id, out float gap) {
  float q = p.y / 0.14; id = floor(q); float f = abs(fract(q) - 0.5); gap = smoothstep(0.468, 0.488, f);
  float grain = texture(uNoise, vec3(p.x * 0.5 + id * 0.37, p.y * 11.0, id * 0.13)).g;
  return (grain - 0.5) * 0.0022 - f * f * 0.006 - gap * 0.006;
}
/** Tilts the normal by the slope of a height field. */
vec3 relief(vec3 N, vec3 T, vec3 B, float h0, float hu, float hv, float s) { return normalize(N - (T * (hu - h0) + B * (hv - h0)) / s); }
#endif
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
    vec3 sum = ambientAt(vW) * (0.7 + 0.3 * N.y) + bounceAt(vW, N), L, E; float slot;
    #ifdef GLOW
      sum = sum * vSurface.z + vGlow;
    #endif
    FOR_LIGHTS(vW, if (spotAt(li, vW, N, L, E, slot)) sum += E * max(dot(N, L), 0.0);)
    for (int i = 0; i < uPointCount; i++) { E = pointAt(i, vW, L); sum += E * max(dot(N, L), 0.0); }
    for (int i = 0; i < uScreenCount; i++) { E = screenAt(i, vW, N, L); sum += E * max(dot(N, L), 0.0); }
    gl_FragColor = vec4(vAlbedo * masonry(vW, N) * (0.62 + 0.42 * texture(uNoise, vObj * 0.17).r + 0.36 * texture(uNoise, vObj * vec3(0.9, 0.35, 0.9)).g) * sum * (0.3183 + 0.5 * vSurface.y), 1.0);
  #else
  vec3 albedo = vAlbedo * (vSurface.x > 2.0 ? 1.0 : masonry(vW, N)), G0 = N; float crease = 1.0, damp = 0.0;
  float rough = vSurface.x > 2.0 ? fract(vSurface.x) : vSurface.x, metal = vSurface.y;
  // Wear: fine scratches and dust from the shared noise volume, so nothing looks factory new.
  vec4 n1 = texture(uNoise, vObj * vec3(0.9, 1.3, 0.9)), n2 = texture(uNoise, vObj * vec3(0.21, 0.13, 0.17) + 0.3);
  float scratch = smoothstep(0.62, 0.7, n1.g) * smoothstep(0.45, 0.6, n2.r);
  albedo *= 0.72 + 0.56 * n2.r;
  albedo = mix(albedo, vec3(0.32), scratch * 0.35 * metal);
  rough = clamp(rough + (n1.r - 0.5) * 0.28 - scratch * 0.12, 0.12, 1.0);
  #ifndef MIRROR
  if (vSurface.x > 4.0) {
    // Painted iron: worn to bright metal on some patches, rusted through on others.
    float rust = smoothstep(0.5, 0.62, texture(uNoise, vW * vec3(0.7, 0.5, 0.7)).r + 0.22 * (n1.g - 0.5)), bare = smoothstep(0.6, 0.68, texture(uNoise, vW * vec3(4.0, 0.6, 4.0)).g) * (1.0 - rust);
    albedo = mix(mix(albedo, vec3(0.4), bare), mix(vec3(0.16, 0.05, 0.016), vec3(0.28, 0.11, 0.035), n1.b), rust);
    metal = mix(mix(metal, 1.0, bare), 0.0, rust); rough = mix(mix(rough, 0.3, bare), 0.9, rust);
  } else if (vSurface.x > 3.0) {
    bool top = abs(N.y) > 0.6; vec3 T = vec3(1, 0, 0), B = top ? vec3(0, 0, 1) : vec3(0, 1, 0); vec2 p = vec2(vW.x, top ? vW.z : vW.y);
    if (abs(N.x) > 0.7) { T = vec3(0, 0, 1); p.x = vW.z; }
    float id, gap, i2, g2, s = max(0.0016, dist * 0.0008), h = boardHeight(p, id, gap), near = 1.0 - smoothstep(4.0, 13.0, dist);
    N = normalize(mix(N, relief(N, T, B, h, boardHeight(p + vec2(s, 0), i2, g2), boardHeight(p + vec2(0, s), i2, g2), s), near));
    float one = fract(sin(id * 39.3) * 24634.6), grain = texture(uNoise, vec3(p.x * 0.5 + id * 0.37, p.y * 11.0, id * 0.13)).g, worn = smoothstep(0.42, 0.64, texture(uNoise, vec3(p * 0.4, 0.2)).r);
    albedo = mix(vec3(0.07, 0.034, 0.017), vec3(0.17, 0.092, 0.05), grain) * (0.65 + 0.6 * one) * mix(1.0, 1.7, worn); crease = mix(1.0, 0.25, gap * near);
    rough = mix(0.42, 0.75, worn);
  } else if (vSurface.x > 2.0) {
    bool side = abs(N.z) > 0.7; vec3 T = side ? vec3(1, 0, 0) : vec3(0, 0, 1), B = normalize(cross(N, T)); vec2 p = vec2(side ? vW.x : vW.z, vSurface.z), id, no; float mortar, m2, s = max(0.0022, dist * 0.0009);
    if (dot(B, dFdx(vW)) * dFdx(p.y) + dot(B, dFdy(vW)) * dFdy(p.y) < 0.0) B = -B;
    float h = brickHeight(p, id, mortar), near = 1.0 - smoothstep(5.0, 17.0, dist);
    N = normalize(mix(N, relief(N, T, B, h, brickHeight(p + vec2(s, 0), no, m2), brickHeight(p + vec2(0, s), no, m2), s), near));
    float one = fract(sin(dot(id, vec2(39.3, 11.1))) * 24634.6), two = fract(one * 91.7), soot = smoothstep(3.2, 6.0, vW.y + 1.6 * (n2.r - 0.5)), salt = smoothstep(0.56, 0.7, texture(uNoise, vec3(p * 0.21, 0.9)).r + 0.05 * n1.g);
    damp = smoothstep(1.5, 0.1, vW.y + 1.8 * (texture(uNoise, vec3(p * 0.3, 0.3)).r - 0.5));
    vec3 clay = mix(vec3(0.27, 0.085, 0.048), vec3(0.36, 0.15, 0.085), one); clay = mix(clay, vec3(0.13, 0.055, 0.046), step(0.88, two)); clay = mix(clay, vec3(0.36, 0.19, 0.12), step(0.95, one));
    clay *= 0.75 + 0.5 * texture(uNoise, vec3(p * 5.0, one)).r;
    albedo = mix(clay, vec3(0.27, 0.235, 0.2) * (0.6 + 0.5 * n1.r), mortar);
    albedo = mix(albedo, vec3(0.46, 0.43, 0.39), salt * 0.42 * (1.0 - damp)) * (1.0 - 0.62 * soot) * (1.0 - 0.55 * damp) * (0.7 + 0.6 * n2.r);
    crease = mix(1.0, 0.42, mortar * near) * mix(1.0, 0.82, 1.0 - near);
    rough = mix(0.88, 0.36, damp * (1.0 - 0.5 * mortar));
  }
  #endif
  #ifdef MIRROR
    bool old = vSurface.x > 2.0;
    // Wet or lacquered floor: puddles are smoother and flatter than the surface around them.
    float puddle = smoothstep(0.42, 0.62, texture(uNoise, vW.xzx * vec3(0.045, 0.045, 0.0)).r) * uWet;
    #ifdef LAKE
    puddle = 0.55 + 0.45 * smoothstep(0.3, 0.55, texture(uNoise, vW.xzx * vec3(0.021, 0.021, 0.0)).r);
    #endif
    #ifdef LAKE
    rough = mix(rough, 0.13, puddle);
    #endif
    if (old) {
      // Poured concrete that a cellar full of people has worn down: water stands where it is lowest.
      float s = max(0.004, dist * 0.0016), h = slabHeight(vW.xz), low = texture(uNoise, vec3(vW.xz * 0.8, 0.6)).r;
      puddle = smoothstep(0.6, 0.38, low + 0.6 * (texture(uNoise, vec3(vW.xz * 0.07, 0.1)).r - 0.5)) * uWet;
      vec3 M = relief(N, vec3(1, 0, 0), vec3(0, 0, 1), h, slabHeight(vW.xz + vec2(s, 0)), slabHeight(vW.xz + vec2(0, s)), s);
      N = normalize(mix(N, M, (1.0 - puddle) * (1.0 - smoothstep(6.0, 20.0, dist))));
      float stain = texture(uNoise, vec3(vW.xz * 0.23, 0.7)).r, grit = texture(uNoise, vec3(vW.xz * 6.0, 0.1)).b;
      albedo = vec3(0.052, 0.047, 0.043) * (0.45 + 0.9 * stain) * (0.75 + 0.5 * grit) * mix(1.0, 0.42, puddle);
      rough = mix(0.44 + 0.16 * grit + 0.12 * stain, 0.06, puddle);
    }
    #ifndef LAKE
    if (!old) rough = mix(rough, 0.13, puddle);
    vec2 seam = abs(fract(vW.xz / vec2(2.4, 1.2)) - 0.5);
    if (!old) albedo *= 1.0 - 0.45 * smoothstep(0.492, 0.498, max(seam.x, seam.y)) * (1.0 - puddle);
    #endif
  #endif
  vec3 F0 = mix(vec3(0.04), albedo, metal);
  float a = rough * rough, a2 = a * a;
  vec3 diff = ambientAt(vW) * (0.55 + 0.45 * N.y) + bounceAt(vW, N), spec = vec3(0.0), L, E; float slot;
  FOR_LIGHTS(vW, if (spotAt(li, vW, N, L, E, slot)) {
    if (slot > -0.5) E *= shadowAt(int(slot + 0.5), vW);
    shade(E, L, N, V, a2, F0, diff, spec);
  })
  for (int i = 0; i < uPointCount; i++) { E = pointAt(i, vW, L); shade(E, L, N, V, a2, F0, diff, spec); }
  for (int i = 0; i < uScreenCount; i++) { E = screenAt(i, vW, N, L); shade(E, L, N, V, max(a2, 0.12), F0, diff, spec); }
  diff *= crease; spec *= crease;
  vec3 col = albedo * (1.0 - metal) * diff * 0.3183 + spec + F0 * bounceAt(vW, reflect(-V, N)) * 0.32 * (1.0 - rough * 0.6) * crease + F0 * (ambientAt(vW) - uSkyLight * 0.72) * (0.9 + 0.6 * pow(1.0 - max(dot(N, V), 0.0), 2.0));
  #ifdef MIRROR
    vec4 rp = uReflectMatrix * vec4(vW, 1.0); vec2 uv = rp.xy / rp.w * 0.5 + 0.5;
    vec2 wob = (old ? (N.xz - G0.xz) * 0.09 : vec2(0.0)) + (texture(uNoise, vec3(vW.xz * 0.35, uTime * 0.02)).rg - 0.5) * 0.02 * (0.3 + rough);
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
