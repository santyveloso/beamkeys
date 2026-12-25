/** One bird of the lagoon, a metre and a half tall, looking along +z: feather by feather, because you can walk right up to it. */
import * as THREE from 'three';
import { V, clamp } from './kit';

type Far = (p: THREE.Vector3) => THREE.Vector3;
const PINK = [0.98, 0.62, 0.58], PALE = [1, 0.77, 0.72], ROSE = [0.96, 0.4, 0.38], CORAL = [0.93, 0.27, 0.27], BLACK = [0.045, 0.035, 0.045], LEG = [0.86, 0.36, 0.42];
/** What a surface is made of: down, a single feather, or skin and horn. */
const DOWN = 0, VANE = 1, HORN = 2;
const HEAD = V(0, 1.45, 0.4), AWAY = V(0, 0.94, 1.1);

/** `aK`: which part moves (0 body, 1 neck and head, 2-3 legs, 4-5 wings); `aFar`: where the point is when it flies; `aU`: along, across, material. */
export function wader() {
  const pos: number[] = [], nor: number[] = [], far: number[] = [], K: number[] = [], C: number[] = [], U: number[] = [], ix: number[] = [];
  const vert = (p: THREE.Vector3, n: THREE.Vector3, k: number, c: readonly number[], u: number, v: number, m: number, f?: Far) => { pos.push(...p.toArray()); nor.push(...n.toArray()); K.push(k); C.push(...c); U.push(u, v, m); far.push(...(f ? f(p.clone()) : p).toArray()); return K.length - 1; };
  /** A skin over rings: `at` gives the middle, the two half widths and the colour of ring u. */
  const skin = (N: number, R: number, k: number, m: number, at: (u: number) => { c: THREE.Vector3; x: number; y: number; t: THREE.Vector3; col: readonly number[] }, f?: (u: number) => Far) => {
    const o = K.length; for (let i = 0; i <= N; i++) { const u = i / N, q = at(u), up = V(0, q.t.z, -q.t.y).normalize(); for (let j = 0; j < R; j++) { const a = (j / R) * Math.PI * 2, d = V(Math.cos(a) * q.x, 0, 0).addScaledVector(up, Math.sin(a) * q.y), n = V(Math.cos(a) / Math.max(q.x, 1e-3), 0, 0).addScaledVector(up, Math.sin(a) / Math.max(q.y, 1e-3)).normalize(); if (i === 0) n.sub(q.t).normalize(); if (i === N) n.add(q.t).normalize(); vert(d.add(q.c), n, k, q.col, u, j / R, m, f?.(u)); } }
    for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { const a = o + i * R + j, b = o + i * R + ((j + 1) % R); ix.push(a, b, a + R, b, b + R, a + R); }
  };
  const along = (v: readonly number[], u: number) => { const n = v.length - 1, x = clamp(u) * n, i = Math.min(n - 1, Math.floor(x)), t = x - i, g = (k: number) => v[clamp(k, 0, n)], [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); };

  // Body: full breast, arched back, a short tail.
  skin(24, 18, 0, DOWN, (u) => ({ c: V(0, along([0.935, 0.91, 0.875, 0.86, 0.857, 0.85, 0.84, 0.825], u), along([0.3, 0.25, 0.15, 0.01, -0.12, -0.24, -0.34, -0.42], u)), x: Math.max(0.003, along([0.012, 0.082, 0.134, 0.15, 0.137, 0.1, 0.055, 0.012], u)), y: Math.max(0.003, along([0.012, 0.09, 0.143, 0.158, 0.143, 0.1, 0.052, 0.008], u)), t: V(0, 0, -1), col: u < 0.3 ? PALE : PINK }));
  for (let j = -3; j <= 3; j++) feather(V(j * 0.012, 0.85, -0.33), V(j * 0.03, 0.8 - 0.006 * j * j, -0.5 + 0.012 * j * j), 0.022, 0, PINK, DOWN);
  // The neck: an S at rest, a straight line in the air. Both are the same tube, ring by ring.
  const rest = new THREE.CatmullRomCurve3([V(0, 0.89, 0.17), V(0, 0.99, 0.34), V(0, 1.17, 0.335), V(0, 1.33, 0.245), V(0, 1.455, 0.285), V(0, 1.46, 0.385)]), fly = new THREE.CatmullRomCurve3([V(0, 0.9, 0.17), V(0, 0.92, 0.42), V(0, 0.92, 0.62), V(0, 0.93, 0.8), V(0, 0.95, 0.98), V(0, 0.945, 1.085)]);
  const thick = (u: number) => along([0.088, 0.056, 0.042, 0.035, 0.031, 0.029, 0.031], u);
  skin(34, 12, 1, DOWN, (u) => { const r = thick(u); return { c: rest.getPoint(u), x: r, y: r, t: rest.getTangent(u), col: PALE }; }, (u) => { const a = rest.getPoint(u), t = rest.getTangent(u), b = fly.getPoint(u), s = fly.getTangent(u), q = new THREE.Quaternion().setFromUnitVectors(t, s); return (p) => p.sub(a).applyQuaternion(q).add(b); });
  const nod: Far = (v) => v.sub(HEAD).applyAxisAngle(V(1, 0, 0), -0.35).add(AWAY);
  skin(12, 12, 1, DOWN, (u) => { const w = Math.sin(Math.PI * clamp(u * 0.94 + 0.03)) ** 0.6; return { c: V(0, along([1.462, 1.466, 1.46, 1.45], u), 0.335 + 0.125 * u), x: 0.039 * w, y: 0.046 * w, t: V(0, -0.08, 1).normalize(), col: PALE }; }, () => nod);
  // The beak goes straight, then breaks downwards; only the end is black.
  const beak = new THREE.CatmullRomCurve3([V(0, 1.452, 0.43), V(0, 1.44, 0.49), V(0, 1.408, 0.53), V(0, 1.36, 0.535), V(0, 1.325, 0.52)]);
  skin(16, 10, 1, HORN, (u) => ({ c: beak.getPoint(u), x: along([0.026, 0.021, 0.018, 0.013, 0.004], u), y: along([0.032, 0.027, 0.026, 0.018, 0.004], u), t: beak.getTangent(u), col: u > 0.56 ? BLACK : [0.98, 0.8, 0.74] }), () => nod);
  for (const s of [-1, 1]) for (const [r, x, c] of [[0.0095, 0.031, [0.98, 0.78, 0.3]], [0.006, 0.0365, [0.01, 0.01, 0.01]]] as const) skin(6, 8, 1, HORN, (u) => { const w = Math.sin(Math.PI * clamp(u, 0.02, 0.98)); return { c: V(s * x, 1.47, 0.405 + r * (2 * u - 1)), x: r * w * 0.7, y: r * w, t: V(0, 0, 1), col: c }; }, () => nod);
  for (const s of [-1, 1]) {
    const k = s < 0 ? 2 : 3, X = s * 0.045;
    // Thigh in down, a thin shin with its joint, three toes and the web between them.
    skin(26, 8, k, HORN, (u) => { const y = 0.84 - 0.83 * u, joint = Math.exp(-(((y - 0.45) / 0.022) ** 2)), r = 0.0105 + 0.0095 * joint + 0.02 * clamp((y - 0.7) / 0.14) + 0.003 * clamp((0.05 - y) / 0.05); return { c: V(X, y, -0.02), x: r, y: r, t: V(0, -1, 0), col: joint > 0.3 ? CORAL : y > 0.74 ? PINK : LEG }; });
    const heel = V(X, 0.014, -0.02), toe = [-0.05, 0, 0.05].map((x, i) => V(X + x, 0.004, i === 1 ? 0.1 : 0.075)), web = [V(X - 0.02, 0.005, 0.055), V(X + 0.02, 0.005, 0.055)], up = V(0, 1, 0), fan = [toe[0], web[0], toe[1], web[1], toe[2]].map((p) => vert(p, up, k, LEG, 0, 0, HORN)), o = vert(heel, up, k, LEG, 0, 0, HORN); for (let i = 0; i < 4; i++) ix.push(o, fan[i], fan[i + 1]);
    // Wing: black quills, and over them two rows of small red ones that hide where they begin. Above and below.
    const w = k + 2, lead = (x: number) => 0.135 + 0.03 * Math.sin((Math.PI * (x - 0.08)) / 0.5) - Math.max(0, x - 0.5) * 0.3, at = (x: number, back: number, y = 0) => V(s * x, 0.93 + y, lead(x) - back), row = (n: number, x0: number, x1: number, len: number, wide: number, c: readonly number[], y: number, from: number) => { for (let i = 0; i < n; i++) { const t = i / (n - 1), x = x0 + (x1 - x0) * t; feather(at(x, from, y), at(x + 0.03 + 0.03 * t, from + len * (1 - 0.18 * t), y), wide, w, c.map((v) => v * (0.93 + 0.14 * ((i * 7) % 5) / 4)), VANE); } };
    row(15, 0.09, 0.47, 0.25, 0.021, BLACK, 0, 0.06);
    for (let i = 0; i < 11; i++) { const t = i / 10, a = 0.1 + 1.12 * t ** 1.15, L = 0.29 + 0.1 * Math.sin(t * 2.6), x = 0.47 + 0.17 * t, p = at(x, 0.035); feather(p, V(p.x + s * Math.sin(a) * L, 0.93, p.z - Math.cos(a) * L), 0.021 - 0.005 * t, w, BLACK, VANE); }
    for (const y of [0.007, -0.007]) { row(19, 0.085, 0.56, 0.155, 0.02, ROSE, y, 0.012); row(17, 0.085, 0.6, 0.085, 0.021, CORAL, y * 1.7, -0.004); }
    { const N = 16, o = K.length; for (let i = 0; i <= N; i++) { const x = 0.08 + 0.57 * (i / N), r = 0.017 * (1 - 0.65 * (i / N)); for (let j = 0; j < 5; j++) { const a = (j / 4) * Math.PI - Math.PI / 2; vert(at(x, 0.012 - Math.cos(a) * r, Math.sin(a) * r), V(0, Math.sin(a), Math.cos(a)), w, PINK, i / N, 0, DOWN); } } for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) { const a = o + i * 5 + j; ix.push(a, a + 1, a + 5, a + 1, a + 6, a + 5); } }
  }
  /** A vane with a quill down the middle: narrow at the root, round at the tip, a little raised along the quill. */
  function feather(a: THREE.Vector3, b: THREE.Vector3, wide: number, k: number, c: readonly number[], m: number) {
    const N = 5, o = K.length, d = b.clone().sub(a), side = V(d.z, 0, -d.x).normalize(); for (let i = 0; i <= N; i++) { const u = i / N, w = wide * [0.45, 0.85, 1, 1, 0.82, 0.12][i]; for (const v of [-1, 0, 1]) vert(a.clone().addScaledVector(d, u).addScaledVector(side, v * w).add(V(0, v ? -0.0025 : 0.0015, 0)), side.clone().multiplyScalar(v * 0.45).add(V(0, 1, 0)).normalize(), k, c, u, v, m); }
    for (let i = 0; i < N; i++) for (let j = 0; j < 2; j++) { const p = o + i * 3 + j; ix.push(p, p + 1, p + 3, p + 1, p + 4, p + 3); }
  }
  const g = new THREE.BufferGeometry(); for (const [n, v, s] of [['position', pos, 3], ['normal', nor, 3], ['aFar', far, 3], ['aK', K, 1], ['aC', C, 3], ['aU', U, 3]] as const) g.setAttribute(n, new THREE.Float32BufferAttribute(v, s)); g.setIndex(ix); return g;
}

