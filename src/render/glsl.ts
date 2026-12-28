/** GLSL shared by every material: the light list, the light grid, screens as area lights and noise. */
export const MAX_LIGHTS = 254;
export const MAX_POINTS = 24;
export const MAX_SCREENS = 12;
/** Light grid: cells across X and Z, height slabs, and lights per cell (4 per texel). */
export const GRID = 48;
export const SLABS = 8;
export const CELL_TEXELS = 8;

export const LIGHTS_GLSL = /* glsl */ `
precision highp sampler3D;
uniform float uBeamFade;
uniform sampler2D uLights;      // 4 texels per light
uniform sampler2D uGrid;        // light indices per cell, 255 = end
uniform vec4 uGridBounds;       // min x, min z, cells per metre x, z
uniform float uSlabHeight;
uniform vec3 uSkyLight; // evening sky, zero at night
uniform vec4 uPoint[${MAX_POINTS}];     // position, soft radius
uniform vec3 uPointColor[${MAX_POINTS}];
uniform int uPointCount;
uniform vec4 uScreenPos[${MAX_SCREENS}];    // centre, area
uniform vec4 uScreenDir[${MAX_SCREENS}];    // normal, brightness
uniform vec4 uScreenUv[${MAX_SCREENS}];     // centre u, v
uniform int uScreenCount;
uniform sampler2D uVisual;
uniform sampler3D uNoise;
uniform float uTime;
uniform vec3 uAmbient;          // light bounced around the stage by the whole rig
uniform vec4 uStageBox;         // centre x, z, radius of the lit area, floor height

/** Light pattern across the beam. q = squared radius, 0 at the axis and 1 at the edge. */
float beamProfile(float q, float soft) {
  return mix(smoothstep(1.0, 0.5, q), (1.0 - q) * (1.0 - q), soft);
}
/** Gobo wheels: 1 spokes, 2 dots, 3 breakup. */
float goboMask(int g, vec2 p, float a) {
  if (g == 0) return 1.0;
  float r = length(p), t = atan(p.y, p.x) + a;
  if (g == 1) return 1.35 * smoothstep(-0.12, 0.12, cos(t * 5.0) - 0.15);
  if (g == 2) {
    float ring = floor(r * 3.0), n = 1.0 + ring * 6.0;
    vec2 c = vec2(fract(t / 6.2832 * n) - 0.5, fract(r * 3.0) - 0.5);
    return 1.7 * smoothstep(0.42, 0.3, length(c * vec2(ring < 0.5 ? 0.3 : 1.0, 1.0)));
  }
  return 1.5 * smoothstep(-0.1, 0.35, sin(t * 3.0 + r * 7.0) * cos(t * 2.0 - r * 4.0 + 1.0));
}
void beamFrame(vec3 d, out vec3 u, out vec3 v) {
  u = normalize(cross(abs(d.y) < 0.95 ? vec3(0, 1, 0) : vec3(1, 0, 0), d));
  v = cross(d, u);
}
/** Light arriving at P from spotlight i. False when P is outside the cone or the surface faces away. N = 0 for smoke. */
bool spotAt(int i, vec3 P, vec3 N, out vec3 L, out vec3 E, out float shadow) {
  vec4 a = texelFetch(uLights, ivec2(0, i), 0), b = texelFetch(uLights, ivec2(1, i), 0);
  vec3 d = P - a.xyz;
  if (dot(N, d) > 0.0) return false;
  float z = dot(d, b.xyz);
  if (z < 0.0 || z > b.w) return false;
  vec4 c = texelFetch(uLights, ivec2(2, i), 0);
  float zz = z + c.w, R = zz * a.w;
  vec3 off = d - b.xyz * z;
  float off2 = dot(off, off);
  float q = off2 / (R * R);
  if (q >= 1.0) return false;
  vec4 e = texelFetch(uLights, ivec2(3, i), 0);
  shadow = e.w;
  float w = beamProfile(q, e.x);
  if (e.y > 0.5) { vec3 u, v; beamFrame(b.xyz, u, v); w *= goboMask(int(e.y + 0.5), vec2(dot(off, u), dot(off, v)) / R, e.z); }
  L = -d * inversesqrt(z * z + off2 + 1e-8);
  E = c.rgb * w / (zz * zz) * (uBeamFade > 0.0 ? (a.w > 0.05 ? 0.012 : 0.2) * exp(-z * uBeamFade) : 1.0);
  return true;
}
/** First texel of the light list for the cell that contains P. */
ivec2 gridCell(vec3 P) {
  ivec2 c = ivec2(clamp((P.xz - uGridBounds.xy) * uGridBounds.zw, vec2(0), vec2(${GRID - 1}.0)));
  int s = int(clamp(P.y / uSlabHeight, 0.0, ${SLABS - 1}.0));
  return ivec2(c.x * ${CELL_TEXELS}, c.y + s * ${GRID});
}
#define FOR_LIGHTS(P, BODY) { ivec2 cell_ = gridCell(P); for (int t_ = 0; t_ < ${CELL_TEXELS}; t_++) { \
  vec4 ids_ = texelFetch(uGrid, cell_ + ivec2(t_, 0), 0) * 255.0 + 0.5; bool end_ = false; \
  for (int k_ = 0; k_ < 4; k_++) { int li = int(ids_[k_]); if (li >= 255) { end_ = true; break; } BODY } \
  if (end_) break; } }

vec3 pointAt(int i, vec3 P, out vec3 L) {
  vec3 d = uPoint[i].xyz - P;
  float d2 = dot(d, d);
  L = d * inversesqrt(d2 + 1e-4);
  return uPointColor[i] / (d2 + uPoint[i].w * uPoint[i].w);
}
vec3 screenAt(int i, vec3 P, vec3 N, out vec3 L) {
  vec3 d = uScreenPos[i].xyz - P;
  float facing = -dot(uScreenDir[i].xyz, d);
  L = N;
  if (facing <= 0.0 || dot(N, d) < 0.0) return vec3(0.0);
  float d2 = dot(d, d), inv = inversesqrt(d2 + 1e-4);
  L = d * inv; facing *= inv;
  return textureLod(uVisual, uScreenUv[i].xy, 6.0).rgb * uScreenDir[i].w * uScreenPos[i].w * facing / (d2 * 3.14 + uScreenPos[i].w);
}
uniform sampler3D uBounceTex;
uniform vec3 uBounceMin, uBounceSize;
uniform float uBounce, uBounceFade; // uBounce = 0 off; uBounceFade = 1 fades outdoors at grid edges
/** Samples the packed R, G, B bands of the bounce grid once (3 reads total). */
void bounceSample(vec3 P, vec3 N, out vec4 bR, out vec4 bG, out vec4 bB, out float bMask) {
  vec3 q = (P + N * 0.3 - uBounceMin) / uBounceSize;
  float y = clamp(q.y * 5.0, 0.5, 4.5);
  vec3 e = smoothstep(vec3(0.0), vec3(0.08), q) * smoothstep(vec3(1.0), vec3(0.92), q);
  bMask = mix(1.0, e.x * e.y * e.z, uBounceFade);
  bR = textureLod(uBounceTex, vec3(q.x, y * (1.0 / 15.0), q.z), 0.0);
  bG = textureLod(uBounceTex, vec3(q.x, (y + 5.0) * (1.0 / 15.0), q.z), 0.0);
  bB = textureLod(uBounceTex, vec3(q.x, (y + 10.0) * (1.0 / 15.0), q.z), 0.0);
}
vec3 bounceEval(vec4 bR, vec4 bG, vec4 bB, vec3 dir, float bMask) {
  vec4 n = vec4(dir * 0.66, 0.42);
  return max(vec3(dot(bR, n), dot(bG, n), dot(bB, n)), 0.0) * (uBounce * bMask);
}
/** Light that arrives at P from the walls and the floor around it, for a surface that faces N. */
vec3 bounceAt(vec3 P, vec3 N) {
  if (uBounce <= 0.0) return vec3(0.0);
  vec4 bR, bG, bB; float bMask; bounceSample(P, N, bR, bG, bB, bMask);
  return bounceEval(bR, bG, bB, N, bMask);
}
/** Ambient bounce fades with distance from the stage. */
vec3 ambientAt(vec3 P) {
  vec2 d = (P.xz - uStageBox.xy) / uStageBox.z;
  return uAmbient * (uBounce > 0.0 ? 0.3 : 1.0) / (1.0 + 2.5 * dot(d, d)) + uSkyLight;
}
`;

