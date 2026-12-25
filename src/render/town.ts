/** The parts of the white town that move: water and its jets, paper lanterns, stretched cloth, the bell, light in the windows, and rings where you land. */
import * as THREE from 'three';
import { hexToLinear, smooth } from '../core/math';
import { AMBIENCES } from '../core/palettes';
import type { Toys } from '../explore/toys';
import { ModelBuilder } from './builder';
import { createLitMaterial, type Uniforms } from './lit';
import type { Lamp, VenueScene } from './springs';

const WARM = [1, 0.52, 0.16];
const attr = (n: number, size: number) => new THREE.InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage);
/** What falls on a thin thing outdoors, roughly: sky, sun and the show's own glow. */
const DAY = 'uniform vec3 uSkyLight, uSunCol, uSunDir, uAmbient; uniform float uClipY;';

export interface Pane { p: [number, number, number]; s: [number, number, number]; /** How brightly somebody lives behind it, 0 for nobody at home. */ warm: number }
/** `windows` is filled in later, when the houses are built. */
export function townScene(shared: Uniforms, toys: Toys, windows: readonly Pane[]): VenueScene {
  const root = new THREE.Group(), { jets, cloths, lanterns, bell } = toys.ground, m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const add = <T extends THREE.Mesh>(mesh: T, order: number) => { mesh.frustumCulled = false; mesh.renderOrder = order; mesh.userData.owned = mesh.userData.skin = true; root.add(mesh); return mesh; };

  const water = add(new THREE.Mesh(new ModelBuilder().add(new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2).translate(0, 0.034, 0), { c: [0.05, 0.13, 0.16], rough: 0.2, metal: 0 }).build(), createLitMaterial(shared, { mirror: true, lake: true })), 8);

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
      vec3 paper = mix(vec3(0.86, 0.2, 0.07), vec3(0.95, 0.4, 0.1), vL.a), c = paper * rib * (uSkyLight * (0.6 + 0.4 * N.y) + uSunCol * (0.7 * max(dot(N, uSunDir), 0.0) + 0.12) + uAmbient * 3.0 + 0.012) * 0.3183;
      gl_FragColor = vec4(c + vL.rgb * rib * (0.35 + 0.75 * f * f), 1.0); }` }), lanterns.length), 6);

  // Cloth: dips where it was hit.
  const cloth = cloths.map((c, i) => { const g = new THREE.PlaneGeometry(c.hx * 2, c.hz * 2, 18, 18).rotateX(-Math.PI / 2), u = { ...shared, uDip: { value: new THREE.Vector2() } }; const along = c.hx > c.hz ? 'x' : 'y';
    const mesh = add(new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide,
      vertexShader: `uniform vec2 uDip; uniform float uTime; varying vec3 vW; varying vec2 vP; void main() { vec2 e = 1.0 - pow(abs(uv * 2.0 - 1.0), vec2(2.0)); vec3 q = position; q.y -= e.x * e.y * (0.1 + uDip.x) + 0.012 * sin(uTime * 2.0 + position.x * 3.0 + position.z * 2.0) * e.x; vec4 P = modelMatrix * vec4(q, 1.0); vW = P.xyz; vP = position.xz; gl_Position = projectionMatrix * viewMatrix * P; }`,
      fragmentShader: `${DAY} varying vec3 vW; varying vec2 vP; void main() { if (vW.y < uClipY) discard; vec3 N = normalize(cross(dFdx(vW), dFdy(vW))); if (N.y < 0.0) N = -N; bool under = !gl_FrontFacing; float s = step(0.5, fract(vP.${along} * 1.45)); vec3 a = mix(vec3(0.82, 0.78, 0.68), ${['vec3(0.62, 0.06, 0.035)', 'vec3(0.04, 0.17, 0.5)', 'vec3(0.75, 0.36, 0.04)', 'vec3(0.05, 0.3, 0.2)'][i % 4]}, s);
        vec3 l = uSkyLight * (under ? 0.45 : 1.0) + uSunCol * max(dot(N, uSunDir), 0.0) * (under ? 0.35 : 1.0) + uAmbient * 9.0 + vec3(0.5, 0.29, 0.13) * (under ? 0.5 : 0.22); gl_FragColor = vec4(a * l * 0.3183, 1.0); }` })), 6); mesh.position.set(c.x, c.y - 0.02, c.z); return u; });

  // The bell.
  const tower = add(new THREE.Mesh(new ModelBuilder().add(new THREE.LatheGeometry([[0.05, 1.5], [0.3, 1.45], [0.42, 1.2], [0.48, 0.7], [0.62, 0.3], [0.82, 0], [0.74, 0], [0.5, 0.35]].map(([x, y]) => new THREE.Vector2(x, y - 1.5)), 32), { c: [0.46, 0.27, 0.09], rough: 0.3, metal: 1 }).build(), createLitMaterial(shared, { doubleSided: true })), 6);
  tower.position.set(bell.x, bell.y + 1.5, bell.z);

  // Things that only shine: windows, bulbs on wires, rings on the ground, the mark under your feet.
  const shine = (n: number, g: THREE.BufferGeometry, add2: boolean) => { const c = attr(n, 3); g.setAttribute('iC', c); const mesh = add(new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: shared, transparent: add2, depthWrite: !add2, side: THREE.DoubleSide, blending: add2 ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: 'attribute vec3 iC; varying vec3 vC, vW; void main() { vC = iC; vec4 P = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = P.xyz; gl_Position = projectionMatrix * viewMatrix * P; }', fragmentShader: 'uniform float uClipY; varying vec3 vC, vW; void main() { if (vW.y < uClipY) discard; gl_FragColor = vec4(vC, 1.0); }' }), n), add2 ? 12 : 7); return { mesh, c }; };
  let panes: ReturnType<typeof shine> | null = null, paneNight = -1;
  const WIRES: [THREE.Vector3, THREE.Vector3][] = [[[-15.2, 5.4, -12], [15.3, 6.4, -11.4]], [[-14.8, 4.1, 4.6], [14.9, 5, 4.7]], [[-15.2, 5.6, 12.6], [15.4, 3.9, 12]], [[-9, 8.2, -15], [-8, 4.9, 15.2]], [[9, 6, -15.4], [9, 4.3, 14.8]]].map((w) => w.map((v) => new THREE.Vector3(...v)) as [THREE.Vector3, THREE.Vector3]);
  const spots = WIRES.flatMap(([a, b]) => Array.from({ length: 21 }, (_, i) => { const t = (i + 0.5) / 21; return a.clone().lerp(b, t).setY(a.y + (b.y - a.y) * t - 4 * 1.3 * t * (1 - t)); })), bulbs = shine(spots.length, new THREE.IcosahedronGeometry(0.075, 1), false);
  spots.forEach((v, i) => bulbs.mesh.setMatrixAt(i, m.makeTranslation(v.x, v.y - 0.09, v.z)));
  { const b = new ModelBuilder(); for (const [a, c] of WIRES) for (let i = 0; i < 24; i++) { const at = (t: number): [number, number, number] => [a.x + (c.x - a.x) * t, a.y + (c.y - a.y) * t - 5.2 * t * (1 - t), a.z + (c.z - a.z) * t]; b.tube(at(i / 24), at((i + 1) / 24), 0.011, { c: 0.02, rough: 0.8, metal: 0 }, 4); } add(new THREE.Mesh(b.build(), createLitMaterial(shared, { matte: true })), 6); }
  const rings = shine(7, new THREE.RingGeometry(0.9, 1, 56).rotateX(-Math.PI / 2), true);

  // Lamps: one in every lantern, one under the water, and the wires.
  const lamps: Lamp[] = [...lanterns.map((l) => ({ x: l.x, y: l.y, z: l.z, radius: 0.7, r: 0, g: 0, b: 0 })), { x: 0, y: 1.2, z: 0, radius: 1.4, r: 0, g: 0, b: 0 }, { x: -5, y: 5, z: 8.5, radius: 1.5, r: 0, g: 0, b: 0 }, { x: 5, y: 5, z: -10, radius: 1.5, r: 0, g: 0, b: 0 }], glowAt = lanterns.length;
  const glow = lanterns.map(() => 0);
  /** While the bell plays, the town turns its own lights down and the colours take the walls. */
  let hush = 0;
  return {
    root, low: [water], lamps,
    update(f) {
      const night = shared.uNight.value as number, day = shared.uDayMix.value as number, dusk = Math.min(1, night + 0.75 * (1 - night - day)), pal = AMBIENCES[f.ambience].colors.map((h) => hexToLinear(h));
      let hit = 0; for (const v of f.voices) if (v.env > 0.01) hit = Math.max(hit, v.env * (0.45 + 0.55 * Math.exp(-(f.beat - Math.floor(f.beat)) * 3)));
      hush += ((toys.rung >= 0 ? 1 : 0) - hush) * Math.min(1, f.dt * 3); const warm = dusk * (1 - 0.88 * hush);
      // Jets breathe by themselves, so you see that something is there.
      jets.forEach((_, i) => { const k = toys.jet[i], idle = 0.75 + 0.35 * Math.sin(f.time * 1.3 + i * 1.7); jetHigh.setXY(i, idle * (i ? 1 : 1.5) + (i ? 7 : 9) * smooth(0, 0.75, k), k); }); jetHigh.needsUpdate = true;
      const c0 = pal[Math.floor(f.beat / 4) % pal.length], shineUp = 0.12 + 1.5 * dusk; jetGlow.value.set(c0[0] + 0.12, c0[1] + 0.12, c0[2] + 0.12).multiplyScalar(shineUp * (0.7 + hit));
      lanterns.forEach((l, i) => {
        const t = toys.lit[i], on = t >= 0, flash = on ? 2.6 * Math.exp(-t * 2.6) : 0, wave = toys.rung >= 0 ? 0.8 + 0.8 * Math.sin(toys.rung * 6 - i * 0.9) : 0, want = on ? 0.75 + 0.55 * hit + wave : 0; glow[i] += (want - glow[i]) * Math.min(1, f.dt * 9);
        const play = Math.min(1, hit + (toys.rung >= 0 ? 0.8 : 0)), pc = pal[i % pal.length], g = glow[i] + flash, out = 0.35 + 0.65 * dusk, col = WARM.map((w, k) => w * (1 - play * 0.75) + (pc[k] + 0.06) * play * 0.75), sway = 0.05 * Math.sin(f.time * 1.1 + i);
        m.compose(p.set(l.x + sway, l.y + (on ? 0 : 0.04 * Math.sin(f.time * 2 + i)), l.z + sway * 0.6), q.identity(), s.setScalar(1 + 0.35 * flash * 0.3)); lamp.setMatrixAt(i, m);
        // An unlit lantern still has a spark in it at night, or nobody would look for it.
        const pilot = on ? 0 : 0.16 * dusk * (0.7 + 0.3 * Math.sin(f.time * 3 + i * 2)); lit.setXYZW(i, col[0] * (g * 3.4 * out + pilot), col[1] * (g * 3.4 * out + pilot), col[2] * (g * 3.4 * out + pilot), Math.min(1, g));
        const w = 9 * g * (0.15 + 0.85 * dusk); lamps[i].r = col[0] * w; lamps[i].g = col[1] * w; lamps[i].b = col[2] * w;
      });
      lamp.instanceMatrix.needsUpdate = lit.needsUpdate = true;
      { const a = lamps[glowAt], k = 9 * dusk * (0.6 + hit) * (1 + 3 * hush); a.r = (c0[0] + 0.06) * k; a.g = (c0[1] + 0.06) * k; a.b = (c0[2] + 0.06) * k; lamps.slice(glowAt + 1).forEach((l, i) => { const c = pal[(Math.floor(f.beat / 4) + 1 + i) % pal.length], q = 60 * dusk * hush * (0.25 + hit); l.r = 34 * warm + c[0] * q; l.g = 19 * warm + c[1] * q; l.b = 8 * warm + c[2] * q; }); }
      cloths.forEach((_, i) => { const k = toys.cloth[i], a = (1 - k) * 9; (cloth[i].uDip.value as THREE.Vector2).x = k > 0 ? 0.55 * k * Math.cos(a) : 0; });
      tower.rotation.x = toys.rung >= 0 ? 0.55 * Math.sin(toys.rung * 4.2) * Math.exp(-toys.rung * 0.22) : 0;
      if (!panes) { panes = shine(windows.length, new THREE.BoxGeometry(1, 1, 1), false); windows.forEach((w, i) => panes!.mesh.setMatrixAt(i, m.compose(p.set(...w.p), q.identity(), s.set(...w.s)))); panes.mesh.updateMatrixWorld(true); }
      const lights = dusk + 2 * hush; if (Math.abs(paneNight - lights) > 0.004) { paneNight = lights; const on = smooth(0.2, 0.8, dusk) * (1 - 0.75 * hush); panes.mesh.visible = on > 0.01; windows.forEach((w, i) => { const k = w.warm * on * 1.5; panes!.c.setXYZ(i, 0.004 + 1 * k, 0.005 + 0.5 * k, 0.008 + 0.17 * k); }); panes.c.needsUpdate = true; spots.forEach((_, i) => { const k = 0.25 + 4.6 * warm; bulbs.c.setXYZ(i, k, 0.56 * k, 0.2 * k); }); bulbs.c.needsUpdate = true; }
      const n = toys.rings.length; for (let i = 0; i < 7; i++) {
        const r = i ? toys.rings[i - 1] : null, mk = !i ? toys.mark : null;
        if (r && i <= n) { const t = r.age / 1.2, k = (1 - t) ** 2 * (0.5 + 1.6 * dusk), c = pal[(i + Math.floor(r.x * 3 + 99)) % pal.length]; m.compose(p.set(r.x, r.y + 0.04, r.z), q.identity(), s.setScalar(0.3 + r.size * Math.sqrt(t))); rings.c.setXYZ(i, (c[0] + 0.25) * k, (c[1] + 0.25) * k, (c[2] + 0.25) * k); }
        else if (mk) { m.compose(p.set(mk.x, mk.y + 0.05, mk.z), q.identity(), s.setScalar(0.42)); const k = 0.5 + 0.7 * dusk; rings.c.setXYZ(i, k, k * 0.9, k * 0.6); }
        else m.makeScale(0, 0, 0);
        rings.mesh.setMatrixAt(i, m);
      }
      rings.mesh.instanceMatrix.needsUpdate = rings.c.needsUpdate = true;
    },
  };
}
