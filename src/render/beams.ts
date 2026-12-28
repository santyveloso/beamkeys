/** Light beams in haze, solved analytically: one instanced cone per light, no ray marching. */
import * as THREE from 'three';
import { LIGHTS_GLSL, MAX_LIGHTS } from './glsl';
import type { Uniforms } from './lit';

const SIDES = 14;

/** In a room of pictures (`Rig.looks`) the smoke glows around each beam too: the cone is drawn this much wider, with the beam itself in the middle. */
const HALO = 2.6;

const VERT = /* glsl */ `
uniform float uBeamFade;
uniform sampler2D uLights;
flat varying vec4 vA, vB, vC, vE, vCone; // vCone: od, m, C, 1/(k*k)
flat varying vec3 vU, vV, vO;
varying vec3 vW;
void main() {
  int i = gl_InstanceID;
  vA = texelFetch(uLights, ivec2(0, i), 0);
  vB = texelFetch(uLights, ivec2(1, i), 0);
  vC = texelFetch(uLights, ivec2(2, i), 0);
  vE = texelFetch(uLights, ivec2(3, i), 0);
  if (max(vC.r, max(vC.g, vC.b)) < 0.5 || vB.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 d = vB.xyz, u = normalize(cross(abs(d.y) < 0.95 ? vec3(0, 1, 0) : vec3(1, 0, 0), d)), v = cross(d, u);
  vU = u; vV = v;
  if (uBeamFade > 0.0) vA.w *= ${HALO.toFixed(1)};
  float k = vA.w, k2 = k * k, m = 1.0 + k2;
  vec3 o = cameraPosition - vA.xyz + d * vC.w;
  float od = dot(o, d);
  vO = o;
  vCone = vec4(od, m, dot(o, o) - m * od * od, 1.0 / max(k2, 1e-8));
  float z = position.z * vB.w, r = (z + vC.w) * k * ${(1 / Math.cos(Math.PI / SIDES)).toFixed(4)};
  vW = vA.xyz + d * z + (u * position.x + v * position.y) * r;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;

const FRAG = /* glsl */ `
${LIGHTS_GLSL}
uniform sampler2D uHalfDepth;
uniform vec3 uCamForward;
uniform float uHaze, uSmoke;
uniform float uUseDepth;
uniform float uClipY;
flat varying vec4 vA, vB, vC, vE, vCone;
flat varying vec3 vU, vV, vO;
varying vec3 vW;