export const AGX_GLSL = /* glsl */ `
/** AgX tone curve (Troy Sobotka), minimal fit by Benjamin Wrensch (MIT). Bright colours roll off to white like film. */
vec3 agx(vec3 c) {
  const mat3 A = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104);
  const mat3 B = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
  vec3 x = clamp((log2(max(A * c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0), x2 = x * x, x4 = x2 * x2;
  x = 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
  // Look: deeper blacks and richer colour than the neutral base.
  x = pow(max(x, 0.0), vec3(1.32));
  float l = dot(x, vec3(0.2126, 0.7152, 0.0722));
  return clamp(B * (l + (x - l) * 1.42), 0.0, 1.0);
}
`;

/** Net of light that ripples throw on the bed under them. About 0 in the meshes and 1 on the threads; `t` in seconds. */
export const CAUSTIC_GLSL = /* glsl */ `
float caustic(vec2 at, float t) {
  vec2 p = mod(at * 6.2832, 6.2832) - 250.0, i = p; float c = 1.0;
  for (int n = 0; n < 4; n++) { float s = t * (1.0 - 3.5 / float(n + 1)); i = p + vec2(cos(s - i.x) + sin(s + i.y), sin(s - i.y) + cos(s + i.x)); c += 1.0 / length(vec2(p.x / (sin(i.x + s) * 200.0), p.y / (cos(i.y + s) * 200.0))); }
  c = 1.17 - pow(c * 0.25, 1.4); c = abs(c); c *= c; c *= c; return min(c * c, 1.6);
}`;
export const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** Colour of the sky in a direction. Shared by the sky itself and by water that mirrors it. */
export const SKY_GLSL = /* glsl */ `
uniform float uDusk, uNight, uDayMix, uDawn, uStars; uniform vec3 uSunDir; // uStars: clear air; 1 with the stars drawn, -1 without them; kind of evening: 1 dusk, 2 late, 3 rose, 4 coast, 5 desert, 6 lagoon, 7 storm; then how much of the sky is night and how much is day
/** Where the moon stands, in places with a clear night. */
const vec3 MOON = vec3(-0.352053, 0.376057, -0.857130);
float skyHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 nightSky(vec3 d) {
  float y = max(d.y, 0.0);
  vec3 c = mix(vec3(0.0042, 0.0045, 0.0075), vec3(0.0007, 0.0009, 0.0018), smoothstep(0.0, 0.45, y)) + uAmbient * 0.045 * exp(-y * 9.0);
  vec2 g = vec2(atan(d.x, d.z) * 90.0, d.y * 110.0), i = floor(g); float s = skyHash(i);
  c += step(0.988, s) * smoothstep(0.35, 0.0, length(fract(g) - 0.5)) * 0.07 * skyHash(i + 3.0) * smoothstep(0.12, 0.4, y) * smoothstep(0.03, 0.008, uAmbient.b + uAmbient.r);
  // Desert: no lamp for miles. Thousands of stars, and the Milky Way standing over the stage.
  if (uStars * uNight > 0.02 || (uDusk > 4.5 && uDusk < 5.5)) {
    vec3 a = normalize(vec3(0.92, 0.3, 0.12)); float side = dot(d, a), dust = texture(uNoise, d * 0.9 + 0.2).r * 0.6 + texture(uNoise, d * 2.3).r * 0.4, band = exp(-side * side * 26.0), gapp = smoothstep(0.42, 0.62, texture(uNoise, d * 1.7 + 0.6).r) * exp(-side * side * 160.0);
    c = mix(vec3(0.005, 0.0065, 0.0115), vec3(0.0014, 0.0019, 0.0042), smoothstep(0.0, 0.6, y)) + uAmbient * 0.02 * exp(-y * 9.0) + vec3(0.046, 0.041, 0.052) * band * smoothstep(0.3, 0.7, dust) * (1.0 - 0.8 * gapp);
    for (int l = 0; l < 2; l++) { float z = l == 0 ? 85.0 : 150.0; vec3 q = d * z, e = floor(q); float h = fract(sin(dot(e, vec3(127.1, 311.7, 74.7))) * 43758.5453), r = fract(h * 517.3); if (h > (l == 0 ? 0.985 : 0.94 - 0.09 * band)) c += mix(vec3(1.0, 0.8, 0.62), vec3(0.72, 0.84, 1.0), r) * smoothstep(0.42, 0.0, length(fract(q) - 0.5)) * (l == 0 ? 0.6 : 0.34) * (0.15 + r * r) * (0.8 + 0.2 * sin(uTime * (1.0 + 3.0 * r) + h * 900.0)) * smoothstep(0.0, 0.1, y); }
    if (uStars > 0.5) { float far = acos(clamp(dot(d, MOON), -1.0, 1.0)), face = smoothstep(0.0225, 0.0205, far); c *= 0.62; c = c * (1.0 - face) * vec3(1.0, 1.12, 1.35) + vec3(0.9, 0.9, 0.82) * face * (0.75 + 0.9 * texture(uNoise, d * 9.0).r) + vec3(0.05, 0.062, 0.085) * exp(-far * 5.0); }
    return c;
  }
  return c;
}
vec3 eveningSky(vec3 d) {
  float y = max(d.y, 0.0);
  // Storm: a lid of slate cloud, torn open for one ember low over the sea.
  if (uDusk > 6.5) {
    vec2 q = d.xz / (y + 0.17); float n = texture(uNoise, vec3(q * 0.075, 0.2 + uTime * 0.0012)).r * 0.5 + texture(uNoise, vec3(q * 0.18 + 0.3, 0.5)).r * 0.29 + texture(uNoise, vec3(q * 0.43, 0.8)).r * 0.14 + texture(uNoise, vec3(q * 1.0, 0.4)).r * 0.07, az = atan(d.x, -d.z) - 0.62;
    vec3 k = mix(vec3(0.27, 0.32, 0.4), vec3(0.085, 0.115, 0.17), smoothstep(0.0, 0.62, y)) * mix(0.5, 1.45, smoothstep(0.38, 0.62, n)); float gap = exp(-y * 8.0) * exp(-az * az * 2.6);
    return k + vec3(1.5, 0.62, 0.2) * gap * (0.35 + 1.1 * smoothstep(0.4, 0.62, n)) + vec3(2.4, 1.1, 0.4) * exp(-abs(y - 0.035) * 55.0) * exp(-az * az * 9.0) * smoothstep(0.36, 0.5, n) + vec3(0.3, 0.12, 0.09) * smoothstep(0.5, 0.6, n) * exp(-y * 2.6) * exp(-az * az * 0.8);
  }
  // Coast: a real sun on the water, fire under the clouds, violet above.
  if (uDusk > 3.5 && uDusk < 4.5) {
    float sun = max(dot(normalize(vec3(d.x, 0.0, d.z)), vec3(0.5056, 0.0, -0.8628)), 0.0); vec2 q = d.xz / (y + 0.13);
      float az = acos(clamp(sun, 0.0, 1.0)), ang = length(vec2(az, y - 0.075)), warm = exp(-az * 0.9);
      vec3 r = mix(vec3(1.25, 0.46, 0.13) * (0.45 + 0.75 * warm), vec3(0.4, 0.2, 0.27), smoothstep(0.0, 0.26, y)); r = mix(r, vec3(0.12, 0.09, 0.2), smoothstep(0.2, 0.8, y));
      r += vec3(2.2, 0.95, 0.25) * exp(-ang * 7.0) + vec3(22.0, 10.0, 3.0) * smoothstep(0.022, 0.017, ang);
      vec2 w = q * vec2(0.8, 1.0); float m = texture(uNoise, vec3(w * vec2(0.07, 0.15) + uTime * 0.0006, 0.15)).r * 0.5 + texture(uNoise, vec3(w * vec2(0.17, 0.33) + 0.4, 0.4)).r * 0.28 + texture(uNoise, vec3(w * vec2(0.43, 0.8), 0.8)).r * 0.15 + texture(uNoise, vec3(w * vec2(1.1, 1.9), 0.6)).r * 0.07;
      float body = smoothstep(0.44, 0.57, m) * smoothstep(0.05, 0.16, y), under = smoothstep(0.42, 0.5, m) * (1.0 - smoothstep(0.5, 0.62, m)) * smoothstep(0.05, 0.16, y);
      r = mix(r, mix(vec3(0.3, 0.12, 0.13), vec3(0.085, 0.065, 0.13), smoothstep(0.1, 0.7, y)), body * 0.85) + mix(vec3(1.5, 0.4, 0.13), vec3(0.62, 0.17, 0.22), smoothstep(0.12, 0.6, y)) * under * (0.25 + 0.85 * warm);
      return r;
    }
    // Last light: ember where the sun goes down, violet above, long banks of cloud lit from below.
    float sun = max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(-0.35, 0.0, -0.92))), 0.0), low = exp(-y * 4.2);
    vec3 k = mix(vec3(0.2, 0.16, 0.25), vec3(0.62, 0.27, 0.16), exp(-y * 1.7));
    k += vec3(1.25, 0.42, 0.05) * low * (0.3 + 0.9 * sun * sun);
    k += vec3(3.0, 1.5, 0.5) * exp(-14.0 * length(vec2(acos(clamp(sun, 0.0, 1.0)), (y - 0.03) * 1.6))) * step(d.z, 0.0);
    vec2 q = d.xz / (y + 0.13);
    float n = texture(uNoise, vec3(q * vec2(0.075, 0.2), uTime * 0.0015)).r * 0.55 + texture(uNoise, vec3(q * vec2(0.19, 0.47) + 0.4, 0.3)).r * 0.3 + texture(uNoise, vec3(q * vec2(0.5, 1.1), 0.7)).r * 0.15;
    float bank = smoothstep(0.45, 0.56, n) * smoothstep(0.02, 0.12, y), rimLit = smoothstep(0.42, 0.47, n) * (1.0 - smoothstep(0.47, 0.54, n));
    k = mix(k, vec3(0.11, 0.075, 0.1) + vec3(0.42, 0.12, 0.05) * exp(-y * 2.4) * (0.25 + 0.75 * sun), bank * 0.88) + vec3(1.3, 0.5, 0.12) * rimLit * exp(-y * 2.0) * (0.2 + 0.8 * sun) * smoothstep(0.02, 0.12, y);
    // Later: the glow sinks to the horizon and the blue comes down.
    if (uDusk > 1.5 && uDusk < 2.5) k = mix(k * vec3(0.62, 0.55, 0.6), vec3(0.045, 0.075, 0.17) * (0.55 + 0.9 * bank * 0.3), smoothstep(0.02, 0.5, y));
    // Rose: after sunset on the salt. Peach at the horizon, pink cloud, lilac above.
    if (uDusk > 2.5 && uDusk < 3.5) {
      vec3 r = mix(vec3(1.0, 0.45, 0.4), vec3(0.46, 0.27, 0.52), smoothstep(0.0, 0.24, y)); r = mix(r, vec3(0.2, 0.17, 0.42), smoothstep(0.2, 0.9, y));
      r += vec3(0.75, 0.36, 0.12) * exp(-y * 9.0) * pow(max(dot(normalize(vec3(d.x, 0.0, d.z)), vec3(-0.83, 0.0, -0.55)), 0.0), 2.0);
      float puff = smoothstep(0.4, 0.62, n) * smoothstep(0.015, 0.16, y);
      k = mix(r, mix(vec3(0.95, 0.36, 0.38), vec3(0.62, 0.3, 0.5), smoothstep(0.1, 0.7, y)), puff * 0.85) * 0.85;
    }
  return k;
}
/** Thin cloud over blue, with the dust or the salt of each place on the horizon. */
vec3 daySky(vec3 d) {
  float y = max(d.y, 0.0); vec3 low = uDusk > 3.5 && uDusk < 4.5 ? vec3(0.5, 0.74, 0.95) : uDusk > 2.5 && uDusk < 3.5 ? vec3(0.86, 0.72, 0.82) : abs(uStars) > 0.5 ? vec3(0.6, 0.75, 0.92) : vec3(0.74, 0.76, 0.8);
  vec3 b = mix(vec3(0.34, 0.58, 0.92), vec3(0.06, 0.2, 0.58), pow(smoothstep(0.0, 0.75, y), 0.6)); b = mix(b, low, exp(-y * 7.0)); vec2 q = d.xz / (y + 0.14);
  float n = texture(uNoise, vec3(q * vec2(0.06, 0.13), uTime * 0.001)).r * 0.55 + texture(uNoise, vec3(q * vec2(0.17, 0.33) + 0.4, 0.3)).r * 0.3 + texture(uNoise, vec3(q * vec2(0.5, 0.9), 0.7)).r * 0.15, puff = smoothstep(0.47, 0.62, n) * smoothstep(0.03, 0.2, y);
  float glare = max(dot(d, uSunDir), 0.0);
  return mix(b, mix(vec3(1.02, 1.03, 1.06), vec3(0.66, 0.72, 0.82), smoothstep(0.56, 0.74, n)), puff * 0.85) + vec3(1.2, 1.05, 0.8) * (pow(glare, 350.0) * 6.0 + pow(glare, 12.0) * 0.12);
}
vec3 skyAt(vec3 d) {
  // Day by the sea: thin white streaks of ice on a deep blue, then a pink evening.
  if (uDusk > 5.5 && uDusk < 6.5) {
    float y = max(d.y, 0.0); vec3 c = nightSky(d);
    vec3 b = mix(vec3(0.42, 0.66, 0.95), vec3(0.06, 0.2, 0.6), pow(smoothstep(0.0, 0.75, y), 0.6)); vec2 q = d.xz / (y + 0.16);
    vec2 w = vec2(dot(q, vec2(0.94, 0.34)), dot(q, vec2(-0.34, 0.94))); float bend = texture(uNoise, vec3(w * 0.05, 0.3)).r, m = texture(uNoise, vec3(w * vec2(0.055, 0.21) + vec2(uTime * 0.0004, bend * 0.6), 0.2)).r * 0.55 + texture(uNoise, vec3(w * vec2(0.13, 0.62) + bend, 0.5)).r * 0.3 + texture(uNoise, vec3(w * vec2(0.4, 1.9) + bend * 2.0, 0.8)).r * 0.15;
    float veil = smoothstep(0.44, 0.68, m) * smoothstep(0.02, 0.2, y), eve = 4.0 * uNight * (1.0 - uNight), low = exp(-y * 4.0);
    b = mix(b, vec3(1.0, 1.02, 1.06), veil * 0.8) + vec3(1.2, 1.1, 0.9) * pow(max(dot(d, uSunDir), 0.0), 350.0) * 6.0;
    b = mix(b * (1.0 - uNight), mix(vec3(0.3, 0.2, 0.42), vec3(1.15, 0.42, 0.36), low) * (0.8 + 0.5 * veil), eve * 0.85);
    if (uDawn > 0.5) b = mix(b, dot(b, vec3(0.3, 0.55, 0.15)) * mix(vec3(1.22, 0.92, 0.95), vec3(0.62, 0.95, 1.5), smoothstep(0.0, 0.45, d.y)), eve * 0.8);
    return mix(b, c, smoothstep(0.55, 1.0, uNight));
  }
  vec3 c = uNight > 0.002 ? nightSky(d) : vec3(0.0);
  if (uNight > 0.998) return c;
  vec3 e = vec3(0.0);
  if (uDayMix < 0.998) { bool other = uDawn > 0.5 && !(uDusk > 3.5 && uDusk < 4.5); e = eveningSky(vec3(other ? -d.x : d.x, d.yz)); if (uDawn > 0.5) { float g = dot(e, vec3(0.3, 0.55, 0.15)); e = mix(vec3(g), e, 0.62) * mix(vec3(0.98, 0.84, 1.0), vec3(0.62, 0.86, 1.35), smoothstep(0.02, 0.5, d.y)); } }
  if (uDayMix > 0.002) e = mix(e, daySky(d), uDayMix);
  e = mix(e, dot(e, vec3(0.3, 0.55, 0.15)) * mix(vec3(0.62, 0.6, 1.1), vec3(0.26, 0.46, 1.25), smoothstep(0.0, 0.4, d.y)), 0.92 * smoothstep(0.1, 0.62, uNight)); // The blue hour.
  return mix(e, c, uNight);
}
`;
