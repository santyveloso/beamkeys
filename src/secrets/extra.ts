import * as THREE from 'three';
import { MOON, PIECES, PLAIN_VERT, SEA_FRAG, type Atlas } from '../atlas/atlas';
import { height } from '../atlas/land';
import type { RigInfo } from '../core/animations';
import { LoopPlayer } from '../core/recorder';
import { aimToDir, hexToLinear } from '../core/math';
import { AMBIENCES } from '../core/palettes';
import type { Item, RGB } from '../core/types';
import type { Here, WorldSecret } from './index';
import { ALL_KEYS, EXTRA, KEY_OF, SPARE, TOP, WORLD_KEYS, cellAt } from './board';
import { Drone, Echo, V, clamp, pluck, smoothstep } from './kit';

const DEEP = 4.4, FOOT = -17, OPEN = 8.5, SHUT = 4.5;
/** A stage no bigger than a fingernail, for the key that has none. */
const LAMPS: Item[] = Array.from({ length: 14 }, (_, i) => { const back = i < 8, k = back ? i - 3.5 : i - 10.5; return { id: `spare${i}`, kind: back ? 'beam' : 'spot', p: [k * (back ? 2.1 : 2.6), back ? 8.6 : 0.9, back ? -2.6 : 2.2], r: [0, 0, 0], s: [1, 1, 1], group: back ? 'back' : 'floor', aim: [k * 5, back ? 12 : 46] }; });
const RIG: RigInfo = { cx: 0, cy: 5, cz: 0, floor: 1, halfWidth: 9, rest: 0.05 };
const SIZE = 0.78, AT = V((SPARE[0] + SPARE[1]) / 2 - 1, 0, 45.5);