export const WADER_VERT = /* glsl */ `
  attribute float aK; attribute vec3 aC, aFar, aU; attribute vec4 iM; varying vec3 vC, vW, vN, vU, vP; varying float vWing;
  // iM: in the air 0..1, wing angle, which leg is up (-1..1), how far the wings are open.
  void main() {
    vec3 p = mix(position, aFar, iM.x), n = normal; vC = aC; vU = aU; vP = position; int k = int(aK + 0.5); vWing = 0.0;
    if (k == 0 || k == 1) p.x += iM.z * 0.035;
    if (k == 2 || k == 3) {
      float up = max(0.0, k == 2 ? -iM.z : iM.z) * (1.0 - iM.x), back = 1.45 * iM.x, run = iM.x > 0.0 && iM.x < 1.0 ? sin(iM.y * 1.0 + (k == 2 ? 0.0 : 3.14)) * 0.6 * (1.0 - iM.x) : 0.0; float d = p.y - 0.82; d *= 1.0 - 0.42 * up; float a = back + run, z = p.z + 0.02; p.y = 0.82 + d * cos(a) - z * sin(a) * iM.x; p.z = -0.02 + z * cos(a) + d * sin(a) - 0.12 * iM.x;
      // A lifted leg bends at the knee.
      p.z -= up * 0.16 * smoothstep(0.75, 0.4, position.y) * smoothstep(-0.1, 0.4, position.y);
    }
    if (k > 3) {
      float s = k == 4 ? -1.0 : 1.0, x = abs(p.x) - 0.08, arm = min(x, 0.38), hand = max(x - 0.38, 0.0), a = 0.95 * sin(iM.y) + 0.12, b = a + 0.75 * sin(iM.y - 0.9), lift = p.y - 0.93; vec3 o = vec3(s * (0.08 + arm * cos(a) + hand * cos(b)), 0.93 + arm * sin(a) + hand * sin(b) + lift, p.z);
      // Folded it lies on the body like a shell: the front edge low along the side, the quills up over the back, the hand closing to a point at the tail.
      float c = clamp((0.165 - p.z) / 0.36, 0.0, 1.0), l = x / 0.82, z = 0.15 - 0.27 * c - 0.27 * l, wide = 0.15 * (z > 0.0 ? sqrt(max(0.0, 1.0 - z * z / 0.09)) : 1.0 - pow(min(1.0, -z / 0.43), 1.7)), mid = 0.857 + (z > 0.0 ? 0.85 * z * z : 0.08 * z), th = -0.35 + 1.5 * c - 0.25 * l, tuck = smoothstep(0.36, 0.46, x), off = 0.013 + lift * 0.9; vec3 f = vec3(s * (wide + off) * cos(th) + iM.z * 0.035, mid + (wide * 1.05 + off) * sin(th), z);
      vC = mix(mix(vC, vec3(0.9, 0.42, 0.42), max(tuck, step(aC.r, 0.1))), vC, smoothstep(0.0, 0.5, iM.w)); n = mix(vec3(s * cos(th), sin(th), -0.1), vec3(n.x * 0.5 - s * sin(x < 0.38 ? a : b), cos(x < 0.38 ? a : b), n.z), iM.w); p = mix(f, o, iM.w); vWing = iM.w;
    }
    vec4 w = instanceMatrix * vec4(p, 1.0); vW = w.xyz; vN = mat3(instanceMatrix) * n; gl_Position = projectionMatrix * viewMatrix * w;
  }`;
