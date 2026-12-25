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
#else
uniform vec3 uSunDir;
#endif
uniform vec3 uSunCol, uGround;

#ifdef PAVED
uniform sampler2D uReflection; uniform mat4 uReflectMatrix; uniform float uPlain, uDayMix;
#endif
uniform vec2 uSunBias; uniform sampler2D uSunMap; uniform highp sampler2DShadow uSunEdge; uniform mat4 uSunMatrix;
/** Sun that is not stopped by the stage. Sharp where a thing touches the ground, softer the further its shadow falls. Beyond the map everything is in the open. */
float sunAt(vec3 P, vec3 N) {
  vec3 c = (uSunMatrix * vec4(P + N * uSunBias.x, 1.0)).xyz * 0.5 + 0.5; if (min(c.x, c.y) < 0.004 || max(c.x, c.y) > 0.996 || c.z > 1.0) return 1.0;
  c.z -= uSunBias.y;
  // What stands in the way, looked for over the widest edge there can be, and how far off it is.
  float n = 0.0, z = 0.0, d;
  for (int k = 0; k < 6; k++) { float a = float(k) * 2.4; d = texture2D(uSunMap, c.xy + vec2(cos(a), sin(a)) * sqrt((float(k) + 0.3) / 6.0) * 0.0034).r; if (d < c.z) { n += 1.0; z += d; } }
  if (n < 0.5) return textureLod(uSunEdge, c, 0.0);
  // The pattern never turns, so nothing flickers; every tap blends four texels, so no steps show.
  float r = clamp((c.z - z / n) * 0.05, 0.0003, 0.0034), s = 0.0;
  for (int k = 0; k < 10; k++) { float a = float(k) * 2.4 + 0.7; s += textureLod(uSunEdge, vec3(c.xy + vec2(cos(a), sin(a)) * sqrt((float(k) + 0.5) * 0.1) * r, c.z), 0.0); }
  return s * 0.1;
}
#ifndef MATTE
uniform sampler2D uShadow;
uniform mat4 uShadowMatrix[4];
#endif
uniform float uClipY;
precision highp sampler2DArray;
uniform sampler2DArray uRelief;
uniform sampler2D uMacroTex;

#ifndef MATTE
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
#endif

