/** What moves on the festival isles: jets, paper lanterns, trampolines, the big wheel, the carousel, boats, the lighthouse, light in the windows and on every wire, and rings where you land. */
import * as THREE from 'three';
import { hexToLinear, smooth } from '../core/math';
import { AMBIENCES } from '../core/palettes';
import { CABIN, type Toys } from '../explore/toys';
import { isles, type Isles } from './isles';
import { ModelBuilder } from './builder';
import { createLitMaterial, type Uniforms } from './lit';
import type { MovingScene } from '../stages';
import type { Lamp } from './springs';

const WARM = [1, 0.52, 0.16];
const attr = (n: number, size: number) => new THREE.InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage);
/** What falls on a thin thing outdoors, roughly: sky, sun and the show's own glow. */
const DAY = 'uniform vec3 uGround, uSkyLight, uSunCol, uSunDir, uAmbient; uniform float uClipY;';

export interface Pane { p: [number, number, number]; s: [number, number, number]; ry?: number; /** How brightly somebody lives behind it, 0 for nobody at home. */ warm: number }
interface Things { panes: readonly Pane[]; bulbs: readonly [number, number, number][]; stages: { id: string; x: number; z: number; n: number; w: number; d: number; h: number }[]; tower: { x: number; z: number; r: number; top: number }; cabin: number }
/** The lists in `things` are filled in later, when the place is furnished. */
export function townScene(shared: Uniforms, toys: Toys, plan: Isles, things: Things): MovingScene {
  const root = new THREE.Group(), { jets, cloths, lanterns } = toys.ground, windows = things.panes, m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const add = <T extends THREE.Mesh>(mesh: T, order: number) => { mesh.frustumCulled = false; mesh.renderOrder = order; mesh.userData.owned = mesh.userData.skin = true; root.add(mesh); return mesh; };

  const place = isles(shared, plan), SEA = plan.sea; root.add(place.root);

  // Jets: a column of torn water that is always there, and shoots up when it throws somebody.
  const jetHigh = attr(jets.length, 2), jetGeo = new THREE.CylinderGeometry(0.5, 0.2, 1, 14, 24, true).translate(0, 0.5, 0); jetGeo.setAttribute('iHigh', jetHigh);
  const jetGlow = { value: new THREE.Vector3() };
  const jet = add(new THREE.InstancedMesh(jetGeo, new THREE.ShaderMaterial({ uniforms: { ...shared, uGlow: jetGlow }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec2 iHigh; uniform float uTime; varying vec3 vW, vN; varying vec2 vP; varying float vK; void main() { float y = uv.y, h = iHigh.x, w = 0.5 + 0.2 * iHigh.y; vec3 q = position; q.xz *= w * (0.55 + 0.9 * y * y + 0.12 * sin(y * 17.0 - uTime * 13.0 + position.x * 9.0)); q.y = y * h * (1.0 + 0.05 * sin(uTime * 7.0 + position.z * 12.0)); vec4 P = modelMatrix * instanceMatrix * vec4(q, 1.0); vW = P.xyz; vN = normalize(vec3(position.x, 0.2, position.z)); vP = vec2(uv.x, q.y); vK = y; gl_Position = projectionMatrix * viewMatrix * P; }`,
    fragmentShader: `precision highp sampler3D; uniform sampler3D uNoise; uniform float uTime; uniform vec3 uGlow; ${DAY} varying vec3 vW, vN; varying vec2 vP; varying float vK;
      void main() { if (vW.y < uClipY) discard; vec3 V = normalize(cameraPosition - vW); float f = abs(dot(normalize(vN), V)), n = texture(uNoise, vec3(vW.x * 1.1, vP.y * 0.32 - uTime * 1.5, vW.z * 1.1)).r, d = texture(uNoise, vec3(vW.x * 3.7, vP.y * 0.9 - uTime * 3.1, vW.z * 3.7)).g;
        float a = smoothstep(0.42, 0.75, n * 0.6 + d * 0.55 + 0.12 - 0.34 * vK) * smoothstep(0.0, 0.45, f) * (1.0 - smoothstep(0.72, 1.0, vK)) * 0.62;
        vec3 c = (uSkyLight * 1.1 + uSunCol * 0.35 + uAmbient * 4.0) * 0.32 + uGlow * exp(-vP.y * 0.32) * (0.5 + 0.9 * d); gl_FragColor = vec4(c, a); }` }), jets.length), 11);
  jets.forEach((j, i) => jet.setMatrixAt(i, m.makeTranslation(j.x, 0.03, j.z)));

  // Lanterns: folded paper with a lamp inside.
  const lit = attr(lanterns.length, 4), ball = new THREE.SphereGeometry(0.42, 28, 18); { const v = ball.getAttribute('position'); for (let i = 0; i < v.count; i++) { const y = v.getY(i), k = 1 + 0.045 * Math.cos(y * 48); v.setX(i, v.getX(i) * k); v.setZ(i, v.getZ(i) * k); v.setY(i, y * 0.92); } ball.computeVertexNormals(); ball.setAttribute('iLit', lit); }
  const lamp = add(new THREE.InstancedMesh(ball, new THREE.ShaderMaterial({ uniforms: shared,
    vertexShader: 'attribute vec4 iLit; varying vec3 vW, vN, vO; varying vec4 vL; void main() { vec4 P = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = P.xyz; vN = normal; vO = position; vL = iLit; gl_Position = projectionMatrix * viewMatrix * P; }',
    fragmentShader: `${DAY} varying vec3 vW, vN, vO; varying vec4 vL; void main() { if (vW.y < uClipY) discard; vec3 N = normalize(vN), V = normalize(cameraPosition - vW); float f = max(dot(N, V), 0.0), rib = 0.9 + 0.1 * cos(vO.y * 48.0);
      vec3 paper = mix(vec3(0.86, 0.2, 0.07), vec3(0.95, 0.4, 0.1), vL.a), c = paper * rib * (uSkyLight * (0.6 + 0.4 * N.y) + uSunCol * (0.7 * max(dot(N, uSunDir), 0.0) + 0.24) + uGround * (0.5 - 0.5 * N.y) + uAmbient * 3.0 + 0.012) * 0.3183;
      gl_FragColor = vec4(c + vL.rgb * rib * (0.35 + 0.75 * f * f), 1.0); }` }), lanterns.length), 6);

  // Cloth: dips where it was hit.
  const cloth = cloths.map((c, i) => { const g = new THREE.PlaneGeometry(c.hx * 2, c.hz * 2, 18, 18).rotateX(-Math.PI / 2), u = { ...shared, uDip: { value: new THREE.Vector2() } }; const along = c.hx > c.hz ? 'x' : 'y';
    const mesh = add(new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide,
      vertexShader: `uniform vec2 uDip; uniform float uTime; varying vec3 vW; varying vec2 vP; void main() { vec2 e = 1.0 - pow(abs(uv * 2.0 - 1.0), vec2(2.0)); vec3 q = position; q.y -= e.x * e.y * (0.1 + uDip.x) + 0.012 * sin(uTime * 2.0 + position.x * 3.0 + position.z * 2.0) * e.x; vec4 P = modelMatrix * vec4(q, 1.0); vW = P.xyz; vP = position.xz; gl_Position = projectionMatrix * viewMatrix * P; }`,
      fragmentShader: `${DAY} varying vec3 vW; varying vec2 vP; void main() { if (vW.y < uClipY) discard; vec3 N = normalize(cross(dFdx(vW), dFdy(vW))); if (N.y < 0.0) N = -N; bool under = !gl_FrontFacing; float s = step(0.5, fract(vP.${along} * 1.45)); vec3 a = mix(vec3(0.82, 0.78, 0.68), ${['vec3(0.62, 0.06, 0.035)', 'vec3(0.04, 0.17, 0.5)', 'vec3(0.75, 0.36, 0.04)', 'vec3(0.05, 0.3, 0.2)'][i % 4]}, s);
        vec3 l = uSkyLight * (under ? 0.45 : 1.0) + uSunCol * max(dot(N, uSunDir), 0.0) * (under ? 0.35 : 1.0) + uAmbient * 9.0 + vec3(0.5, 0.29, 0.13) * (under ? 0.5 : 0.22); gl_FragColor = vec4(a * l * 0.3183, 1.0); }` })), 6); mesh.position.set(c.x, c.y - 0.02, c.z); return u; });

  // The big wheel: rims, spokes and hub turn; the cabins hang.
  const W = toys.ground.wheel!, lit2 = createLitMaterial(shared), body = (b: ModelBuilder, mat = lit2) => new THREE.Mesh(b.build(), mat);
  const steel = { c: [0.78, 0.77, 0.74] as [number, number, number], rough: 0.4, metal: 0.1 }, wheel = new THREE.Group(); wheel.position.set(W.x, W.y, W.z); root.add(wheel);
  { const b = new ModelBuilder(), at = (a: number, r: number, z: number): [number, number, number] => [Math.cos(a) * r, Math.sin(a) * r, z], N = 48; for (const z of [-0.95, 0.95]) for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, e = ((i + 1) / N) * Math.PI * 2; for (const r of [W.r, W.r * 0.86]) b.tube(at(a, r, z), at(e, r, z), r === W.r ? 0.085 : 0.05, steel, 6); b.tube(at(a, W.r * 0.86, z), at(i % 2 ? a : e, W.r, z), 0.03, steel, 4); }
    for (let i = 0; i < W.seats * 2; i++) { const a = (i / W.seats) * Math.PI; for (const z of [-0.95, 0.95]) b.tube(at(a, 0.4, z * 1.2), at(a, W.r, z), 0.045, steel, 5); if (i % 2 === 0) b.tube(at(a, W.r, -0.95), at(a, W.r, 0.95), 0.06, steel, 6); }
    const x = body(b); x.frustumCulled = false; x.renderOrder = 6; x.userData.owned = true; x.userData.skin = true; wheel.add(x); }
  const PAINT: [number, number, number][] = [[0.72, 0.07, 0.12], [0.8, 0.45, 0.04], [0.03, 0.32, 0.42], [0.55, 0.12, 0.42]];
  const cabins = PAINT.map((c, k) => { const b = new ModelBuilder(), f = { c, rough: 0.35, metal: 0 }; b.add(new THREE.CylinderGeometry(0.98, 0.8, 0.16, 20), f, [0, -CABIN - 0.08, 0]).add(new THREE.CylinderGeometry(1.06, 0.98, 0.72, 20, 1, true), f, [0, -CABIN + 0.36, 0]).add(new THREE.CylinderGeometry(0.98, 0.9, 0.72, 20, 1, true).scale(-1, 1, 1), f, [0, -CABIN + 0.36, 0]).add(new THREE.TorusGeometry(1.04, 0.025, 5, 20).rotateX(Math.PI / 2), steel, [0, -CABIN + 1.01, 0]).add(new THREE.ConeGeometry(1.25, 0.42, 20, 1, true), f, [0, -0.02, 0]).add(new THREE.CircleGeometry(1.25, 20).rotateX(Math.PI / 2), { c: [0.87, 0.77, 0.57], rough: 0.65, metal: 0 }, [0, -0.23, 0]); for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; b.tube([Math.cos(a) * 1.02, -CABIN + 0.7, Math.sin(a) * 1.02], [Math.cos(a) * 1.02, -0.2, Math.sin(a) * 1.02], 0.016, steel, 6); } return add(new THREE.InstancedMesh(b.build(), createLitMaterial(shared, { doubleSided: true }), Math.ceil((W.seats - k) / 4)), 6); });
  // The carousel, with horses that rise and fall.
  const C = toys.ground.carousel!, merry = new THREE.Group(); merry.position.set(C.x, 0, C.z); root.add(merry);
  const scallop = (t: number) => 3.49 - 0.23 * Math.sin(Math.PI * t);
  const HORSES = 14, spill = new THREE.InstancedBufferAttribute(new Float32Array(3), 3, false, HORSES);
  const gilded = (b: ModelBuilder, count = 1) => { const g = b.build(); g.setAttribute('iEmit', spill); return new THREE.InstancedMesh(g, createLitMaterial(shared, { emissive: true }), count); };
  { const b = new ModelBuilder(), gold = { c: [0.7, 0.42, 0.1] as [number, number, number], rough: 0.35, metal: 0.8, emit: 0.48 }, R = C.r; b.add(new THREE.CylinderGeometry(R, R, 0.1, 40), { c: [0.4, 0.26, 0.15], rough: 3.6, metal: 0 }, [0, C.y - 0.05, 0]);
    // A flared skirt over the fixed red plinth.
    for (let i = 0; i < 48; i++) { const v = 0.16 + 0.045 * Math.sin(i * 17);
      b.add(new THREE.CylinderGeometry(R + 0.13, R + 0.28, 0.225, 1, 1, true, i * Math.PI / 24, Math.PI / 24), { c: [v, v * 0.49, v * 0.24], rough: 3.75, metal: 0 }, [0, 0.1125, 0]); }
    b.add(new THREE.RingGeometry(R - 0.03, R + 0.14, 48).rotateX(-Math.PI / 2), gold, [0, 0.226, 0]);
    for (const [r, y] of [[R + 0.14, 0.21], [R + 0.26, 0.032]]) b.add(new THREE.TorusGeometry(r, 0.026, 4, 48).rotateX(Math.PI / 2), gold, [0, y, 0]);
    // Middle: twelve painted panels, each with a mirror in a gold frame, and gold ropes between them.
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, at = (r: number, y: number): [number, number, number] => [Math.sin(a) * r, y, Math.cos(a) * r], rot: [number, number, number] = [0, a, 0], c = PAINT[i % 3]; b.box(0.64, 3.4, 0.06, { c: [0.72, 0.64, 0.5], rough: 0.45, metal: 0, emit: 0.75 }, at(1.16, 2), rot).box(0.5, 0.8, 0.05, { c, rough: 0.4, metal: 0 }, at(1.19, 0.95), rot).box(0.5, 0.42, 0.05, { c, rough: 0.4, metal: 0 }, at(1.19, 3.3), rot).box(0.5, 1.4, 0.05, gold, at(1.19, 2.25), rot).box(0.4, 1.28, 0.05, { c: [0.75, 0.75, 0.75], rough: 0.12, metal: 1 }, at(1.2, 2.25), rot); const e = a + Math.PI / 12; b.tube([Math.sin(e) * 1.22, 0.3, Math.cos(e) * 1.22], [Math.sin(e) * 1.22, 3.7, Math.cos(e) * 1.22], 0.04, gold, 6); }
    b.add(new THREE.TorusGeometry(1.24, 0.06, 6, 36).rotateX(Math.PI / 2), gold, [0, 0.42, 0]).add(new THREE.TorusGeometry(1.24, 0.06, 6, 36).rotateX(Math.PI / 2), gold, [0, 3.55, 0]).add(new THREE.TorusGeometry(R + 0.46, 0.05, 6, 60).rotateX(Math.PI / 2), gold, [0, 3.9, 0]);
    for (let i = 0; i < 20; i++) { const a = i * Math.PI / 10, e = a + Math.PI / 20, r = R + 0.45;
      b.add(new THREE.CylinderGeometry(0.06, r, 1.75, 2, 1, true, a, Math.PI / 10), { c: i % 2 ? [0.55, 0.05, 0.06] : [0.72, 0.67, 0.57], rough: 15.8, metal: 0 }, [0, 4.75, 0])
        .tube([Math.sin(e) * 1.2, 3.62, Math.cos(e) * 1.2], [Math.sin(e) * r, 3.62, Math.cos(e) * r], 0.03, gold, 5);
      // Curved fascia and rolled lower edge.
      for (const trim of [false, true]) { const g = new THREE.CylinderGeometry(r, r, 1, 8, 1, true, a, Math.PI / 10), v = g.attributes.position;
        for (let j = 0; j < 9; j++) { const y = scallop(j / 8); v.setY(j, trim ? y + 0.075 : 3.9); v.setY(j + 9, trim ? y : y + 0.075); }
        b.add(g, trim ? gold : { c: [0.78, 0.62, 0.39], rough: 0.6, metal: 0, emit: 0.65 }); }
      b.tube([Math.sin(a) * r, 3.48, Math.cos(a) * r], [Math.sin(a) * r, 3.94, Math.cos(a) * r], 0.045, gold, 5);
      for (const frame of [true, false]) { const d = r + (frame ? 0.008 : 0.016);
        b.add(new THREE.CircleGeometry(1, 12), frame ? gold : { c: [0.12, 0.19, 0.19], rough: 0.38, metal: 0.2 }, [Math.sin(e) * d, 3.65, Math.cos(e) * d], [0, e, 0], frame ? [0.52, 0.18, 1] : [0.46, 0.14, 1]); }
    }
    b.add(new THREE.CircleGeometry(R + 0.4, 40).rotateX(Math.PI / 2), { c: [0.6, 0.45, 0.28], rough: 0.7, metal: 0, emit: 1 }, [0, 3.7, 0]).add(new THREE.SphereGeometry(0.26, 14, 10), gold, [0, 5.75, 0]); const x = gilded(b); x.frustumCulled = false; x.renderOrder = 6; x.userData.owned = true; x.userData.skin = true; merry.add(x); }
  const horse = (() => { const b = new ModelBuilder(), h = { c: [0.8, 0.76, 0.68] as [number, number, number], rough: 0.4, metal: 0, emit: 0.72 }, red = { c: [0.6, 0.06, 0.08] as [number, number, number], rough: 0.5, metal: 0 }, gold = { c: [0.75, 0.48, 0.12] as [number, number, number], rough: 0.35, metal: 0.7 };
    // Skin drawn over a line of rings, each with its place, half width and half height.
    const skin = (rings: [number, number, number, number, number][], n = 12) => {
      const P: number[] = [], I: number[] = []; rings.forEach(([x, y, z, w, t], i) => { const a = rings[Math.max(0, i - 1)], c = rings[Math.min(rings.length - 1, i + 1)], dy = c[1] - a[1], dz = c[2] - a[2], l = Math.hypot(dy, dz) || 1; for (let k = 0; k < n; k++) { const e = (k / n) * Math.PI * 2; P.push(x + Math.cos(e) * w, y + (Math.sin(e) * t * dz) / l, z - (Math.sin(e) * t * dy) / l); } });
      for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < n; k++) { const a = i * n + k, c = i * n + ((k + 1) % n); I.push(a, c, a + n, c, c + n, a + n); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
    }, blue = { c: [0.04, 0.2, 0.36] as [number, number, number], rough: 0.4, metal: 0 };
    b.add(skin([[0, 0.04, -0.7, 0.01, 0.01], [0, 0.04, -0.67, 0.1, 0.12], [0, 0.04, -0.58, 0.18, 0.21], [0, 0.03, -0.4, 0.23, 0.26], [0, -0.01, -0.12, 0.22, 0.24], [0, 0, 0.18, 0.225, 0.26], [0, 0.07, 0.4, 0.19, 0.27], [0, 0.25, 0.55, 0.135, 0.22], [0, 0.46, 0.66, 0.1, 0.165], [0, 0.64, 0.73, 0.085, 0.135], [0, 0.75, 0.82, 0.088, 0.12], [0, 0.73, 0.93, 0.085, 0.11], [0, 0.65, 1.05, 0.064, 0.082], [0, 0.57, 1.15, 0.054, 0.066], [0, 0.53, 1.2, 0.03, 0.035], [0, 0.525, 1.205, 0.004, 0.004]], 16), h);
    for (const x of [-1, 1]) {
      const lift = x > 0 ? 0.1 : 0; b.add(skin([[x * 0.1, 0.02, 0.36, 0.09, 0.12], [x * 0.13, -0.14, 0.44, 0.078, 0.1], [x * 0.13, -0.27 + lift, 0.6, 0.052, 0.06], [x * 0.13, -0.33 + lift, 0.66, 0.05, 0.054], [x * 0.13, -0.47 + lift, 0.58, 0.032, 0.036], [x * 0.13, -0.6 + lift, 0.5, 0.036, 0.04]], 10), h).add(new THREE.CylinderGeometry(0.036, 0.056, 0.09, 10), gold, [x * 0.13, -0.645 + lift, 0.48], [0.5, 0, 0]);
      b.add(skin([[x * 0.1, 0.05, -0.42, 0.11, 0.17], [x * 0.14, -0.14, -0.46, 0.1, 0.14], [x * 0.14, -0.3, -0.5, 0.066, 0.08], [x * 0.14, -0.42, -0.64, 0.045, 0.052], [x * 0.14, -0.48, -0.7, 0.043, 0.046], [x * 0.14, -0.62, -0.7 - lift, 0.031, 0.035], [x * 0.14, -0.72, -0.71 - lift, 0.036, 0.04]], 10), h).add(new THREE.CylinderGeometry(0.036, 0.056, 0.09, 10), gold, [x * 0.14, -0.76, -0.71 - lift], [0.15, 0, 0]);
      b.add(new THREE.ConeGeometry(0.03, 0.13, 7), h, [x * 0.055, 0.89, 0.79], [-0.15, 0, -x * 0.15]).add(new THREE.SphereGeometry(0.016, 8, 6), { c: 0.02, rough: 0.15, metal: 0 }, [x * 0.081, 0.755, 0.92]).add(new THREE.SphereGeometry(0.05, 10, 7), gold, [x * 0.205, 0.1, 0.36], [0, 0, 0], [0.4, 1, 1]);
    }
    for (let i = 0; i < 9; i++) { const t = i / 8; b.add(new THREE.SphereGeometry(0.07, 8, 6), gold, [i % 2 ? 0.035 : -0.035, 0.86 - 0.62 * t, 0.71 - 0.36 * t + 0.03 * Math.sin(t * 3)], [0.6, 0, 0], [0.7, 1.25, 0.8]); }
    b.add(skin([[0, 0.12, -0.62, 0.03, 0.03], [0, 0.2, -0.74, 0.05, 0.055], [0, 0.12, -0.88, 0.065, 0.075], [0, -0.1, -0.95, 0.06, 0.07], [0, -0.32, -0.93, 0.035, 0.04], [0, -0.42, -0.98, 0.005, 0.005]], 9), gold);
    b.add(skin([[0, 0.012, -0.34, 0.238, 0.262], [0, -0.004, -0.12, 0.236, 0.258], [0, 0.004, 0.14, 0.24, 0.272]], 16), blue).add(skin([[0, 0.24, -0.3, 0.12, 0.09], [0, 0.23, -0.2, 0.16, 0.05], [0, 0.22, -0.05, 0.15, 0.04], [0, 0.25, 0.08, 0.1, 0.06], [0, 0.28, 0.12, 0.03, 0.03]], 10), red);
    for (const [y, z, w, t, e] of [[0.62, 1.09, 0.064, 0.082, 0.7], [0.72, 0.95, 0.09, 0.115, 0.45], [0.08, 0.41, 0.196, 0.28, -0.5]]) b.add(new THREE.TorusGeometry(1, 0.09, 5, 20), red, [0, y, z], [e, 0, 0], [w, t, 0.2]);
    b.tube([0, -1.4, 0], [0, 2.4, 0], 0.028, gold, 8); return add(gilded(b, HORSES), 6); })();
  // Motor boats, and sailing boats that only rock at anchor.
  const shell = (b: ModelBuilder, L: number, B: number, y0: number, y1: number, f: Parameters<ModelBuilder['add']>[1], inner: Parameters<ModelBuilder['add']>[1]) => { const N = 18, M = 7, at = (t: number, v: number, w: number): [number, number, number] => { const wide = B * (t < 0 ? 1 - 0.12 * t * t : (1 - t ** 2.6) ** 0.7) * w; return [wide * Math.sin((v * 2 - 1) * 1.57), y0 + (y1 - y0 + 0.28 * Math.max(0, t) ** 2) * (1 - Math.cos((v * 2 - 1) * 1.45)) * 1.12, -t * L]; }; for (const [w, flip, fin] of [[1, 0, f], [0.93, 1, inner]] as const) { const pos: number[] = [], idx: number[] = []; for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) pos.push(...at((i / N) * 2 - 1, j / M, w)); for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, c = a + M + 1; if (flip) idx.push(a, a + 1, c, a + 1, c + 1, c); else idx.push(a, c, a + 1, a + 1, c, c + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); b.add(g, fin); } };
  const WHITE = { c: [0.82, 0.81, 0.78] as [number, number, number], rough: 0.3, metal: 0 }, WOOD = { c: [0.34, 0.2, 0.1] as [number, number, number], rough: 0.5, metal: 0 };
  const boat = (() => { const b = new ModelBuilder(); shell(b, 2.6, 1, -0.45, 0.32, WHITE, { c: [0.5, 0.42, 0.32], rough: 0.7, metal: 0 }); b.box(1.7, 0.06, 3, WOOD, [0, -0.12, 0.5]).box(1.6, 0.3, 0.45, { c: [0.06, 0.24, 0.36], rough: 0.7, metal: 0 }, [0, 0.08, 0.95]).box(1.6, 0.4, 0.12, { c: [0.06, 0.24, 0.36], rough: 0.7, metal: 0 }, [0, 0.36, 1.2]).box(1.5, 0.42, 0.4, WHITE, [0, 0.16, -0.7]).add(new THREE.TorusGeometry(0.19, 0.022, 6, 20), { c: 0.03, rough: 0.5, metal: 0 }, [0.38, 0.5, -0.42], [-0.6, 0, 0]).box(0.36, 0.6, 0.4, { c: 0.04, rough: 0.35, metal: 0.2 }, [0, 0.42, 2.72]).tube([0, 0.2, 2.75], [0, -0.7, 2.8], 0.07, { c: 0.05, rough: 0.5, metal: 0.3 }, 8); for (const x of [-1, 1]) b.tube([x * 0.7, 0.36, -0.95], [x * 0.6, 0.72, -0.78], 0.02, steel, 5); b.tube([-0.6, 0.72, -0.78], [0.6, 0.72, -0.78], 0.02, steel, 5); return add(new THREE.InstancedMesh(b.build(), createLitMaterial(shared, { doubleSided: true }), toys.boats.length), 6); })();
  const SAILS = [[-22, 72, 0.6], [30, 80, 2.4], [92, 40, 1.2], [-92, 46, 4], [-96, -46, 5.2], [84, -62, 0.2], [4, -104, 3]], sails = (() => { const b = new ModelBuilder(); shell(b, 4.4, 1.35, -0.7, 0.62, WHITE, WOOD); b.box(2.1, 0.08, 7, WOOD, [0, 0.42, 0.2]).box(1.4, 0.6, 2.2, WHITE, [0, 0.7, -0.2]).tube([0, 0.4, -0.9], [0, 11.5, -0.9], 0.07, steel, 8).tube([0, 1.7, -0.9], [0, 1.7, 3.2], 0.05, steel, 6); const sail = (c: [number, number, number][]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(c.flat(), 3)); g.setIndex([0, 1, 2, 2, 1, 0]); g.computeVertexNormals(); const n = g.getAttribute('normal'); for (let i = 0; i < 3; i++) n.setXYZ(i, 0.9, 0.3, 0.2); b.add(g, { c: [0.86, 0.84, 0.79], rough: 15.5, metal: 0 }); }; sail([[0, 1.9, -0.8], [0, 11.2, -0.85], [0.35, 1.9, 3.1]]); sail([[0, 1.1, -4], [0, 10.4, -1], [0.3, 1.4, -1.1]]); return add(new THREE.InstancedMesh(b.build(), createLitMaterial(shared, { doubleSided: true }), SAILS.length), 6); })();
  // Light of the lighthouse: two long cones of lit air, and the lamp itself.
  const T = things.tower, sweep = { value: new THREE.Vector3() }, beam = new THREE.Group(); beam.position.set(T.x, T.top + 1.6, T.z); root.add(beam);
  for (const side of [0, 1]) { const g = new THREE.CylinderGeometry(9, 0.35, 150, 28, 1, true).translate(0, 75, 0).rotateX(Math.PI / 2 - 0.02); const x = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...shared, uSweep: sweep }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 vW, vN; varying float vT; void main() { vec4 P = modelMatrix * vec4(position, 1.0); vW = P.xyz; vN = mat3(modelMatrix) * normal; vT = length(position) / 150.0; gl_Position = projectionMatrix * viewMatrix * P; }', fragmentShader: 'uniform vec3 uSweep; uniform float uClipY; varying vec3 vW, vN; varying float vT; void main() { if (vW.y < uClipY) discard; float f = abs(dot(normalize(vN), normalize(cameraPosition - vW))); gl_FragColor = vec4(uSweep * f * f * pow(1.0 - clamp(vT, 0.0, 1.0), 1.8) / (1.0 + 26.0 * vT), 1.0); }' })); x.rotation.y = side * Math.PI; x.frustumCulled = false; x.renderOrder = 13; x.userData.owned = x.userData.skin = true; beam.add(x); }

  // Things that only shine: windows, bulbs on wires, rings on the ground, the mark under your feet.
  const shine = (n: number, g: THREE.BufferGeometry, add2: boolean, paper = '') => { const c = attr(n, 3); g.setAttribute('iC', c); const mesh = add(new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: shared, transparent: add2, depthWrite: !add2, side: THREE.DoubleSide, blending: add2 ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: 'attribute vec3 iC; varying vec3 vC, vW, vN; void main() { vC = iC; vN = position; vec4 P = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = P.xyz; gl_Position = projectionMatrix * viewMatrix * P; }', fragmentShader: `${DAY} varying vec3 vC, vW, vN; void main() { if (vW.y < uClipY) discard; vec3 c = vC; ${paper ? `vec3 N = normalize(vN); c += ${paper} * (uSkyLight * (0.6 + 0.4 * N.y) + uSunCol * (0.7 * max(dot(N, uSunDir), 0.0) + 0.24) + uGround * (0.5 - 0.5 * N.y)) * 0.3183;` : ''} gl_FragColor = vec4(c, 1.0); }` }), n), add2 ? 12 : 7); mesh.userData.bulb = true; return { mesh, c }; };
  let panes: ReturnType<typeof shine> | null = null, paneNight = -1;
  let bulbs: ReturnType<typeof shine> | null = null;
  // Light on the wheel: three rings and the spokes.
  const SPOKE = 24, RIM = 96, dots = shine(RIM * 2 + SPOKE * 9 + 40, new THREE.IcosahedronGeometry(0.082, 0), false, 'vec3(0.7, 0.69, 0.66)'); root.remove(dots.mesh); wheel.add(dots.mesh);
  { let i = 0; for (const [r, n] of [[W.r + 0.1, RIM], [W.r * 0.86, RIM]]) for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; dots.mesh.setMatrixAt(i++, m.makeTranslation(Math.cos(a) * r, Math.sin(a) * r, 1.06)); } for (let k = 0; k < SPOKE; k++) for (let j = 0; j < 9; j++) { const a = (k / SPOKE) * Math.PI * 2, r = 1.6 + j * 0.95; dots.mesh.setMatrixAt(i++, m.makeTranslation(Math.cos(a) * r, Math.sin(a) * r, 1.1)); } for (let k = 0; k < 40; k++) { const a = (k / 40) * Math.PI * 2; dots.mesh.setMatrixAt(i++, m.makeTranslation(Math.cos(a) * 1.05, Math.sin(a) * 1.05, 1.2)); } }
  const crown = shine(20 * (12 + 12 + 16 + 6) + 12 * 14, new THREE.IcosahedronGeometry(0.046, 0), false, 'vec3(0.84, 0.76, 0.58)'); root.remove(crown.mesh); merry.add(crown.mesh);
  let bulb = 0;
  const pearl = (a: number, r: number, y: number) => crown.mesh.setMatrixAt(bulb++, m.makeTranslation(Math.sin(a) * r, y, Math.cos(a) * r));
  for (let i = 0; i < 20; i++) { const a = i * Math.PI / 10;
    for (let j = 0; j < 12; j++) { const t = j / 12, e = a + t * Math.PI / 10; pearl(e, C.r + 0.52, 3.9); pearl(e, C.r + 0.48, scallop(t) + 0.03); }
    for (let j = 1; j <= 16; j++) { const t = j / 17; pearl(a, (C.r + 0.45) * (1 - t) + 0.06 * t, 3.915 + 1.75 * t); }
    for (let j = 0; j < 6; j++) pearl(a + Math.PI / 20, 1.6 + j * 0.58, 3.565);
  }
  for (let i = 0; i < 12; i++) for (let j = 0; j < 14; j++) pearl((i + 0.5) * Math.PI / 6, 1.29, 0.55 + j * 0.22);
  // Bars of light at the back of every stage, so you can tell them apart across the water.
  const BARS = 12, bars = shine(things.stages.length * BARS, new THREE.BoxGeometry(1, 1, 1), false);
  things.stages.forEach((g, i) => { const a = (g.n * Math.PI) / 180, big = g.id === 'main'; for (let k = 0; k < BARS; k++) { const u = ((k + 0.5) / BARS - 0.5) * (big ? g.w + 0.8 : g.w * (g.id === 'shell' ? 0.62 : 0.8)), v = -g.d / 2 + (big ? 0.1 : 0.35), h = big ? 8.4 : g.id === 'light' ? 2.4 : 2.6; m.compose(p.set(g.x + Math.cos(a) * u + Math.sin(a) * v, g.h + h / 2 + 0.2, g.z - Math.sin(a) * u + Math.cos(a) * v), q.setFromAxisAngle(UP, a), s.set(0.12, h, 0.08)); bars.mesh.setMatrixAt(i * BARS + k, m); } });
  const rings = shine(7, new THREE.RingGeometry(0.9, 1, 56).rotateX(-Math.PI / 2), true);

  // Lamps: one in every lantern, the fountain, the wheel, one before each stage, and the lighthouse.
  const lamps: Lamp[] = [...lanterns.map((l) => ({ x: l.x, y: l.y, z: l.z, radius: 0.7, r: 0, g: 0, b: 0 })), { x: 0, y: 1.2, z: 9, radius: 1.4, r: 0, g: 0, b: 0 }, { x: W.x - 2, y: 9, z: W.z + 4, radius: 3, r: 0, g: 0, b: 0 }, ...things.stages.map((g) => { const a = (g.n * Math.PI) / 180; return { x: g.x, y: g.h + 2.6, z: g.z, radius: 1.2, r: 0, g: 0, b: 0, a }; })], glowAt = lanterns.length;
  const glow = lanterns.map(() => 0);
  /** While the bell plays, the town turns its own lights down and the colours take the walls. */
  let hush = 0, spin = 0; const e0 = new THREE.Euler();
  // Bulbs are too small to throw a shadow.
  const movers: THREE.Mesh[] = []; for (const o of [wheel, merry, horse, boat, sails, ...cabins]) o.traverse((c) => { if (c instanceof THREE.Mesh && !c.userData.bulb) movers.push(c); });
  return {
    root, low: [place.water], lamps, movers,
    update(f) {
      const night = shared.uNight.value as number, day = shared.uDayMix.value as number, dusk = Math.min(1, night + 0.75 * (1 - night - day)), pal = AMBIENCES[f.ambience].colors.map((h) => hexToLinear(h));
      let hit = 0; for (const v of f.voices) if (v.env > 0.01) hit = Math.max(hit, v.env * (0.45 + 0.55 * Math.exp(-(f.beat - Math.floor(f.beat)) * 3)));
      hush += ((toys.rung >= 0 ? 1 : 0) - hush) * Math.min(1, f.dt * 3); const warm = dusk * (1 - 0.88 * hush);
      // Jets breathe by themselves, so you see that something is there.
      jets.forEach((_, i) => { const k = toys.jet[i], idle = 0.75 + 0.35 * Math.sin(f.time * 1.3 + i * 1.7); jetHigh.setXY(i, idle * (i ? 1 : 1.5) + (i ? 7 : 9) * smooth(0, 0.75, k), k); }); jetHigh.needsUpdate = true;
      const c0 = pal[Math.floor(f.beat / 4) % pal.length], shineUp = 0.12 + 1.5 * dusk; jetGlow.value.set(c0[0] + 0.12, c0[1] + 0.12, c0[2] + 0.12).multiplyScalar(shineUp * (0.7 + hit));
      place.update(f.eye); place.warm.value = 1.5 * dusk * (1 - 0.7 * hush);
      // Turning things.
      wheel.rotation.z = toys.wheel; for (let i = 0; i < W.seats; i++) { const a = toys.seat(i); cabins[i % 4].setMatrixAt(i >> 2, m.compose(p.set(a.x, a.y + CABIN, a.z), q.setFromAxisAngle(UP, 0), s.setScalar(1))); } for (const c of cabins) c.instanceMatrix.needsUpdate = true;
      merry.rotation.y = toys.merry; for (let i = 0; i < HORSES; i++) { const a = toys.merry + (i / HORSES) * Math.PI * 2, r = C.r - (i % 2 ? 0.85 : 2.1); horse.setMatrixAt(i, m.compose(p.set(C.x + Math.sin(a) * r, C.y + 1.15 + 0.24 * Math.sin(toys.merry * 5 + i * 2.1), C.z + Math.cos(a) * r), q.setFromAxisAngle(UP, a + Math.PI / 2), s.setScalar(1))); } horse.instanceMatrix.needsUpdate = true;
      const rock = (x: number, z: number, yaw: number, v: number, i: number, o: THREE.InstancedMesh, k: number) => { const t = f.time * 1.1 + i * 1.7; o.setMatrixAt(i, m.compose(p.set(x, SEA + 0.12 + 0.05 * Math.sin(t) * k + Math.min(0.14, v * 0.012), z), q.setFromEuler(e0.set(Math.min(0.12, v * 0.011) + 0.02 * k * Math.sin(t * 0.8), yaw, 0.035 * k * Math.sin(t * 0.7 + 1), 'YXZ')), s.setScalar(1))); };
      toys.boats.forEach((b, i) => rock(b.x, b.z, b.yaw, Math.abs(b.v), i, boat, 1)); boat.instanceMatrix.needsUpdate = true; SAILS.forEach(([x, z, a], i) => rock(x, z, a, 0, i, sails, 1.6)); sails.instanceMatrix.needsUpdate = true;
      const going = toys.boats.filter((b) => Math.abs(b.v) > 0.4).slice(0, 3); place.wake.forEach((w, i) => { const b = going[i]; if (b) w.set(b.x, b.z, b.yaw, Math.abs(b.v)); else w.w = 0; });
      place.splash.forEach((w, i) => { const r = toys.rings[i]; if (r && Math.abs(r.y - SEA) < 0.01) w.set(r.x, r.z, r.age / 1.2, r.size); else w.z = -1; });
      { const on = toys.rung >= 0, k = (0.35 + 0.65 * dusk) * dusk * (on ? 5 : 0.8) * (1 + hit); spin += f.dt * (on ? 1.5 : 0.32); beam.rotation.y = spin; sweep.value.set(1 * k, 0.86 * k, 0.62 * k); if (on) sweep.value.set((c0[0] + 0.3) * k, (c0[1] + 0.3) * k, (c0[2] + 0.3) * k); }
      { const k = 3.7 * dusk; for (let i = 0; i < dots.c.count; i++) { const ring = i < RIM ? 0 : i < RIM * 2 ? 1 : 2, j = ring < 2 ? (i % RIM) / RIM : ((i - RIM * 2) % 9) / 9, c = pal[(ring + Math.floor(f.beat / 8)) % pal.length], run = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin((ring < 2 ? j * 8 : j * 3 - 0) * Math.PI * 2 - f.beat * (ring ? -1.6 : 1.6)), 2), warm = 0.82 - 0.34 * hush; dots.c.setXYZ(i, k * run * (c[0] * (1 - warm) + 1 * warm + 0.05), k * run * (c[1] * (1 - warm) + 0.56 * warm + 0.05), k * run * (c[2] * (1 - warm) + 0.21 * warm + 0.05)); } dots.c.needsUpdate = true;
        spill.setXYZ(0, 0.38 * dusk, 0.19 * dusk, 0.064 * dusk); spill.needsUpdate = true;
        const phase = Math.floor(f.beat * 2);
        for (let i = 0; i < crown.c.count; i++) { const r = k * ((i + phase) % 2 ? 1.5 : 1.05); crown.c.setXYZ(i, r, r * 0.58, r * 0.23); } crown.c.needsUpdate = true;
        things.stages.forEach((_, i) => { for (let j = 0; j < BARS; j++) { const c = pal[(i + Math.floor(f.beat / 4) + (j % 3 ? 0 : 1)) % pal.length], z = Math.pow(0.5 + 0.5 * Math.sin(Math.abs(j - 5.5) * 0.9 - f.beat * 1.57 + i), 2), o = (0.25 + 0.75 * dusk) * (0.5 + 1.1 * z + 2.6 * hit * z); bars.c.setXYZ(i * BARS + j, (c[0] + 0.03) * o * 2.4, (c[1] + 0.03) * o * 2.4, (c[2] + 0.03) * o * 2.4); } }); bars.c.needsUpdate = true; }
      lanterns.forEach((l, i) => {
        const t = toys.lit[i], on = t >= 0, flash = on ? 2.6 * Math.exp(-t * 2.6) : 0, wave = toys.rung >= 0 ? 0.8 + 0.8 * Math.sin(toys.rung * 6 - i * 0.9) : 0, want = on ? 0.75 + 0.55 * hit + wave : 0; glow[i] += (want - glow[i]) * Math.min(1, f.dt * 9);
        const play = Math.min(1, hit + (toys.rung >= 0 ? 0.8 : 0)), pc = pal[i % pal.length], g = glow[i] + flash, out = 0.35 + 0.65 * dusk, col = WARM.map((w, k) => w * (1 - play * 0.75) + (pc[k] + 0.06) * play * 0.75), sway = 0.05 * Math.sin(f.time * 1.1 + i);
        m.compose(p.set(l.x + sway, l.y + (on ? 0 : 0.04 * Math.sin(f.time * 2 + i)), l.z + sway * 0.6), q.identity(), s.setScalar(1 + 0.35 * flash * 0.3)); lamp.setMatrixAt(i, m);
        // An unlit lantern still has a spark in it at night, or nobody would look for it.
        const pilot = on ? 0 : 0.16 * dusk * (0.7 + 0.3 * Math.sin(f.time * 3 + i * 2)); lit.setXYZW(i, col[0] * (g * 3.4 * out + pilot), col[1] * (g * 3.4 * out + pilot), col[2] * (g * 3.4 * out + pilot), Math.min(1, g));
        const w = 17 * g * (0.15 + 0.85 * dusk); lamps[i].r = col[0] * w; lamps[i].g = col[1] * w; lamps[i].b = col[2] * w;
      });
      lamp.instanceMatrix.needsUpdate = lit.needsUpdate = true;
      { const a = lamps[glowAt], k = 16 * dusk * (0.6 + hit) * (1 + 3 * hush); a.r = (c0[0] + 0.06) * k; a.g = (c0[1] + 0.06) * k; a.b = (c0[2] + 0.06) * k; const o = lamps[glowAt + 1]; o.r = 62 * warm + c0[0] * 30 * hush; o.g = 35 * warm + c0[1] * 30 * hush; o.b = 14 * warm + c0[2] * 30 * hush;
        lamps.slice(glowAt + 2).forEach((l, i) => { const c = pal[(i + Math.floor(f.beat / 4)) % pal.length], z = dusk * (10 + 30 * hit) * (things.stages[i].id === 'main' ? 1.8 : 1); l.r = (c[0] + 0.05) * z; l.g = (c[1] + 0.05) * z; l.b = (c[2] + 0.05) * z; }); }
      cloths.forEach((_, i) => { const k = toys.cloth[i], a = (1 - k) * 9; (cloth[i].uDip.value as THREE.Vector2).x = k > 0 ? 0.55 * k * Math.cos(a) : 0; });
      if (!panes) { panes = shine(windows.length, new THREE.BoxGeometry(1, 1, 1), false); windows.forEach((w, i) => panes!.mesh.setMatrixAt(i, m.compose(p.set(...w.p), q.setFromAxisAngle(UP, w.ry ?? 0), s.set(...w.s)))); panes.mesh.updateMatrixWorld(true); bulbs = shine(things.bulbs.length, new THREE.IcosahedronGeometry(0.07, 2), false, 'vec3(0.85, 0.46, 0.18)'); things.bulbs.forEach((v, i) => bulbs!.mesh.setMatrixAt(i, m.makeTranslation(...v))); }
      const lights = dusk + 2 * hush; if (Math.abs(paneNight - lights) > 0.004) { paneNight = lights; const on = smooth(0.2, 0.8, dusk) * (1 - 0.75 * hush); panes.mesh.visible = on > 0.01; windows.forEach((w, i) => { const k = w.warm * on * 1.5; panes!.c.setXYZ(i, 0.004 + 1 * k, 0.005 + 0.5 * k, 0.008 + 0.17 * k); }); panes.c.needsUpdate = true; { const k = 0.03 + 4.8 * warm; for (let i = 0; i < bulbs!.c.count; i++) bulbs!.c.setXYZ(i, k, 0.56 * k, 0.2 * k); bulbs!.c.needsUpdate = true; } }
      const n = toys.rings.length; for (let i = 0; i < 7; i++) {
        const r = i && toys.rings[i - 1]?.y !== SEA ? toys.rings[i - 1] : null, mk = !i ? toys.mark : null;
        if (r && i <= n) { const t = r.age / 1.2, k = (1 - t) ** 2 * (0.5 + 1.6 * dusk), c = pal[(i + Math.floor(r.x * 3 + 99)) % pal.length]; m.compose(p.set(r.x, r.y + 0.04, r.z), q.identity(), s.setScalar(0.3 + r.size * Math.sqrt(t))); rings.c.setXYZ(i, (c[0] + 0.25) * k, (c[1] + 0.25) * k, (c[2] + 0.25) * k); }
        else if (mk) { m.compose(p.set(mk.x, mk.y + 0.05, mk.z), q.identity(), s.setScalar(0.42)); const k = 0.5 + 0.7 * dusk; rings.c.setXYZ(i, k, k * 0.9, k * 0.6); }
        else m.makeScale(0, 0, 0);
        rings.mesh.setMatrixAt(i, m);
      }
      rings.mesh.instanceMatrix.needsUpdate = rings.c.needsUpdate = true;
    },
  };
}