export const WADER_FRAG = /* glsl */ `
  uniform vec3 uSkyLight, uSunDir, uSunCol, uShow; varying vec3 vC, vW, vN, vU, vP; varying float vWing;
  float h1(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
  void main() {
    vec3 v = normalize(cameraPosition - vW), n = normalize(vN); n *= dot(n, v) < 0.0 ? -1.0 : 1.0; vec3 c = vC * vC * 0.85; float gloss = 0.0, soft = 0.0;
    if (vU.z < 0.5) {
      // Down: small overlapping scales that melt into a haze from far away.
      vec2 q = vec2(vU.y * 26.0, vP.z * 34.0 + vP.y * 30.0); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 e = fract(q) - vec2(0.5, 0.0); float fade = 1.0 - smoothstep(0.25, 0.8, max(fwidth(q.y), fwidth(vP.z * 34.0))), edge = smoothstep(0.2, 0.75, length(e * vec2(1.1, 0.85))); c *= 1.0 + fade * (0.16 * h1(floor(q)) - 0.24 * edge); n = normalize(n + fade * 0.16 * vec3(e.x, 0.0, e.y - 0.5)); soft = 1.0;
    } else if (vU.z < 1.5) {
      // A feather: the quill, and fine barbs running away from it.
      float a = abs(vU.y), barb = sin((vU.x * 34.0 - a * 7.0) * 6.283), fade = 1.0 - smoothstep(0.3, 1.2, fwidth(vU.x * 34.0)); c *= (0.86 + 0.14 * fade * barb) * (1.0 - 0.32 * smoothstep(0.7, 1.0, a)) * mix(0.8, 1.1, vU.x); c += 0.05 * smoothstep(0.14, 0.0, a) * fade; soft = 0.6; gloss = 0.08;
    } else gloss = 0.5;
    float d = dot(n, uSunDir), rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    vec3 l = uSkyLight * (0.72 + 0.38 * n.y) + uSunCol * (0.34 * max(d, 0.0) + 0.1 * soft * max(d + 0.5, 0.0) / 1.5) + uShow, o = c * l;
    // Low sun comes through an open wing, and lights the edge of the down.
    o += c * uSunCol * 0.32 * vWing * soft * max(-d, 0.0) + mix(c, vec3(1.0), 0.3) * (uSkyLight * 0.35 + uSunCol * 0.12 * max(dot(-v, uSunDir) + 0.4, 0.0)) * rim * soft;
    o += (uSunCol * pow(max(dot(n, normalize(uSunDir + v)), 0.0), 60.0) * 0.9 + uSkyLight * 0.25 * rim) * gloss; gl_FragColor = vec4(o, 1.0);
  }`;