/** The bodies of the keys: under a place the cut stone of its ground, then a cap that widens downwards. */
function bodies() {
  const v: number[] = [], cell: number[] = [], part: number[] = [];
  ALL_KEYS.forEach(([x0, x1, z0, z1], i) => {
    const world = i < WORLD_KEYS.length, line: [number, number, number, number][] = [], n = (a: number, b: number) => Math.max(1, Math.round((b - a) / 1.4));
    const side = (ax: number, az: number, bx: number, bz: number, k: number) => { for (let j = 0; j < k; j++) line.push([ax + ((bx - ax) * j) / k, az + ((bz - az) * j) / k, 0, 0]); };
    side(0, 0, 1, 0, n(x0, x1)); side(1, 0, 1, 1, n(z0, z1)); side(1, 1, 0, 1, n(x0, x1)); side(0, 1, 0, 0, n(z0, z1));
    const ring = (inset: number, y: number | null): [number, number, number][] => line.map(([a, b]) => { const x = x0 + inset + (x1 - x0 - 2 * inset) * a, z = z0 + inset + (z1 - z0 - 2 * inset) * b; return [x, y ?? Math.max(height(x, z), 0) + 0.06, z]; });
    const rings: [ReturnType<typeof ring>, number][] = world ? [[ring(1.5, null), 0], [ring(1.5, -1.1), 0], [ring(1.2, -1.2), 1], [ring(1.1, -2), 1], [ring(0.3, FOOT), 1]] : [[ring(3.4, -1.5), 2], [ring(2.2, -1.2), 2], [ring(1.4, -1.9), 1], [ring(0.3, FOOT), 1]];
    const put = (p: [number, number, number], k: number) => { v.push(...p); cell.push(i, 9); part.push(k); };
    for (let r = 1; r < rings.length; r++) { const [a, ka] = rings[r - 1], [b, kb] = rings[r], k = Math.max(ka, 0) === kb ? kb : Math.min(ka, kb); for (let j = 0; j < a.length; j++) { const m = (j + 1) % a.length; put(a[j], k); put(a[m], k); put(b[j], k); put(a[m], k); put(b[m], k); put(b[j], k); } }
    if (!world) { const a = rings[0][0], mid: [number, number, number] = [(x0 + x1) / 2, -1.5, (z0 + z1) / 2]; for (let j = 0; j < a.length; j++) { put(a[j], 2); put(mid, 2); put(a[(j + 1) % a.length], 2); } }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('aCell', new THREE.Float32BufferAttribute(cell, 2)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1)); return g;
}
const BODY_FRAG = /* glsl */ `
  varying vec3 vW; varying float vPart, vDown; uniform vec3 uAir, uKey, uHue; uniform float uFade;
  float h1(vec2 p) { return fract(sin(dot(floor(p), vec2(12.99, 78.23))) * 43758.5); }
  void main() {
    vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), to = normalize(cameraPosition - vW); n *= sign(dot(n, to)); vec3 moon = vec3(${MOON.toArray().map((x) => x.toFixed(4)).join(', ')});
    // Stone in thin beds where the ground was cut; below it something smooth that was never ground.
    float bed = h1(vec2(vW.y * 2.6 + 0.4 * sin(vW.x * 0.3 + vW.z * 0.27), 3.0)); vec3 a = vPart < 0.5 ? mix(vec3(0.12, 0.112, 0.105), vec3(0.24, 0.215, 0.19), bed) : vec3(0.052, 0.053, 0.06);
    float hid = vPart < 0.5 ? 1.0 : mix(0.16, 1.0, smoothstep(${FOOT.toFixed(1)}, 0.0, vW.y)); vec3 l = uAir * (0.65 + 0.35 * n.y) + uKey * max(dot(n, moon), 0.0) * 1.15;
    vec3 hv = normalize(to + moon); float gloss = vPart < 0.5 ? 0.0 : pow(max(dot(n, hv), 0.0), 26.0) * 0.35 + 0.05 * pow(1.0 - max(dot(n, to), 0.0), 3.0);
    vec3 c = a * l * hid * 1.5 + uKey * gloss * hid;
    // Under a key that is down there is light.
    if (vPart > 0.5 && vPart < 1.5) c += uHue * vDown * exp((${FOOT.toFixed(1)} - vW.y) * 0.2) * 0.75;
    gl_FragColor = vec4(c * uFade, 1.0);
  }`;

export function make(h: Here): WorldSecret {
  let on: Atlas | null = null, built = false, effort = 0, open = false; const group = new THREE.Group(), level = new Float32Array(PIECES), tap = new Float32Array(PIECES).fill(9), base: number[] = [], hue = { value: V(1, 1, 1) }, fade = { value: 0 }, dir: RGB = [0, 0, 1], p = V(), was = new Set<number>();
  let tiny: Echo | null = null, take = '', from = 0; const loops = new LoopPlayer(), hum = new Drone(h.sound, [1, 1.5, 2.005, 3.01]), ground = Math.max(...[-7, 0, 7].flatMap((x) => [-4, 0, 4].map((z) => height(AT.x + x, AT.z + z)))), sunk = { value: 0 };
  /** Done once, the first time somebody insists. */
  const build = (a: Atlas) => {
    built = true; const s = a.shared; (s.uTop.value as THREE.Vector4).set(...TOP);
    const cut = (g: THREE.BufferGeometry, whole = 0) => { const q = g.getAttribute('position'), out = new Float32Array(q.count * 2); for (let i = 0; i < q.count; i++) { if (whole) { const o = i - (i % whole); if (i === o) { let x = 0, z = 0; for (let k = 0; k < whole; k++) { x += q.getX(o + k) / whole; z += q.getZ(o + k) / whole; } const c = cellAt(x, z); for (let k = 0; k < whole; k++) out.set([c[0], 9], (o + k) * 2); } } else out.set(cellAt(q.getX(i), q.getZ(i)), i * 2); } g.setAttribute('aCell', new THREE.BufferAttribute(out, 2)); };
    cut(a.land.geometry); cut(a.city.geometry, 36); for (const c of a.scene.children) if (c instanceof THREE.Mesh && (c.geometry as THREE.BufferGeometry).hasAttribute('aRun')) cut(c.geometry as THREE.BufferGeometry);
    const own = { uBack: s.uBack, uPress: s.uPress, uAir: s.uAir, uKey: s.uKey, uHue: hue, uFade: fade };
    const caps = new THREE.Mesh(bodies(), new THREE.ShaderMaterial({ uniforms: own, side: THREE.DoubleSide, vertexShader: `attribute vec2 aCell; attribute float aPart; uniform float uPress[${PIECES}]; varying vec3 vW; varying float vPart, vDown; void main() { float d = uPress[int(aCell.x + 0.5)]; vW = position; vPart = aPart; vDown = d / ${DEEP.toFixed(1)}; gl_Position = projectionMatrix * viewMatrix * vec4(position - vec3(0.0, d, 0.0), 1.0); }`, fragmentShader: BODY_FRAG }));
    const v: number[] = [], c: number[] = []; WORLD_KEYS.forEach(([x0, x1, z0, z1], i) => { const k = 1.5; for (const [x, z] of [[x0 + k, z0 + k], [x0 + k, z1 - k], [x1 - k, z1 - k], [x0 + k, z0 + k], [x1 - k, z1 - k], [x1 - k, z0 + k]]) { v.push(x, 0, z); c.push(i, 9); } }); const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); w.setAttribute('aCell', new THREE.Float32BufferAttribute(c, 2));
    const water = new THREE.Mesh(w, new THREE.ShaderMaterial({ uniforms: s, vertexShader: PLAIN_VERT, fragmentShader: SEA_FRAG }));
    // What it all stands in, and what that stands on.
    const plain = (g: THREE.BufferGeometry, frag: string) => new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: own, vertexShader: 'varying vec3 vW; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vW = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: `varying vec3 vW; uniform vec3 uAir, uKey; uniform float uFade; ${frag}` }));
    const shell = new THREE.Shape(), X = 106, Z0 = -98, Z1 = 97, R = 9; shell.moveTo(-X + R, Z0); shell.lineTo(X - R, Z0); shell.absarc(X - R, Z0 + R, R, -Math.PI / 2, 0); shell.lineTo(X, Z1 - R); shell.absarc(X - R, Z1 - R, R, 0, Math.PI / 2); shell.lineTo(-X + R, Z1); shell.absarc(-X + R, Z1 - R, R, Math.PI / 2, Math.PI); shell.lineTo(-X, Z0 + R); shell.absarc(-X + R, Z0 + R, R, Math.PI, Math.PI * 1.5);
    const well = new THREE.Path(); well.moveTo(-97, -90); well.lineTo(-97, 89); well.lineTo(97, 89); well.lineTo(97, -90); well.closePath(); shell.holes.push(well);
    const rim = plain(new THREE.ExtrudeGeometry(shell, { depth: 13, bevelEnabled: true, bevelSize: 1.4, bevelThickness: 1.4, bevelSegments: 3, curveSegments: 10 }).rotateX(Math.PI / 2).translate(0, -7, 0), `void main() { vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), to = normalize(cameraPosition - vW), m = vec3(${MOON.toArray().map((x) => x.toFixed(4)).join(', ')}); n *= sign(dot(n, to)); vec3 c = vec3(0.075, 0.077, 0.085) * (uAir * (0.65 + 0.35 * n.y) + uKey * max(dot(n, m), 0.0)) + uKey * 0.3 * pow(max(dot(n, normalize(to + m)), 0.0), 30.0); gl_FragColor = vec4(c * uFade * 1.4, 1.0); }`);
    const floor = plain(new THREE.PlaneGeometry(200, 184).rotateX(-Math.PI / 2).translate(0, FOOT - 0.5, 0), 'void main() { gl_FragColor = vec4(uAir * 0.02, 1.0); }');
    const desk = plain(new THREE.PlaneGeometry(1500, 1300).rotateX(-Math.PI / 2).translate(0, -22, 0), 'void main() { float r = length(vW.xz * vec2(0.75, 1.0) - vec2(-20.0, 10.0)), g = 0.9 + 0.1 * sin(vW.z * 0.9 + 1.3 * sin(vW.x * 0.012 + vW.z * 0.05)) * sin(vW.z * 0.23); vec2 e = max(abs(vW.xz - vec2(9.0, -6.0)) - vec2(104.0, 96.0), 0.0); float under = 1.0 - 0.75 * exp(-length(e) * 0.09); gl_FragColor = vec4(vec3(0.07, 0.052, 0.04) * g * (uAir * 1.2 + uKey * 0.42) * exp(-r * r / 52000.0) * under * uFade, 1.0); }');
    const box = (w: number, y: number, d: number, x: number, yy: number, z: number) => new THREE.BoxGeometry(w, y, d).toNonIndexed().translate(x, yy, z), some = [box(17, 1, 8, 0, 0.5, 0), box(0.4, 9, 0.4, -8.2, 4.5, -2.8), box(0.4, 9, 0.4, 8.2, 4.5, -2.8), box(17, 0.4, 0.4, 0, 9, -2.8), box(4.4, 1.2, 1.3, 0, 1.6, 0.4)], pos = new Float32Array(some.reduce((n, g) => n + g.getAttribute('position').array.length, 0)); let o = 0; for (const g of some) { pos.set(g.getAttribute('position').array, o); o += g.getAttribute('position').array.length; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const stage = new THREE.Mesh(sg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...own, uSunk: sunk }, vertexShader: `uniform float uSunk; varying vec3 vW; void main() { vW = position * ${SIZE.toFixed(2)} + vec3(${AT.x.toFixed(2)}, ${ground.toFixed(2)}, ${AT.z.toFixed(2)}); gl_Position = projectionMatrix * viewMatrix * vec4(vW - vec3(0.0, uSunk, 0.0), 1.0); }`, fragmentShader: `varying vec3 vW; uniform vec3 uAir, uKey, uHue; void main() { vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); n *= sign(dot(n, cameraPosition - vW)); gl_FragColor = vec4(vec3(0.3) * (uAir * 1.6 + uKey * max(dot(n, vec3(${MOON.toArray().map((x) => x.toFixed(4)).join(', ')})), 0.0)), 1.0); }` }));
    group.add(caps, water, rim, floor, desk, stage); for (const m of group.children) m.frustumCulled = false; a.scene.add(group); for (const q of a.places) base.push(q.origin.y);
  };
  const shine = (a: Atlas): Atlas['more'] => (B, F) => {
    const k = smoothstep(0.45, 0.8, a.back), y = ground - sunk.value; if (k <= 0) return;
    if (!tiny || !take) { const b = 0.5 + 0.5 * Math.sin(h.time * 1.7); if (F.count < F.capacity) { F.arrays.iPos.set([AT.x, y + 2.3 * SIZE, AT.z + 1, 1.5], F.count * 4); F.arrays.iColor.set([1.6 * b * b * k, 0.03, 0.05 * b * k], F.count++ * 3); } return; }
    const m = tiny.mixer; for (let i = 0; i < LAMPS.length; i++) {
      const lv = m.level[i] ** 1.4 * k, j = i * 3, c = [m.color[j], m.color[j + 1], m.color[j + 2]], it = LAMPS[i]; if (lv < 0.004 || B.count >= B.capacity || F.count >= F.capacity) continue; aimToDir(m.yaw[i], m.pitch[i], dir); p.set(...it.p).multiplyScalar(SIZE).add(AT).setY(y + it.p[1] * SIZE); let len = 17; if (dir[1] < -0.02) len = Math.min(len, (p.y - y) / -dir[1]);
      B.arrays.iFrom.set([p.x, p.y, p.z], B.count * 3); B.arrays.iTo.set([p.x + dir[0] * len, p.y + dir[1] * len, p.z + dir[2] * len], B.count * 3); B.arrays.iColor.set(c.map((x) => x * lv * 3), B.count * 3); B.arrays.iWide.set([0.15, 0.7], B.count++ * 2); F.arrays.iPos.set([p.x, p.y, p.z, 0.8], F.count * 4); F.arrays.iColor.set(c.map((x) => x * lv), F.count++ * 3);
    }
  };
  /** The same keys under a finger: every one of them goes down, and those that mean something play. */
  const strike = (x: number, y: number) => {
    const c = on!.camera; p.set(x, -y, 0.5).unproject(c).sub(c.position); const k = (-1 - c.position.y) / p.y, px = c.position.x + p.x * k, pz = c.position.z + p.z * k, i = k > 0 ? ALL_KEYS.findIndex(([x0, x1, z0, z1]) => px >= x0 && px < x1 && pz >= z0 && pz < z1) : -1; if (i < 0) return null;
    tap[i] = 0; return Object.keys(KEY_OF).find((code) => KEY_OF[code] === i) ?? null;
  };
  return {
    key(code, down) { if (down && open && code in KEY_OF && KEY_OF[code] > EXTRA) tap[KEY_OF[code]] = 0; },
    map(h, a) {
      if (on !== a) { on = a; built = false; } if (!a.back && !open && !a.strain) return; const dt = h.dt;
      // The end of the zoom gives a little, and always comes back. Only somebody who goes on pulling gets through.
      a.strain = clamp(a.strain, -1.5, 3.2) * (a.pull && !open ? 1 : Math.exp(-dt * 1.15)); if (Math.abs(a.strain) < 1e-3) a.strain = 0; if (!open) { a.strain = Math.max(0, a.strain); effort = a.strain > 1.1 ? effort + dt : Math.max(0, effort - dt); if (effort > 1.1) { open = true; effort = 0; if (!built) build(a); a.more = shine(a); from = h.show.clock.beat; } } else if (a.strain < -0.55) { open = false; a.strain = 0; }
      a.back = clamp(a.back + (open ? dt / (a.calm ? 0.5 : OPEN) : -dt / (a.calm ? 0.5 : SHUT))); const s = a.shared, b = a.back; s.uBack.value = b; group.visible = b > 0; fade.value = smoothstep(0, 0.42, b);
      a.strike = open && b > 0.5 ? strike : null;
      if (!b) { if (built) { (s.uPress.value as Float32Array).fill(0); level.fill(0); a.places.forEach((q, i) => { q.origin.y = base[i]; q.u.uDrop.value = 0; }); } a.more = null; hum.stop(); return; }
      if (b > 0.7) h.memory.find('extra');
      // Your last recording lives on the key without a place.
      const t = h.show.doc.takes.at(-1), id = t ? t.id + t.length : ''; if (id !== take || !tiny) { take = id; tiny = new Echo(h, LAMPS, RIG, []); from = h.show.clock.beat; }
      if (t && tiny) { const bank = tiny.voices, now = h.show.clock.beat; loops.advance([{ ...t, muted: false }], from, now, (_, e) => (e.down ? bank.press(e.code, { source: 'take', startBeat: now }) : bank.release(e.code, 'take'))); from = now; tiny.update(h, h.show.ambience); }
      // Weight: a key goes down fast and comes up slower, carrying whatever stands on it.
      const want = new Float32Array(PIECES); for (const v of h.show.voices.voices) if (!v.releasing && v.code in KEY_OF) want[KEY_OF[v.code]] = 1; if (h.show.isBlackout) want[KEY_OF.Backspace] = 1; if (tiny && t) for (const v of tiny.voices.voices) if (!v.releasing) want[EXTRA] = 0.62;
      const press = s.uPress.value as Float32Array, k = smoothstep(0.1, 0.5, b); for (let i = 0; i < ALL_KEYS.length; i++) { tap[i] += dt; const w = Math.max(want[i], tap[i] < 0.22 ? 1 : 0); level[i] += (w - level[i]) * (1 - Math.exp(-dt * (w > level[i] ? 13 : 6.5))); press[i] = level[i] * DEEP * k; if (w && !was.has(i)) { was.add(i); if (i !== EXTRA) pluck(h.sound, 46 + (i % 5) * 4, 0.24, 0.5, 'sine', (ALL_KEYS[i][0] + ALL_KEYS[i][1]) / 220); } else if (!w) was.delete(i); }
      a.places.forEach((q, i) => { const d = press[WORLD_KEYS.indexOf(ALL_KEYS[i])]; q.u.uDrop.value = d; q.origin.y = base[i] - d; }); sunk.value = press[EXTRA] + 11 * (1 - smoothstep(0.35, 0.85, b)); group.children[5].visible = b > 0.34;
      const c = hexToLinear(AMBIENCES[h.show.ambience].colors[0]); hue.value.lerp(p.set(...c), 1 - Math.exp(-dt * 3)); hum.set(0.09 * smoothstep(0, 0.4, b), 41, 280 + 440 * b);
    },
  };
}