/** The beam, and the light the smoke around it has caught from it. */
float body(float q, float soft) { return uBeamFade > 0.0 ? 0.62 * beamProfile(min(q * ${(HALO * HALO).toFixed(2)}, 1.0), soft) + 0.12 * uSmoke * (1.0 - q) * (1.0 - q) * exp(-2.2 * q) : beamProfile(q, soft); }
float goboWeight(vec3 p, vec3 ax, vec3 u, vec3 v) {
  float z = max(dot(p, ax), 1e-3), R = z * vA.w;
  vec3 off = p - ax * z;
  float q = min(dot(off, off) / (R * R), 1.0);
  return beamProfile(q, vE.x) * goboMask(int(vE.y + 0.5), vec2(dot(off, u), dot(off, v)) / R, vE.z);
}
void main() {
  vec3 cam = cameraPosition, d = normalize(vW - cam), ax = vB.xyz;
  float T = 1e5, start = 0.0;
  if (uUseDepth > 0.5) {
    float z = texelFetch(uHalfDepth, ivec2(gl_FragCoord.xy), 0).r;
    T = z / max(dot(d, uCamForward), 1e-4);
  } else {
    // Mirror pass: the camera sits below the floor, so the visible part starts at the floor plane.
    if (d.y <= 0.0) discard;
    start = max((uClipY - cam.y) / d.y, 0.0);
  }
  // Quadratic for the infinite cone whose tip sits z0 behind the lens.
  float k = vA.w, kb = uBeamFade > 0.0 ? k / ${HALO.toFixed(1)} : k, z0 = vC.w, od = vCone.x, m = vCone.y, C = vCone.z, invK2 = vCone.w;
  vec3 o = vO;
  float dd = dot(d, ax);
  float A = 1.0 - m * dd * dd, B = dot(o, d) - m * od * dd, q = B * B - A * C;
  float lo = start, hi = T;
  // The slab between the lens and the point where the beam lands.
  if (abs(dd) > 1e-5) {
    float s0 = (z0 - od) / dd, s1 = (z0 + vB.w - od) / dd;
    lo = max(lo, min(s0, s1)); hi = min(hi, max(s0, s1));
  } else if (od < z0 || od > z0 + vB.w) discard;
  if (A > 0.0) {
    if (q <= 0.0) discard;
    float s = sqrt(q);
    lo = max(lo, (-B - s) / A); hi = min(hi, (-B + s) / A);
  } else {
    // Looking almost along the beam: the ray stays inside from one side of the cone onwards.
    float s = sqrt(max(q, 0.0)), r0 = (-B - s) / A, r1 = (-B + s) / A;
    if (dd > 0.0) lo = max(lo, max(r0, r1)); else hi = min(hi, min(r0, r1));
  }
  if (hi <= lo) discard;
  float za = max(od + dd * lo, z0), zb = max(od + dd * hi, z0), dt = hi - lo;
  // Haze scatters forward: beams coming at the camera are much brighter than beams going away.
  float mu = dot(ax, -d), g = uBeamFade > 0.0 ? 0.3 : 0.55, pb = 1.0 + g * g - 2.0 * g * mu, phase = (1.0 - g * g) / (pb * sqrt(pb));
  float zm = 0.5 * (za + zb) - z0;
  // Only beams that hit nothing are this long: they thin out into the sky instead of ending.
  float fade = 1.0 - smoothstep(0.0, vB.w * 0.8, zm) * step(150.0, vB.w);
  // In thick smoke a beam burns white near the lamp, and past a few metres only its ghost goes on, wider and softer.
  float far = 0.0;
  if (uBeamFade > 0.0) {
    float reach = zm * uBeamFade * (1.0 - 0.45 * max(smoothstep(0.018, 0.03, kb) * smoothstep(0.036, 0.031, kb), 1.6 * smoothstep(0.05, 0.065, kb)));
    far = 1.0 - exp(-reach * reach * 2.4); fade *= 0.5 * (1.0 - far) + 0.095 * exp(-reach * 0.35);
    // A wide one seen almost end on would pile up into a ball of light where it lands.
    fade *= 1.0 - smoothstep(0.05, 0.065, kb) * smoothstep(0.25, 0.8, zm / vB.w);
  }
  // Exact integral of 1/z^2 along the ray. The extra term stands in for light scattered more than once.
  float I = dt / (za * zb) + dt * 0.00012 / (0.4 + zb * k);
  float near = smoothstep(0.0, 3.0, 0.5 * (lo + hi)), gain = I * phase * fade * near * uHaze * uSmoke;
  // Too faint to see even in the thickest smoke: skip the expensive part.
  if (max(vC.r, max(vC.g, vC.b)) * gain < 0.0004) discard;
  float w;
  if (vE.y > 0.5 && uUseDepth > 0.5) {
    w = 0.0;
    for (int i = 0; i < 7; i++) w += goboWeight(o + d * (lo + dt * (float(i) + 0.5) / 7.0), ax, vU, vV);
    w /= 7.0;
  } else {
    // Exact algebraic q(t) = 1 + (A*t^2 + 2*B*t + C) / (k^2 * z(t)^2).
    float tm = (lo + hi) * 0.5, zm1 = max(od + dd * tm, 1e-3);
    float qm = clamp(1.0 + ((A * tm + 2.0 * B) * tm + C) * invK2 / (zm1 * zm1), 0.0, 1.0);
    if (uUseDepth < 0.5) {
      w = body(qm, vE.x);
    } else {
      float t0 = lo + dt * 0.2, z0t = max(od + dd * t0, 1e-3);
      float t2 = lo + dt * 0.8, z2t = max(od + dd * t2, 1e-3);
      float q0 = clamp(1.0 + ((A * t0 + 2.0 * B) * t0 + C) * invK2 / (z0t * z0t), 0.0, 1.0);
      float q2 = clamp(1.0 + ((A * t2 + 2.0 * B) * t2 + C) * invK2 / (z2t * z2t), 0.0, 1.0);
      w = uBeamFade > 0.0 ? body(qm, mix(vE.x, 1.0, far)) : (4.0 * beamProfile(qm, vE.x) + beamProfile(q0, vE.x) + beamProfile(q2, vE.x)) * (1.0 / 6.0);
    }
  }
  // Drifting smoke: big banks that hide parts of the beam, and fine curls inside it.
  vec3 wind = vec3(uTime * 0.35, -uTime * 0.05, uTime * 0.14);
  float smoke = 0.0;
  int n = uUseDepth < 0.5 || dt < 2.0 ? 1 : dt < 8.0 ? 2 : 3;
  for (int i = 0; i < n; i++) {
    vec3 P = cam + d * (lo + dt * (float(i) + 0.5) / float(n));
    vec2 big = texture(uNoise, (P + wind) * 0.021).rg;
    float sb = smoothstep(0.36, 0.76, big.r);
    float sf = sb > 0.0 ? smoothstep(0.25, 0.8, texture(uNoise, (P + wind * 2.0) * 0.085 + big.g * 0.12).g) : 0.0;
    smoke += 0.1 + 2.7 * sb * (0.35 + 1.3 * sf);
  }
  smoke /= float(n);
  if (uBeamFade > 0.0) smoke = mix(smoke, 0.8, 0.7);
  gl_FragColor = vec4(vC.rgb * gain * w * smoke, 0.0);
}`;

export function createBeams(shared: Uniforms) {
  const cone = new THREE.CylinderGeometry(1, 1, 1, SIDES, 1, false).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = cone.index;
  geo.setAttribute('position', cone.getAttribute('position'));
  geo.instanceCount = MAX_LIGHTS;
  // Back faces only: one layer per beam, and it still works with the camera inside the light.
  const mat = new THREE.ShaderMaterial({
    uniforms: shared, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide,
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}