void shadeFast(mediump vec3 E, mediump vec3 L, mediump float nl, mediump vec3 N, mediump vec3 V, mediump float a2, mediump float a2InvPi, mediump float gV, mediump vec3 F0, inout mediump vec3 diff, inout mediump vec3 spec) {
  diff += E * nl;
  mediump vec3 H = normalize(L + V);
  mediump float nh = max(dot(N, H), 0.0), vh = max(dot(V, H), 0.0), d = nh * nh * (a2 - 1.0) + 1.0;
  mediump float D = a2InvPi / (d * d);
  mediump float f = 1.0 - vh, f2 = f * f, G = gV / mix(nl, 1.0, 0.3);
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
    // Far walls, fields, canyon rock, tinted brick, ashlar stone and carved clay: diffuse + 2D relief + grazing catch.
    mediump vec3 mCol = vAlbedo;
    mediump float mGrain = 1.0, mSpec = 0.0;
    if (vSurface.x > 3.0) {
      bool top = abs(N.y) > 0.6;
      vec3 T = top ? vec3(1, 0, 0) : (abs(N.x) > 0.7 ? vec3(0, 0, 1) : vec3(1, 0, 0));
      vec3 B = top ? vec3(0, 0, 1) : vec3(0, 1, 0);
      vec2 p = top ? vW.xz : vec2(abs(N.x) > 0.7 ? vW.z : vW.x, vW.y);
      mediump float macro = texture(uMacroTex, p * 0.09).g;
      mediump float near = 1.0 - smoothstep(10.0, 42.0, dist);
      if (vSurface.x > 13.0) {
        // Cut ashlar stone blocks with recessed joints & chiseled grain.
        mediump vec4 as = texture(uRelief, vec3(p * (1.0 / 2.4), 11.0));
        mediump vec2 sl = (as.rg - 0.5) * 3.0;
        N = normalize(mix(N, normalize(N - T * sl.x - B * sl.y), 1.0 - smoothstep(6.0, 26.0, dist)));
        mGrain = (0.68 + 0.64 * as.b) * mix(1.0, as.a, 1.0 - smoothstep(6.0, 26.0, dist)) * (0.86 + 0.28 * macro);
        mSpec = 0.45 * as.a;
      } else if (vSurface.x > 12.0) {
        // Tinted brick courses with real mortar & relief (Street facades, preserving building colours).
        vec2 buv = p * vec2(1.0 / 2.096, 1.0 / 2.112);
        mediump vec4 bc = texture(uRelief, vec3(buv, 0.0)), bn = texture(uRelief, vec3(buv, 1.0));
        mediump float bNear = 1.0 - smoothstep(6.0, 22.0, dist), mortar = bc.a;
        mediump vec2 sl = (bn.rg - 0.5) * 4.0;
        N = normalize(mix(N, normalize(N - T * sl.x - B * sl.y), bNear));
        mediump float bVar = clamp(dot(bc.rgb, vec3(0.45, 0.4, 0.15)) * 1.9, 0.6, 1.4);
        mCol = mix(vAlbedo * bVar, mix(vAlbedo * 0.45, vec3(0.16, 0.15, 0.14), 0.35), mortar);
        mGrain = mix(1.0, 0.44, mortar * bNear) * (0.85 + 0.3 * bn.b) * (0.84 + 0.32 * macro);
        mSpec = 0.28 * (1.0 - mortar);
      } else if (vSurface.x > 10.0) {
        mediump vec4 wv = texture(uRelief, vec3(p * (1.0 / 0.32), 9.0));
        mediump vec2 sl = (wv.rg - 0.5) * 1.8;
        N = normalize(mix(N, normalize(N - T * sl.x - B * sl.y), 1.0 - smoothstep(4.0, 16.0, dist)));
        mGrain = (0.68 + 0.62 * wv.b) * mix(1.0, wv.a, 1.0 - smoothstep(4.0, 16.0, dist));
      } else if (vSurface.x > 9.0) {
        mediump vec4 rk = texture(uRelief, vec3(p * (1.0 / 4.0), 8.0));
        mediump vec2 sl = (rk.rg - 0.5) * 2.2;
        N = normalize(mix(N, normalize(N - T * sl.x - B * sl.y), near));
        mGrain = (0.7 + 0.58 * rk.b) * rk.a * (0.82 + 0.36 * macro);
      } else if (vSurface.x > 8.0) {
        mediump vec4 ap = texture(uRelief, vec3(p * (1.0 / 3.0), 7.0));
        mediump vec2 sl = (ap.rg - 0.5) * 1.6;
        N = normalize(mix(N, normalize(N - T * sl.x - B * sl.y), near));
        mGrain = (0.72 + 0.52 * ap.b) * (1.0 - 0.4 * ap.a) * (0.82 + 0.36 * macro);
        mSpec = 0.35;
      } else if (vSurface.x > 7.0) {
        // Grass tufts, trodden earth paths & small stones within 10 m.
        mediump float m1 = texture(uMacroTex, p * 0.055).g, m2 = texture(uMacroTex, p * 0.17).a;
        mediump float path = smoothstep(0.42, 0.68, m1 * 0.65 + m2 * 0.35);
        mediump float close = 1.0 - smoothstep(5.0, 16.0, dist);
        mediump vec4 gr = texture(uRelief, vec3(p * (1.0 / 1.2), 6.0));
        mediump float peb = smoothstep(0.72, 0.84, gr.a) * close;
        mediump vec2 sl = (gr.rg - 0.5) * mix(2.6, 1.7, path);
        N = normalize(mix(N, normalize(N - T * sl.x - B * sl.y), close));
        mediump vec3 earthCol = vAlbedo * vec3(1.32, 0.96, 0.72) + vec3(0.012, 0.008, 0.004);
        mediump vec3 stoneCol = mix(earthCol * 1.45, vec3(0.14, 0.13, 0.115), 0.45);
        mCol = mix(mix(vAlbedo, earthCol, path * 0.72), stoneCol, peb);
        mGrain = mix(0.62 + 0.74 * gr.b, 0.85 + 0.3 * gr.b, path) * (0.78 + 0.44 * m2);
        mSpec = 0.25 * (1.0 - path * 0.5) + 0.4 * peb;
      } else if (vSurface.x > 5.0) {
        // Architectural concrete / plaster with subtle panel seams & grazing catch.
        mediump vec4 pl = texture(uRelief, vec3(p * (1.0 / 3.2), 5.0));
        mediump vec2 sl = (pl.rg - 0.5) * 1.7;
        N = normalize(mix(N, normalize(N - T * sl.x - B * sl.y), near));
        vec2 seam = abs(fract(p / vec2(2.4, 1.2)) - 0.5);
        mediump float joint = smoothstep(0.488, 0.498, max(seam.x, seam.y)) * (1.0 - smoothstep(6.0, 22.0, dist));
        mGrain = (0.76 + 0.44 * pl.a) * (0.86 + 0.28 * pl.b) * (0.84 + 0.32 * macro) * (1.0 - 0.38 * joint);
        mSpec = 0.48 * (1.0 - joint);
      } else {
        mediump vec4 bt = texture(uRelief, vec3(p * (1.0 / 2.24), 3.0));
        mediump vec2 sl = (bt.rg - 0.5) * 1.6;
        N = normalize(mix(N, normalize(N - T * sl.x - B * sl.y), 1.0 - smoothstep(4.0, 16.0, dist)));
        mGrain = (0.74 + 0.52 * bt.b) * (0.86 + 0.28 * macro);
        mSpec = 0.25;
      }
    } else {
      mGrain = masonry(vW, N) * (0.62 + 0.42 * texture(uNoise, vObj * 0.17).r + 0.36 * texture(uNoise, vObj * vec3(0.9, 0.35, 0.9)).g);
    }
    vec4 mbR = vec4(0.0), mbG = vec4(0.0), mbB = vec4(0.0); float mbMask = 1.0;
    vec3 sum = ambientAt(vW) * (0.7 + 0.3 * N.y), L, E; float slot;
    if (uBounce > 0.0) { bounceSample(vW, N, mbR, mbG, mbB, mbMask); sum += bounceEval(mbR, mbG, mbB, N, mbMask); }
    #ifdef GLOW
      sum = sum * vSurface.z + vGlow;
    #endif
    FOR_LIGHTS(vW, if (spotAt(li, vW, N, L, E, slot)) sum += E * max(dot(N, L), 0.0);)
    for (int i = 0; i < uPointCount; i++) {
      vec3 d = uPoint[i].xyz - vW; float nd = dot(N, d);
      if (nd <= 0.0) continue;
      float d2 = dot(d, d);
      sum += uPointColor[i] * (nd * inversesqrt(d2 + 1e-4) / (d2 + uPoint[i].w * uPoint[i].w));
    }
    for (int i = 0; i < uScreenCount; i++) { E = screenAt(i, vW, N, L); sum += E * max(dot(N, L), 0.0); }
    if (uSunCol.r > 0.0) {
      // Grass is kept almost black for the night; under the sun it is grass again.
      if (vSurface.x > 7.0 && vSurface.x < 8.0) mCol *= mix(vec3(1.0), vec3(1.35, 1.3, 1.15), min(1.0, uSunCol.r * 0.2));
      mediump float nl = dot(N, uSunDir); if (nl > 0.0) sum += uSunCol * nl * sunAt(vW, N); sum += uGround * (0.5 - 0.5 * N.y);
    }
    vec3 mOut = mCol * mGrain * sum * (0.3183 + 0.5 * vSurface.y);
    if (mSpec > 0.0) {
      mediump float mfv = 1.0 - max(dot(N, V), 0.0);
      mediump vec3 mbSpec = uBounce > 0.0 ? bounceEval(mbR, mbG, mbB, reflect(-V, N), mbMask) : vec3(0.0);
      mOut += (mbSpec * 0.055 + sum * 0.012) * mSpec * (0.25 + 0.75 * mfv * mfv);
    }
    gl_FragColor = vec4(mOut, 1.0);
  #else
  mediump vec3 albedo = vAlbedo * (vSurface.x > 2.0 ? 1.0 : masonry(vW, N)), G0 = N; mediump float crease = 1.0, damp = 0.0, thin = 0.0;
  mediump float rough = vSurface.x > 2.0 ? fract(vSurface.x) : vSurface.x, metal = vSurface.y;
  bool bakedRelief = (vSurface.x > 2.0 && vSurface.x <= 4.0) || vSurface.x > 5.0;
  #ifdef MIRROR
  bool needN2 = !bakedRelief;
  #else
  bool needN2 = vSurface.x <= 5.0;
  #endif
  mediump vec4 n2 = needN2 ? texture(uNoise, vObj * vec3(0.21, 0.13, 0.17) + 0.3) : vec4(0.5);
  if (!bakedRelief) {
    // Wear: fine scratches and dust from the shared noise volume, so nothing looks factory new.
    mediump vec4 n1 = texture(uNoise, vObj * vec3(0.9, 1.3, 0.9));
    mediump float scratch = smoothstep(0.62, 0.7, n1.g) * smoothstep(0.45, 0.6, n2.r);
    albedo *= 0.72 + 0.56 * n2.r;
    albedo = mix(albedo, vec3(0.32), scratch * 0.35 * metal);
    rough = clamp(rough + (n1.r - 0.5) * 0.28 - scratch * 0.12, 0.12, 1.0);
    #ifndef MIRROR
    if (vSurface.x > 4.0) {
      // Painted iron: worn to bright metal on some patches, rusted through on others.
      mediump float rust = smoothstep(0.5, 0.62, texture(uNoise, vW * vec3(0.7, 0.5, 0.7)).r + 0.22 * (n1.g - 0.5)), bare = smoothstep(0.6, 0.68, texture(uNoise, vW * vec3(4.0, 0.6, 4.0)).g) * (1.0 - rust);
      albedo = mix(mix(albedo, vec3(0.4), bare), mix(vec3(0.16, 0.05, 0.016), vec3(0.28, 0.11, 0.035), n1.b), rust);
      metal = mix(mix(metal, 1.0, bare), 0.0, rust); rough = mix(mix(rough, 0.3, bare), 0.9, rust);
    }
    #endif
  }
  #ifndef MIRROR
  else if (vSurface.x > 5.0) {
    bool top = abs(N.y) > 0.6;
    vec3 T = top ? vec3(1, 0, 0) : (abs(N.x) > 0.7 ? vec3(0, 0, 1) : vec3(1, 0, 0));
    vec3 B = top ? vec3(0, 0, 1) : vec3(0, 1, 0);
    vec2 p = top ? vW.xz : vec2(abs(N.x) > 0.7 ? vW.z : vW.x, vW.y);
    if (vSurface.x > 14.0) {
      metal = 0.0; mediump float near = 1.0 - smoothstep(9.0, 34.0, dist);
      if (vSurface.x > 17.0) {
        // Leaf: waxy above, and the sun shines through it.
        mediump float v = texture(uNoise, vW * 1.7).r; albedo *= mix(vec3(0.75, 0.82, 0.7), vec3(1.25, 1.15, 0.85), v); thin = 0.45;
      } else if (vSurface.x > 16.0) {
        // Lime plaster by the sea: patches that faded, streaks under the rain, damp and bare stone near the ground. The pattern follows the wall, whichever way it faces.
        T = top ? T : normalize(vec3(N.z, 0.0, -N.x)); p = top ? vW.xz : vec2(dot(vW, T), vW.y);
        mediump vec4 pl = texture(uRelief, vec3(p * (1.0 / 1.7), 5.0)); mediump float m = texture(uNoise, vec3(p * 0.13, 0.2)).r, m2 = texture(uNoise, vec3(p * 0.55, 0.6)).r, fine = texture(uNoise, vec3(p * 2.6, 0.4)).g, run = texture(uNoise, vec3(p.x * 1.1, p.y * 0.07, 0.8)).r;
        N = normalize(mix(N, normalize(N - T * (pl.r - 0.5) * 1.5 - B * (pl.g - 0.5) * 1.5), near));
        mediump float grey = dot(albedo, vec3(0.3, 0.5, 0.2)), low = smoothstep(1.5, 0.2, p.y + (m2 - 0.5) * 2.4) * (top ? 0.0 : 1.0);
        albedo = mix(albedo, vec3(grey) * vec3(1.12, 1.04, 0.92) + 0.05, smoothstep(0.42, 0.72, m2 * 0.6 + m * 0.4) * 0.38); albedo *= (0.8 + 0.4 * m) * (0.86 + 0.28 * fine);
        albedo *= 1.0 - 0.34 * smoothstep(0.52, 0.72, run) * (top ? 0.0 : 1.0); albedo = mix(albedo, albedo * vec3(0.5, 0.5, 0.42), low * 0.75);
        mediump float peel = m2 * 0.72 + m * 0.28 + 0.16 * (fine - 0.5) + 0.07 * low, off = smoothstep(0.655, 0.67, peel); albedo = mix(albedo, vec3(0.3, 0.255, 0.2) * (0.6 + 0.8 * fine), off * near * (top ? 0.0 : 1.0)); crease = 1.0 - 0.3 * smoothstep(0.63, 0.66, peel) * (1.0 - off) * near;
      } else if (vSurface.x > 15.0) {
        // Thin cloth, below 15.6 as thin as a sail: threads, soft creases, and whatever lights one side glows on the other.
        T = top ? T : normalize(vec3(N.z, 0.0, -N.x)); p = top ? vW.xz : vec2(dot(vW, T), vW.y); mediump vec4 wv = texture(uRelief, vec3(p * 6.0, 9.0)); mediump float fold = texture(uNoise, vec3(p * vec2(0.5, 0.16), 0.3)).r, soil = texture(uNoise, vec3(p * 0.3, 0.7)).r;
        N = normalize(N - T * ((wv.r - 0.5) * 0.7 * (1.0 - smoothstep(2.0, 7.0, dist)) + (fold - 0.5) * 0.9 * near) - B * (wv.g - 0.5) * 0.7 * (1.0 - smoothstep(2.0, 7.0, dist))); albedo *= 0.82 + 0.3 * soil; thin = vSurface.x < 15.6 ? 0.62 : 0.17;
      } else {
        // Sea-worn wood. The grain runs along the piece: The metal channel holds its direction, half turns from +x, or 2 when it stands up.
        T = vSurface.y > 1.5 ? vec3(0, 1, 0) : vec3(cos(vSurface.y * 3.14159), 0.0, sin(vSurface.y * 3.14159)); mediump float end = smoothstep(0.75, 0.95, abs(dot(N, T))); B = normalize(cross(N, T) + 1e-4);
        float px = max(length(fwidth(vW)), 0.00001), along = dot(vW, T), across = vSurface.y > 1.5 ? (abs(N.x) > abs(N.z) ? vW.z : vW.x) : dot(vW.xz, vec2(-T.z, T.x)) + vW.y * 0.9;
        float own = fract(vAlbedo.r * 91.7) * 7.0, knot = 0.0, fine = 1.0 - smoothstep(0.004, 0.024, px), close = 1.0 - smoothstep(0.0008, 0.004, px);
        bool deck = vSurface.x < 14.55;
        if (deck) { rough = 0.81; albedo = mix(albedo, vec3(0.34, 0.27, 0.21), smoothstep(0.045, 0.2, px)); }
        // Knots push the grain aside.
        if (fine > 0.0) { vec2 k = vec2(along * 0.8 + own, across * 3.6 + own * 3.0), id = floor(k); float h0 = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453); vec2 f = fract(k) - 0.5 - 0.22 * vec2(sin(h0 * 40.0), cos(fract(h0 * 57.3) * 40.0)); f.x *= 3.6; float r = length(f); if (fract(h0 * 131.7) > 0.7) { knot = (1.0 - smoothstep(0.1, 0.17, r)) * fine; across += sign(f.y) * 0.035 * exp(-r * r * 20.0) * (1.0 - knot); } }
        float wash = texture(uNoise, vW * 0.21).r, band = texture(uNoise, vec3(along * 0.24, across * 2.3, own)).r - 0.5;
        across += 0.023 * band + 0.012 * (wash - 0.5);
        float rings = 0.0, fibre = 0.0, split = 0.0;
        if (fine > 0.0) {
          vec3 uv = vec3(along * 0.43 + own, across * 5.7, own * 1.7);
          vec2 g = textureLod(uNoise, uv, 0.0).rg - 0.5;
          rings = (g.x + g.y * 0.52) * fine;
          if (close > 0.0) fibre = (textureLod(uNoise, vec3(along * 1.4, across * 16.0, own), 0.0).g - 0.5) * close;
          // Short tapered checks follow the fibres.
          vec2 cell = vec2(along * 1.45 + own, across * 12.0 + own);
          float seed = fract(dot(floor(cell), vec2(0.38197, 0.72361)) + own);
          vec2 d = fract(cell) - 0.5;
          float width = max(0.0, 0.0042 * (1.0 - abs(d.x) * 2.2)) * smoothstep(0.48, 0.87, seed);
          float gap = abs(d.y - 0.5 * (seed - 0.5) + 0.14 * g.x) / 12.0;
          split = (1.0 - smoothstep(width, width + px, gap)) * min(1.0, width * 2.0 / px) * fine * (1.0 - end);
        }
        float silver = smoothstep(0.34, 0.68, wash + band * 0.52) * step(0.12, vAlbedo.r);
        float grain = band * (1.0 - smoothstep(0.018, 0.08, px)) + 1.25 * rings + 1.5 * fibre;
        albedo = mix(albedo, vec3(dot(albedo, vec3(0.35, 0.45, 0.2))) * vec3(1.15, 1.08, 1.01), silver * 0.72) * clamp(1.0 + grain, 0.38, 1.65) * (1.0 - 0.8 * split) * (1.0 - 0.55 * knot) * (1.0 - 0.4 * end);
        N = normalize(N + B * (0.9 * rings + 1.6 * fibre)); crease = 1.0 - 0.45 * split; rough = clamp(rough + 0.1 * silver, 0.3, 0.97);
        if (deck && top) {
          // Signed board width in z, centre along the grain in x.
          float u = abs(vSurface.z) * 0.11, seam = 1.0 - smoothstep(0.099 - px * 0.5, 0.105 + px * 0.5, u);
          albedo *= mix(1.0, 0.1 + 0.9 * seam, 1.0 - smoothstep(0.009, 0.055, px));
          if (fine > 0.0 && u < 0.09) {
            float v = along - (vSurface.x - 14.3) * 512.0;
            vec2 nail = vec2(abs(v) - 1.44 - 0.003 * own, u - 0.053);
            float r = length(nail), head = (1.0 - smoothstep(0.006, 0.009 + px, r)) * fine;
            float rim = (1.0 - smoothstep(0.009, 0.013 + px, r)) * fine;
            albedo = mix(albedo * (1.0 - 0.62 * rim), vec3(0.23, 0.19, 0.15), head);
            N = normalize(N + (T * nail.x * sign(v) + B * nail.y * sign(vSurface.z)) * (62.0 * head));
            metal = 0.68 * head; rough = mix(rough, 0.43, head);
          }
        }
      }
    } else if (vSurface.x > 13.0) {
      // Cut ashlar stone blocks with recessed joints & chiseled grain (The Well).
      mediump vec4 as = texture(uRelief, vec3(p * (1.0 / 2.4), 11.0));
      mediump float near = 1.0 - smoothstep(6.0, 26.0, dist), macro = texture(uMacroTex, p * 0.11).g;
      mediump vec2 sl = (as.rg - 0.5) * 3.2;
      N = normalize(mix(N, normalize(N - T * sl.x - B * sl.y), near));
      albedo *= (0.68 + 0.64 * as.b) * (0.84 + 0.32 * macro);
      crease = mix(1.0, as.a, near);
      rough = clamp(rough + (1.0 - as.a) * 0.25 + (0.5 - as.b) * 0.2, 0.22, 0.96);
    } else if (vSurface.x > 12.0) {
      // Tinted brick courses with real mortar & relief.
      vec2 buv = p * vec2(1.0 / 2.096, 1.0 / 2.112);
      mediump vec4 bc = texture(uRelief, vec3(buv, 0.0)), bn = texture(uRelief, vec3(buv, 1.0));
      mediump float near = 1.0 - smoothstep(5.0, 18.0, dist), mortar = bc.a, macro = texture(uMacroTex, p * 0.14).a;
      mediump vec2 sl = (bn.rg - 0.5) * 4.0;
      N = normalize(mix(N, normalize(N - T * sl.x - B * sl.y), near));
      mediump float bVar = clamp(dot(bc.rgb, vec3(0.45, 0.4, 0.15)) * 1.9, 0.6, 1.4);
      albedo = mix(vAlbedo * bVar, mix(vAlbedo * 0.45, vec3(0.16, 0.15, 0.14), 0.35), mortar) * (0.82 + 0.36 * macro);
      crease = mix(1.0, 0.42, mortar * near);
      rough = mix(clamp(rough + (0.5 - bn.b) * 0.18, 0.35, 0.94), 0.92, mortar);
    } else if (vSurface.x > 11.0) {
      // Crystalline salt crust / pale mineral.
      mediump vec4 sa = texture(uRelief, vec3(p * (1.0 / 3.6), 10.0));
      mediump float near = 1.0 - smoothstep(6.0, 22.0, dist);
      mediump vec2 sl = (sa.rg - 0.5) * 1.4;
      N = normalize(mix(N, normalize(N - T * sl.x - B * sl.y), near));
      albedo *= (0.86 + 0.26 * sa.a) * (1.0 + 0.18 * sa.b);
      rough = clamp(rough + (sa.a - 0.5) * 0.2 - sa.b * 0.12, 0.15, 0.95);
    } else if (vSurface.x > 10.0) {
      // Woven cane / perforated acoustic speaker grille.
      mediump vec4 wv = texture(uRelief, vec3(p * (1.0 / 0.32), 9.0));
      mediump float near = 1.0 - smoothstep(4.5, 16.0, dist);
      mediump vec2 sl = (wv.rg - 0.5) * 2.4;
      N = normalize(mix(N, normalize(N - T * sl.x - B * sl.y), near));
      if (metal > 0.3) {
        albedo *= 0.6 + 0.85 * wv.b;
        crease = mix(1.0, 0.15 + 0.85 * wv.a, near);
        rough = clamp(rough + (0.5 - wv.b) * 0.28 + (1.0 - wv.a) * 0.3, 0.18, 0.92);
      } else {
        albedo *= 0.72 + 0.52 * wv.b;
        crease = mix(1.0, wv.a, near);
        rough = clamp(rough + (0.5 - wv.b) * 0.22, 0.2, 0.95);
      }
    } else if (vSurface.x > 9.0) {
      // Stratified sandstone / carved dark stone.
      mediump vec4 rk = texture(uRelief, vec3(p * (1.0 / 4.0), 8.0));
      mediump float near = 1.0 - smoothstep(7.0, 26.0, dist), macro = texture(uMacroTex, p * 0.11).g;
      mediump vec2 sl = (rk.rg - 0.5) * 2.2;
      N = normalize(mix(N, normalize(N - T * sl.x - B * sl.y), near));
      albedo *= (0.7 + 0.56 * rk.b) * (0.82 + 0.36 * macro);
      crease = mix(1.0, rk.a, near);
      rough = clamp(rough + (0.5 - rk.b) * 0.22, 0.25, 0.98);
    } else if (vSurface.x > 8.0) {
      // Asphalt / dark tarmac.
      mediump vec4 ap = texture(uRelief, vec3(p * (1.0 / 3.0), 7.0));
      mediump float near = 1.0 - smoothstep(6.0, 22.0, dist), macro = texture(uMacroTex, p * 0.1).g;
      mediump vec2 sl = (ap.rg - 0.5) * 1.6;
      N = normalize(mix(N, normalize(N - T * sl.x - B * sl.y), near));
      albedo *= (0.74 + 0.48 * ap.b) * (1.0 - 0.38 * ap.a) * (0.84 + 0.32 * macro);
      rough = clamp(rough + (ap.b - 0.5) * 0.24, 0.2, 0.96);
    } else if (vSurface.x > 7.0) {
      // Grass & trodden earth.
      mediump vec4 gr = texture(uRelief, vec3(p * (1.0 / 1.2), 6.0));
      mediump float near = 1.0 - smoothstep(5.0, 18.0, dist), macro = texture(uMacroTex, p * 0.08).g;
      mediump vec2 sl = (gr.rg - 0.5) * 2.0;
      N = normalize(mix(N, normalize(N - T * sl.x - B * sl.y), near));
      albedo *= (0.68 + 0.64 * gr.b) * (0.82 + 0.36 * macro);
      rough = clamp(rough + (0.5 - gr.b) * 0.18, 0.55, 0.98);
    } else if (vSurface.x > 6.0) {
      // Architectural concrete / hand-troweled plaster with subtle panel joints.
      mediump vec4 pl = texture(uRelief, vec3(p * (1.0 / 3.2), 5.0));
      mediump float near = 1.0 - smoothstep(6.0, 24.0, dist), macro = texture(uMacroTex, p * 0.13).a;
      mediump vec2 sl = (pl.rg - 0.5) * 1.8;
      N = normalize(mix(N, normalize(N - T * sl.x - B * sl.y), near));
      vec2 seam = abs(fract(p / vec2(2.4, 1.2)) - 0.5);
      mediump float joint = smoothstep(0.49, 0.499, max(seam.x, seam.y)) * near;
      albedo *= (0.78 + 0.42 * pl.a) * (0.86 + 0.28 * pl.b) * (0.84 + 0.32 * macro);
      crease = 1.0 - 0.4 * joint;
      rough = clamp(rough + (pl.b - 0.5) * 0.26 + (0.5 - pl.a) * 0.14, 0.16, 0.96);
    } else {
      // Scuffed black stage plywood, flight-case laminate & speaker tolex.
      mediump vec4 sc = texture(uRelief, vec3(p * (1.0 / 0.45), 4.0));
      mediump float near = 1.0 - smoothstep(4.5, 16.0, dist), macro = texture(uMacroTex, p * 0.28).a;
      mediump vec2 sl = (sc.rg - 0.5) * 2.0;
      N = normalize(mix(N, normalize(N - T * sl.x - B * sl.y), near));
      vec2 seam = abs(fract(p / vec2(2.0, 1.0)) - 0.5);
      mediump float joint = smoothstep(0.488, 0.498, max(seam.x, seam.y)) * near;
      albedo *= (0.78 + 0.42 * sc.b) * (0.84 + 0.32 * macro) * (1.0 + 0.34 * sc.a);
      crease = 1.0 - 0.48 * joint;
      rough = clamp(rough + (sc.b - 0.5) * 0.24 - sc.a * 0.22, 0.14, 0.92);
    }
  } else if (vSurface.x > 3.0) {
    // Timber boards from baked grain tile + analytic gaps and bevels so seams stay crisp up close.
    bool top = abs(N.y) > 0.6; vec3 T = vec3(1, 0, 0), B = top ? vec3(0, 0, 1) : vec3(0, 1, 0); vec2 p = vec2(vW.x, top ? vW.z : vW.y);
    if (abs(N.x) > 0.7) { T = vec3(0, 0, 1); p.x = vW.z; }
    mediump vec4 bt = texture(uRelief, vec3(p * (1.0 / 2.24), 3.0));
    float q = p.y / 0.14, id = floor(q), fq = fract(q) - 0.5, f = abs(fq);
    mediump float gap = smoothstep(0.468, 0.488, f), near = 1.0 - smoothstep(4.0, 13.0, dist), one = fract(sin(id * 39.3) * 24634.6);
    mediump float sgn = fq < 0.0 ? -1.0 : 1.0;
    mediump vec2 sl = (bt.rg - 0.5) * 2.0;
    sl.y += (-0.086 * f - 1.6 * smoothstep(0.455, 0.48, f) * (1.0 - smoothstep(0.48, 0.495, f))) * sgn;
    N = normalize(mix(N, normalize(N - T * sl.x - B * sl.y), near));
    mediump float worn = smoothstep(0.42, 0.64, n2.r);
    albedo = mix(vec3(0.07, 0.034, 0.017), vec3(0.17, 0.092, 0.05), bt.b) * (0.65 + 0.6 * one) * mix(1.0, 1.7, worn);
    crease = mix(1.0, 0.25, gap * near);
    rough = mix(0.42, 0.75, worn);
  } else {
    // Aged brick courses from baked seamless tiles + 2D noise slices for salt and damp.
    bool side = abs(N.z) > 0.7; vec3 T = side ? vec3(1, 0, 0) : vec3(0, 0, 1), B = normalize(cross(N, T)); vec2 p = vec2(side ? vW.x : vW.z, vSurface.z);
    if (dot(B, dFdx(vW)) * dFdx(p.y) + dot(B, dFdy(vW)) * dFdy(p.y) < 0.0) B = -B;
    vec2 buv = p * vec2(1.0 / 2.096, 1.0 / 2.112);
    mediump vec4 bc = texture(uRelief, vec3(buv, 0.0)), bn = texture(uRelief, vec3(buv, 1.0));
    mediump float near = 1.0 - smoothstep(5.0, 17.0, dist), mortar = bc.a;
    mediump vec2 sl = (bn.rg - 0.5) * 4.0;
    N = normalize(mix(N, normalize(N - T * sl.x - B * sl.y), near));
    mediump float soot = smoothstep(3.2, 6.0, vW.y + 1.6 * (n2.r - 0.5));
    mediump float salt = smoothstep(0.56, 0.7, texture(uMacroTex, p * 0.21).r + 0.05 * bn.b);
    damp = smoothstep(1.5, 0.1, vW.y + 1.8 * (texture(uMacroTex, p * 0.3).b - 0.5));
    albedo = bc.rgb * bc.rgb;
    albedo = mix(albedo, vec3(0.46, 0.43, 0.39), salt * 0.42 * (1.0 - damp)) * (1.0 - 0.62 * soot) * (1.0 - 0.55 * damp) * (0.7 + 0.6 * n2.r);
    crease = mix(1.0, 0.42, mortar * near) * mix(1.0, 0.82, 1.0 - near);
    rough = mix(0.88, 0.36, damp * (1.0 - 0.5 * mortar));
  }
  #endif
  #ifdef MIRROR
    bool old = vSurface.x > 2.0;
    mediump float puddle = 0.0;
    mediump vec2 slabGrad = vec2(0.0);
    #ifdef LAKE
    puddle = 0.55 + 0.45 * smoothstep(0.3, 0.55, texture(uNoise, vW.xzx * vec3(0.021, 0.021, 0.0)).r);
    mediump vec4 sc = texture(uRelief, vec3(vW.xz * (1.0 / 3.6), 10.0));
    mediump float sNear = 1.0 - smoothstep(10.0, 38.0, dist);
    albedo *= (0.9 + 0.18 * sc.a) * (1.0 + 0.24 * sc.b * sNear);
    rough = mix(rough, 0.13, puddle);
    #else
    if (vSurface.x > 11.0) {
      // Fractured dark ice slab (Shards).
      mediump vec4 ic = texture(uRelief, vec3(vW.xz * (1.0 / 3.6), 10.0));
      puddle = smoothstep(0.38, 0.62, texture(uMacroTex, vW.xz * 0.06).g) * uWet;
      slabGrad = (ic.rg - 0.5) * 0.45;
      mediump vec3 M = normalize(vec3(-slabGrad.x, 1.0, -slabGrad.y));
      N = normalize(mix(N, M, (1.0 - 0.5 * puddle) * (1.0 - smoothstep(6.0, 24.0, dist))));
      albedo = mix(albedo * (0.85 + 0.3 * ic.a), vec3(0.12, 0.16, 0.22), ic.b * 0.35);
      rough = mix(clamp(rough + (ic.a - 0.5) * 0.14, 0.08, 0.45), 0.05, puddle);
    } else if (vSurface.x > 8.0) {
      // Wet city asphalt (Street).
      mediump vec4 ap = texture(uRelief, vec3(vW.xz * (1.0 / 3.0), 7.0));
      mediump float macro = texture(uMacroTex, vW.xz * 0.07).g;
      puddle = smoothstep(0.56, 0.34, macro + 0.35 * (ap.b - 0.5)) * uWet;
      slabGrad = (ap.rg - 0.5) * 0.7;
      mediump vec3 M = normalize(vec3(-slabGrad.x, 1.0, -slabGrad.y));
      N = normalize(mix(N, M, (1.0 - puddle) * (1.0 - smoothstep(6.0, 22.0, dist))));
      albedo = vec3(0.032, 0.033, 0.036) * (0.72 + 0.55 * ap.b) * (1.0 - 0.4 * ap.a) * mix(1.0, 0.45, puddle);
      rough = mix(0.48 + 0.2 * ap.b, 0.06, puddle);
    } else if (vSurface.x > 6.0) {
      // Clean architectural poured concrete / dark stone (Arena, Lattice, Loops, Helix, Monolith, Cafe, Dunes, Well).
      mediump vec4 pl = texture(uRelief, vec3(vW.xz * (1.0 / 3.2), 5.0));
      mediump float macro = texture(uMacroTex, vW.xz * 0.05).g;
      puddle = smoothstep(0.44, 0.64, macro) * uWet;
      slabGrad = (pl.rg - 0.5) * 0.2;
      mediump vec3 M = normalize(vec3(-slabGrad.x, 1.0, -slabGrad.y));
      N = normalize(mix(N, M, (1.0 - puddle) * (1.0 - smoothstep(6.0, 24.0, dist))));
      vec2 seam = abs(fract(vW.xz / vec2(2.4, 2.4)) - 0.5);
      mediump float joint = smoothstep(0.49, 0.498, max(seam.x, seam.y)) * (1.0 - puddle);
      albedo *= (0.76 + 0.46 * pl.a) * (0.86 + 0.28 * pl.b) * (1.0 - 0.45 * joint);
      rough = mix(clamp(rough + (pl.b - 0.5) * 0.22, 0.12, 0.68), 0.08, puddle);
    } else if (vSurface.x > 5.0) {
      // Scuffed black stage deck (Festival, 8 Ball).
      mediump vec4 sc = texture(uRelief, vec3(vW.xz * (1.0 / 0.45), 4.0));
      mediump float macro = texture(uMacroTex, vW.xz * 0.08).g;
      puddle = smoothstep(0.46, 0.66, macro) * uWet;
      slabGrad = (sc.rg - 0.5) * 0.5;
      mediump vec3 M = normalize(vec3(-slabGrad.x, 1.0, -slabGrad.y));
      N = normalize(mix(N, M, (1.0 - puddle) * (1.0 - smoothstep(5.0, 20.0, dist))));
      vec2 seam = abs(fract(vW.xz / vec2(2.0, 1.0)) - 0.5);
      albedo *= (0.76 + 0.44 * sc.b) * (1.0 + 0.38 * sc.a) * (1.0 - 0.48 * smoothstep(0.489, 0.498, max(seam.x, seam.y)) * (1.0 - puddle));
      rough = mix(clamp(rough + (sc.b - 0.5) * 0.22 - sc.a * 0.2, 0.14, 0.68), 0.09, puddle);
    } else if (vSurface.x > 3.0) {
      // Timber stage deck (Paperbark, Wicker).
      mediump vec4 bt = texture(uRelief, vec3(vW.xz * (1.0 / 2.24), 3.0));
      float q = vW.z / 0.14, id = floor(q), fq = fract(q) - 0.5, f = abs(fq);
      mediump float gap = smoothstep(0.468, 0.488, f), near = 1.0 - smoothstep(4.0, 15.0, dist), one = fract(sin(id * 39.3) * 24634.6);
      slabGrad = (bt.rg - 0.5) * 0.8;
      mediump vec3 M = normalize(vec3(-slabGrad.x, 1.0, -slabGrad.y));
      N = normalize(mix(N, M, near));
      mediump float worn = smoothstep(0.42, 0.64, texture(uMacroTex, vW.xz * 0.2).a);
      albedo = mix(vec3(0.07, 0.034, 0.017), vec3(0.17, 0.092, 0.05), bt.b) * (0.65 + 0.6 * one) * mix(1.0, 1.5, worn);
      crease = mix(1.0, 0.28, gap * near);
      rough = mix(0.46, 0.76, worn);
    } else if (old) {
      // Poured concrete from baked seamless tile + 2D noise slices for macro puddles and stains.
      mediump vec4 st = texture(uRelief, vec3(vW.xz * (1.0 / 6.4), 2.0));
      mediump float low = st.b, grit = st.a, stain = texture(uMacroTex, vW.xz * 0.23).a;
      puddle = smoothstep(0.6, 0.38, low + 0.6 * (texture(uMacroTex, vW.xz * 0.07).g - 0.5)) * uWet;
      slabGrad = st.rg - 0.5;
      mediump vec3 M = normalize(vec3(-slabGrad.x, 1.0, -slabGrad.y));
      N = normalize(mix(N, M, (1.0 - puddle) * (1.0 - smoothstep(6.0, 20.0, dist))));
      albedo = vec3(0.052, 0.047, 0.043) * (0.45 + 0.9 * stain) * (0.75 + 0.5 * grit) * mix(1.0, 0.42, puddle);
      rough = mix(0.44 + 0.16 * grit + 0.12 * stain, 0.06, puddle);
    } else {
      puddle = smoothstep(0.42, 0.62, texture(uNoise, vW.xzx * vec3(0.045, 0.045, 0.0)).r) * uWet;
      rough = mix(rough, 0.13, puddle);
      vec2 seam = abs(fract(vW.xz / vec2(2.4, 1.2)) - 0.5);
      albedo *= 1.0 - 0.45 * smoothstep(0.492, 0.498, max(seam.x, seam.y)) * (1.0 - puddle);
    }
    #endif
  #endif
  #ifdef PAVED
  // Paving polished by feet: at night the crowns of the stones give back the lights, the joints stay dull.
  mediump float polish = 0.0;
  if (vSurface.x > 13.0 && vSurface.x < 14.0 && G0.y > 0.95 && uPlain < 0.5 && uDayMix < 0.95) {
    mediump float trod = texture(uNoise, vec3(vW.x * 0.057 - vW.z * 0.025, vW.x * 0.021 + vW.z * 0.019, vW.z * 0.059 + vW.x * 0.027)).r;
    polish = (1.0 - uDayMix) * mix(0.3, 1.0, smoothstep(0.36, 0.6, trod)) * smoothstep(0.35, 0.95, crease);
    rough = mix(rough, 0.36, 0.85 * polish); albedo *= 1.0 - 0.3 * polish;
  }
  #endif
  mediump vec3 F0 = mix(vec3(0.04), albedo, metal);
  mediump float a = rough * rough, a2 = a * a, a2InvPi = a2 * 0.31830989;
  mediump float nv = max(dot(N, V), 0.05), gV = 0.25 / mix(nv, 1.0, 0.3);
  mediump vec3 amb = ambientAt(vW);
  vec4 bR = vec4(0.0), bG = vec4(0.0), bB = vec4(0.0); float bMask = 1.0;
  mediump vec3 diff = amb * (0.55 + 0.45 * N.y), spec = vec3(0.0); vec3 L, E; float slot;
  if (uBounce > 0.0) { bounceSample(vW, N, bR, bG, bB, bMask); diff += bounceEval(bR, bG, bB, N, bMask); }
  FOR_LIGHTS(vW, if (spotAt(li, vW, N, L, E, slot)) {
    mediump float nl = dot(N, L);
    if (nl > 0.0) {
      if (slot > -0.5) E *= shadowAt(int(slot + 0.5), vW);
      shadeFast(E, L, nl, N, V, a2, a2InvPi, gV, F0, diff, spec);
    } else if (thin > 0.0) diff += E * -nl * thin;
  })
  bool doPointSpec = uClipY < -50.0;
  for (int i = 0; i < uPointCount; i++) {
    vec3 d = uPoint[i].xyz - vW;
    float nd = dot(N, d);
    if (nd <= 0.0) { if (thin > 0.0) { float b2 = dot(d, d); diff += uPointColor[i] * (-nd * thin * inversesqrt(b2 + 1e-4) / (b2 + uPoint[i].w * uPoint[i].w)); } continue; }
    float d2 = dot(d, d);
    mediump vec3 pc = uPointColor[i];
    float pcMax = max(pc.r, max(pc.g, pc.b));
    if (d2 > pcMax * 1200.0) continue;
    float inv = inversesqrt(d2 + 1e-4);
    mediump float nl = nd * inv;
    mediump vec3 Ep = pc / (d2 + uPoint[i].w * uPoint[i].w);
    diff += Ep * nl;
    if (doPointSpec && (rough < 0.25 || metal > 0.05 || max(Ep.r, max(Ep.g, Ep.b)) > (rough < 0.6 ? 0.012 : 0.08))) {
      mediump vec3 H = normalize(d * inv + V);
      mediump float nh = max(dot(N, H), 0.0), vh = max(dot(V, H), 0.0), dm = nh * nh * (a2 - 1.0) + 1.0;
      mediump float D = a2InvPi / (dm * dm), f = 1.0 - vh, f2 = f * f;
      spec += Ep * nl * min(D * gV / mix(nl, 1.0, 0.3), 60.0) * (F0 + (1.0 - F0) * f * f2 * f2);
    }
  }
  mediump float sa2 = max(a2, 0.12), sa2InvPi = sa2 * 0.31830989;
  for (int i = 0; i < uScreenCount; i++) {
    E = screenAt(i, vW, N, L);
    if (E.r + E.g + E.b > 0.0) {
      mediump float nl = dot(N, L);
      if (nl > 0.0) shadeFast(E, L, nl, N, V, sa2, sa2InvPi, gV, F0, diff, spec);
    }
  }
  if (uSunCol.r > 0.0) { mediump float nl = dot(N, uSunDir); if (nl > 0.0) shadeFast(uSunCol * sunAt(vW, G0), uSunDir, nl, N, V, sa2, sa2InvPi, gV, F0, diff, spec); else if (thin > 0.0) diff += uSunCol * (-nl * thin * sunAt(vW, -G0)); diff += uGround * (0.5 - 0.5 * N.y); }
  diff *= crease; spec *= crease;
  mediump float fv = 1.0 - max(dot(N, V), 0.0);
  mediump float bGain = vSurface.x > 5.0 ? 0.58 : 0.32;
  mediump vec3 bSpec = uBounce > 0.0 ? bounceEval(bR, bG, bB, reflect(-V, N), bMask) : vec3(0.0);
  mediump vec3 col = albedo * (1.0 - metal) * diff * 0.3183 + spec + F0 * bSpec * bGain * (1.0 - rough * 0.55) * crease + F0 * (amb - uSkyLight * 0.72) * (0.9 + 0.6 * fv * fv);
  #ifdef MIRROR
    vec4 rp = uReflectMatrix * vec4(vW, 1.0); vec2 uv = rp.xy / rp.w * 0.5 + 0.5;
    vec2 wob = old ? (N.xz - G0.xz) * 0.09 + slabGrad * 0.014 * (0.3 + rough)
                   : (texture(uNoise, vec3(vW.xz * 0.35, uTime * 0.02)).rg - 0.5) * 0.02 * (0.3 + rough);
    #ifdef LAKE
      // Shallow water over white salt: slow ripples, and the sky wherever the picture ends.
      vec2 rq = vW.xz * 1.1; float calm = 1.0 / (1.0 + dist * 0.09);
      vec2 rip = vec2(texture(uNoise, vec3(rq * 0.55, uTime * 0.05)).r - 0.5, texture(uNoise, vec3(rq * 0.55 + 0.37, uTime * 0.05 + 0.5)).r - 0.5) + 0.5 * vec2(texture(uNoise, vec3(rq * 1.7, uTime * 0.09)).g - 0.5, texture(uNoise, vec3(rq * 1.7 + 0.6, uTime * 0.09 + 0.5)).g - 0.5);
      vec3 R = reflect(-V, normalize(vec3(rip.x * 0.09 * calm, 1.0, rip.y * 0.09 * calm)));
      vec2 st = uv + rip * vec2(0.022, 0.05) * calm; float inside = step(0.0, st.x) * step(st.x, 1.0) * step(0.0, st.y) * step(st.y, 1.0) * (1.0 - uPlain);
      vec3 water = skyAt(normalize(vec3(R.x, max(R.y, 0.004), R.z)));
      if (inside > 0.5) water = textureLod(uReflection, st, (1.0 - puddle) * 5.0).rgb;
      col = col * 0.62 + water * (0.2 + 0.8 * pow(1.0 - max(dot(N, V), 0.0), 2.6)) * mix(0.72, 1.0, puddle);
    #else
    float fv2 = fv * fv;
    float fres = 0.035 + 0.9 * fv2 * fv2;
    vec3 refl = textureLod(uReflection, vec2(uv.x, uv.y) + wob, rough * 7.0).rgb;
    col += refl * fres * mix(0.45, 1.0, puddle) * step(0.5, N.y);
    #endif
  #endif
  #ifdef PAVED
    if (polish > 0.01) {
      // The sea's mirror picture also holds the fair. Rough stone smears it towards the viewer, so look at three heights along the ray.
      mediump vec3 Rp = reflect(-V, normalize(mix(vec3(0.0, 1.0, 0.0), N, 0.22))), sum = vec3(0.0); Rp.y = max(Rp.y, 0.02); vec3 far = vW + Rp * (11.0 / max(length(Rp.xz), 0.3));
      for (int i = 0; i < 3; i++) {
        vec4 q = uReflectMatrix * vec4(far + vec3(0.0, float(i) * 1.5 - 1.1, 0.0), 1.0); vec2 st = q.xy / q.w * 0.5 + 0.5, e = smoothstep(vec2(0.0), vec2(0.06), st) * smoothstep(vec2(0.0), vec2(0.06), 1.0 - st);
        sum += min(textureLod(uReflection, clamp(st, 0.0, 1.0), 2.6).rgb, vec3(2.5)) * e.x * e.y;
      }
      mediump float gz = 1.0 - max(V.y, 0.0), g2 = gz * gz; col += sum * 0.333 * polish * (0.1 + 1.25 * g2 * gz);
    }
  #endif
  #ifdef EMISSIVE
    col += vEmit;
  #endif
  gl_FragColor = vec4(col, 1.0);
  #endif
}`;

export type Uniforms = Record<string, THREE.IUniform>;

export function createLitMaterial(shared: Uniforms, opts: { emissive?: boolean; mirror?: boolean; matte?: boolean; glow?: boolean; lake?: boolean; paved?: boolean; doubleSided?: boolean } = {}) {
  const defines: Record<string, string> = {};
  if (opts.emissive) defines.EMISSIVE = '';
  if (opts.mirror) defines.MIRROR = '';
  if (opts.matte) defines.MATTE = '';
  if (opts.lake) defines.LAKE = '';
  if (opts.paved) defines.PAVED = '';
  if (opts.glow) defines.GLOW = '';
  return new THREE.ShaderMaterial({ defines, uniforms: shared, vertexShader: VERT, fragmentShader: FRAG, side: opts.doubleSided ? THREE.DoubleSide : THREE.FrontSide });
}
