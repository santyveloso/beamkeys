/**
 * Water by its optics, for any stage. The place supplies uNoise, uTime, skyAt() and its own lamps; these give shape and colour.
 * `swell`: open water as a sum of waves. Waves too small for a pixel stop being drawn and make the surface rougher instead,
 * so the distance never shows a pattern. `foamAt`: breakers and lace. `poolColour`: light that goes in, meets the bed, and
 * loses on the way what that depth of water takes.
 */
export const WATER_GLSL = /* glsl */ `
struct Swell { vec2 slope; float height; float rough; };
/** foot: metres of water inside one pixel. */
Swell swell(vec2 p, float t, float foot) {
  Swell s = Swell(vec2(0.0), 0.0, 0.0008); float f = 0.34, a = 0.2, turn = 0.0;
  for (int i = 0; i < 18; i++) {
    float th = 2.15 + 1.15 * sin(turn), x, w, dw, keep = 1.0 - smoothstep(0.35, 1.5, foot * f); vec2 d = vec2(cos(th), sin(th));
    s.rough += a * a * f * f * 0.16 * (1.0 - keep * keep);
    if (keep > 0.0) { x = dot(p, d) * f + t * sqrt(9.8 * f) + turn * 3.1; w = exp(sin(x) - 1.0); dw = w * cos(x); s.slope += d * dw * a * f * keep; s.height += (w - 0.47) * a * keep; p -= d * dw * a * 0.55; }
    f *= 1.27; a *= 0.775; turn += 2.399;
  }
  return s;
}
/** Sunlight thrown back by all the small facets inside a pixel. */
float glitter(vec3 N, vec3 V, vec3 L, float rough) {
  vec3 H = normalize(L + V); float c = max(dot(N, H), 0.0001), c2 = c * c, f = 0.02 + 0.98 * pow(1.0 - max(dot(H, V), 0.0), 5.0);
  return min(f * exp((c2 - 1.0) / (c2 * rough)) / (3.1416 * rough * c2 * c2) * step(0.0, L.y) * 0.25 / max(dot(N, V), 0.12), 40.0);
}
float lace(vec2 p, float t) {
  vec3 a = texture(uNoise, vec3(p * 0.21, t * 0.02)).rgb, b = texture(uNoise, vec3(p * mat2(0.8, 0.6, -0.6, 0.8) * 0.83 + a.xy * 0.3, t * 0.05)).rgb;
  return (1.0 - abs(a.b * 2.0 - 1.0) * 1.7) * 0.42 + (1.0 - abs(b.r * 2.0 - 1.0) * 1.9) * 0.58;
}
/** shore: metres to the coast. Breakers run in, burst, and leave threads that thin out behind them. */
float foamAt(vec2 p, float shore, float height, float t) {
  float w = texture(uNoise, vec3(p * 0.017, 0.2)).r, run = fract(shore * 0.085 + t * 0.075 + w * 2.6), front = smoothstep(0.0, 0.05, run) * exp(-run * 4.2);
  float much = front * exp(-shore * 0.075) * 0.95 + exp(-shore * 0.5) * 0.75 + smoothstep(0.32, 0.6, height) * 0.22;
  if (much < 0.03) return 0.0;
  float l = lace(p, t); return smoothstep(1.0 - much, 1.32 - much * 0.6, l + 0.12);
}
/** depth: metres. bed: colour of the bottom. murk: colour of the water itself. take: what a metre removes of each colour. */
vec3 poolColour(float depth, vec3 bed, vec3 murk, vec3 take, float viewY, vec3 lightIn, vec3 onBed) {
  float down = sqrt(1.0 - (1.0 - viewY * viewY) * 0.565); vec3 left = exp(-take * depth * (1.0 + 1.0 / down));
  return bed * onBed * left + murk * lightIn * (1.0 - left);
}
`;
