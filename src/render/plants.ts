/**
 * Plants made of real leaves. Each kind is a list of the leaves of a scanned plant, in random order, plus its wood.
 * Close by, every leaf is drawn. Further away fewer are, each a little bigger, so the plant keeps its size, its colour and
 * its light, and never jumps from one model to another. Works in any stage: give `grove` a list of places.
 */
import * as THREE from 'three';
import bush from '../assets/plants/bush.bin?url';
import canopy from '../assets/plants/canopy.bin?url';
import coast from '../assets/plants/coast.bin?url';
import type { Uniforms } from './lit';

const FILES = { coast, canopy, bush };
export type PlantKind = keyof typeof FILES;
export interface Plant { kind: PlantKind; x: number; y: number; z: number; /** Height in metres. */ tall: number; /** Radians. */ turn: number; /** 0..1, which shade of green. */ tint: number }
interface Kit { leaves: number; of: number; box: number; leaf: number; height: number; spread: number; leafGeo: Record<string, THREE.BufferAttribute>; leafIndex: THREE.BufferAttribute; wood: { attr: Record<string, THREE.BufferAttribute>; index: THREE.BufferAttribute }[] }

/** The most leaves each group of plants may draw, from near to far, and the wood that goes with it (-1 = none). */
const TIERS: [leaves: number, wood: number][] = [[1e9, 0], [13000, 0], [6500, 0], [3000, 1], [1300, 1], [520, 1]];
/** Distance, in plant heights, up to which every leaf is drawn. */
const FULL = 2.8;
/** The most leaves in one picture. In thick bush each plant gives up its share. */
const MOST = 900000;
/** How many leaves a plant shows at a distance. Their area stays the same, so half the size on screen needs a quarter of them. */
export const leavesAt = (kept: number, far: number, tall: number) => Math.max(Math.min(kept, 260), Math.round(kept * Math.min(1, ((FULL * tall) / Math.max(far, 0.1)) ** 2)));

const kits: Partial<Record<PlantKind, Kit>> = {};
let loading: Promise<boolean> | undefined;
export function readPlant(b: ArrayBuffer): Kit {
  const n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as { leaves: number; of: number; box: number; leaf: number; height: number; spread: number; wood: [number, number][] };
  let at = 4 + n; const N = h.leaves, S = 16, src = new Uint8Array(b, at, N * S), pos = new Uint16Array(N * 12), dir = new Uint8Array(N * 16), col = new Uint8Array(N * 16), size = new Uint8Array(N * 8), idx = new Uint32Array(N * 6), v = new DataView(b, at);
  for (let i = 0; i < N; i++) for (let c = 0; c < 4; c++) {
    const o = i * S, q = i * 4 + c; for (let k = 0; k < 3; k++) pos[q * 3 + k] = v.getUint16(o + k * 2, true);
    size.set(src.subarray(o + 6, o + 8), q * 2); dir.set(src.subarray(o + 8, o + 12), q * 4); col.set(src.subarray(o + 12, o + 16), q * 4);
    if (!c) idx.set([q, q + 2, q + 1, q, q + 1, q + 3], i * 6);
  }
  at += N * S;
  const wood = h.wood.map(([V, T]) => {
    const p = new Uint16Array(V * 3), d = new Uint8Array(V * 2), c = new Uint8Array(V * 4), w = new DataView(b, at), s = new Uint8Array(b, at, V * 12);
    for (let i = 0; i < V; i++) { for (let k = 0; k < 3; k++) p[i * 3 + k] = w.getUint16(i * 12 + k * 2, true); d.set(s.subarray(i * 12 + 6, i * 12 + 8), i * 2); c.set(s.subarray(i * 12 + 8, i * 12 + 12), i * 4); }
    at += V * 12; const index = new Uint16Array(b.slice(at, at + T * 6)); at += T * 6;
    return { attr: { position: new THREE.BufferAttribute(p, 3, true), aDir: new THREE.BufferAttribute(d, 2, true), aCol: new THREE.BufferAttribute(c, 4, true) }, index: new THREE.BufferAttribute(index, 1) };
  });
  return { ...h, wood, leafIndex: new THREE.BufferAttribute(idx, 1), leafGeo: { position: new THREE.BufferAttribute(pos, 3, true), aSize: new THREE.BufferAttribute(size, 2, true), aDir: new THREE.BufferAttribute(dir, 4, true), aCol: new THREE.BufferAttribute(col, 4, true) } };
}
/** Fetched when a place with plants is first built. False when they could not be loaded: whoever asked keeps what it had. */
export function loadPlants(): Promise<boolean> {
  return loading ??= Promise.all(Object.entries(FILES).map(async ([k, url]) => { const r = await fetch(url); if (!r.ok) throw Error(r.statusText); kits[k as PlantKind] = readPlant(await r.arrayBuffer()); })).then(() => true, () => { loading = undefined; return false; });
}

const PLACE = /* glsl */ `
  attribute vec4 iAt, iTurn; // place and scale; cosine, sine, shade of green, leaves shown
  uniform float uBox, uTall;
  vec3 oct(vec2 e) { vec3 n = vec3(e.x, 1.0 - abs(e.x) - abs(e.y), e.y); if (n.y < 0.0) n.xz = (1.0 - abs(n.zx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.z >= 0.0 ? 1.0 : -1.0); return normalize(n); }
  vec3 turned(vec3 v) { return vec3(v.x * iTurn.x + v.z * iTurn.y, v.y, v.z * iTurn.x - v.x * iTurn.y); }
  /** Wind: the crown leans slowly, and each branch trembles in its own time. */
  vec3 blown(vec3 p, float loose) { float h = clamp(p.y / uTall, 0.0, 1.2), t = uTime * 0.9 + iAt.x * 0.11 + iAt.z * 0.07; return p + vec3(sin(t) + 0.4 * sin(t * 2.7 + p.z * 2.0), 0.0, 0.6 * cos(t * 0.8)) * 0.014 * uTall * h * h + loose * 0.012 * sin(uTime * vec3(3.1, 4.3, 3.7) + p * 19.0); }
`;
/** `light` is the GLSL of the place: it must give uTime, uSkyLight, SUN, sunLight(), ambientAt(), bounceAt() and rig(). */
function materials(shared: Uniforms, light: string, kit: Kit) {
  const u = { ...shared, uBox: { value: kit.box }, uTall: { value: kit.height }, uLeafSize: { value: kit.leaf }, uKept: { value: kit.leaves }, uOf: { value: kit.of } };
  const leafy = (round: boolean) => new THREE.ShaderMaterial({ defines: round ? { ROUND: '' } : {},
    uniforms: u, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      precision highp float; uniform float uTime, uLeafSize, uKept, uOf; attribute vec2 aSize; attribute vec4 aDir, aCol; varying vec3 vW, vN, vC, vOut; varying vec2 vLeaf; varying float vOpen;
      ${PLACE}
      void main() {
        int corner = gl_VertexID & 3; float me = float(gl_VertexID >> 2), show = iTurn.w;
        if (me >= show) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        // The last leaves to join grow from nothing, so nobody sees them arrive.
        float grow = sqrt(uOf / show) * smoothstep(show, show * 0.86, me * step(show, uKept - 0.5)) * 1.04; vec3 p = (position * 2.0 - 1.0) * uBox, a = oct(aDir.xy * 2.0 - 1.0), n = oct(aDir.zw * 2.0 - 1.0), s = normalize(cross(n, a)); vec2 half_ = aSize * uLeafSize * 0.5 * grow;
        vec3 out_ = normalize(vec3(p.x, (p.y - uTall * 0.42) * 1.2, p.z) + 1e-4), q = blown(p, 1.0);
        #ifdef ROUND
          float across = corner == 0 || corner == 2 ? -1.0 : 1.0, along = corner == 0 || corner == 3 ? -1.0 : 1.0;
          q += a * along * half_.x * 1.08 + s * across * half_.y * 1.05 + n * (0.25 - 0.3 * along) * half_.y;
        #else
          float across = corner == 2 ? 1.0 : corner == 3 ? -1.0 : 0.0, along = corner == 0 ? -1.0 : corner == 1 ? 1.0 : -0.12;
          q += a * along * half_.x + s * across * half_.y * 1.25 + n * abs(across) * half_.y * 0.38;
        #endif
        vN = turned(normalize(n - s * across * 0.45)); vOut = turned(out_); vLeaf = vec2(along, across); vOpen = aCol.a;
        vC = aCol.rgb * aCol.rgb; vW = iAt.xyz + turned(q) * iAt.w; float shade = fract(iTurn.z * 7.3 + float(int(me) % 13) * 0.077);
        vC *= mix(vec3(0.62, 0.86, 1.35), vec3(1.12, 1.18, 1.5), iTurn.z) * (0.78 + 0.44 * shade);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${light}
      varying vec3 vW, vN, vC, vOut; varying vec2 vLeaf; varying float vOpen;
      void main() {
        
        #ifdef ROUND
          // Pointed at the tip, round at the stalk.
          float u = vLeaf.x * 0.5 + 0.5; if (abs(vLeaf.y) > 2.35 * sqrt(u) * (1.0 - u) * (1.0 + 0.35 * u)) discard;
        #endif
        vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if (dot(N, V) < 0.0) N = -N;
        // Leaves scatter: the shape of the crown shows through the direction of each leaf.
        vec3 B = normalize(N + normalize(vOut) * 0.9); float open = vOpen * vOpen * 0.9 + 0.1, side = smoothstep(-0.5, 0.6, dot(normalize(vOut), SUN));
        vec3 sun = sunLight() * mix(0.1, 1.0, side) * smoothstep(0.02, 0.75, vOpen), thin = vC * vec3(1.5, 1.7, 0.55);
        float front = max(dot(N, SUN), 0.0), through = max(dot(-N, SUN), 0.0), toward = pow(max(dot(-V, SUN), 0.0), 4.0);
        vec3 diff, spec; rig(vW, B, V, 26.0, diff, spec);
        vec3 sky = (ambientAt(vW) * (0.62 + 0.5 * B.y) + bounceAt(vW, B)) * open;
        vec3 col = (vC * (sun * front + sky + diff * (0.35 + 0.65 * open)) + thin * (sun * (0.55 * through + 0.5 * toward) + sky * 0.12)) * 0.3183;
        // Waxy skin: the sky in it when seen flat, and a glint of the sun.
        float rim = 0.035 + 0.3 * pow(1.0 - max(dot(N, V), 0.0), 5.0); col += rim * uSkyLight * 0.32 * open + spec * 0.035 * open + sun * 0.05 * pow(max(dot(N, normalize(SUN + V)), 0.0), 22.0);
        col *= 1.0 - 0.18 * smoothstep(0.12, 0.0, abs(vLeaf.y));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const wood = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: /* glsl */ `
      precision highp float; uniform float uTime; attribute vec2 aDir; attribute vec4 aCol; varying vec3 vW, vN, vC, vP;
      ${PLACE}
      void main() { vec3 p = (position * 2.0 - 1.0) * uBox; vP = p; vN = turned(oct(aDir * 2.0 - 1.0)); vC = aCol.rgb * aCol.rgb; vW = iAt.xyz + turned(blown(p, 0.0)) * iAt.w; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
    fragmentShader: /* glsl */ `
      ${light}
      varying vec3 vW, vN, vC, vP;
      void main() {
        vec3 V = normalize(cameraPosition - vW), g = texture(uNoise, vP * vec3(2.6, 0.7, 2.6)).rgb - 0.5, h = texture(uNoise, vP * vec3(9.0, 2.2, 9.0)).rgb - 0.5, N = normalize(vN + (g + h * 0.8) * vec3(1.1, 0.3, 1.1)), diff, spec; rig(vW, N, V, 10.0, diff, spec);
        vec3 c = vC * (0.8 + 1.1 * h.r + 0.7 * g.g); float under = 0.45 + 0.4 * clamp(1.0 - vP.y / 3.0, 0.0, 1.0);
        gl_FragColor = vec4(max(c, 0.004) * (sunLight() * max(dot(N, SUN), 0.0) * 0.55 + (ambientAt(vW) * (0.7 + 0.3 * N.y) + bounceAt(vW, N)) * under + diff) * 0.3183, 1.0);
      }`,
  });
  return { leaf: leafy(false), round: leafy(true), wood };
}

export interface Grove { root: THREE.Group; /** Call before each picture. */ update(cam: THREE.PerspectiveCamera): void; dispose(): void }
/** Draws plants at the given places. Only after `loadPlants` said yes. */
export function grove(shared: Uniforms, light: string, plants: readonly Plant[], order = 6): Grove {
  const root = new THREE.Group(), junk: { dispose(): void }[] = [], parts: { list: Plant[]; kit: Kit; tiers: { at: THREE.InstancedBufferAttribute; turn: THREE.InstancedBufferAttribute; geo: THREE.InstancedBufferGeometry[]; most: number }[] }[] = [];
  for (const kind of Object.keys(FILES) as PlantKind[]) {
    const kit = kits[kind], list = plants.filter((p) => p.kind === kind); if (!kit || !list.length) continue;
    const mat = materials(shared, light, kit); junk.push(mat.leaf, mat.round, mat.wood);
    parts.push({ list, kit, tiers: TIERS.map(([cap, w], tier) => {
      const most = Math.min(cap, kit.leaves), at = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4), turn = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4); at.setUsage(THREE.DynamicDrawUsage); turn.setUsage(THREE.DynamicDrawUsage);
      const make = (attr: Record<string, THREE.BufferAttribute>, index: THREE.BufferAttribute, m: THREE.Material, count: number) => { const g = new THREE.InstancedBufferGeometry(); for (const k in attr) g.setAttribute(k, attr[k]); g.setIndex(index); g.setDrawRange(0, count); g.setAttribute('iAt', at); g.setAttribute('iTurn', turn); g.instanceCount = 0; const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.renderOrder = order + tier * 0.01; root.add(x); junk.push(g); return g; };
      const geo = [make(kit.leafGeo, kit.leafIndex, tier > 1 ? mat.leaf : mat.round, most * 6)], tree = kit.wood[w]; if (tree?.index.count) geo.push(make(tree.attr, tree.index, mat.wood, tree.index.count));
      return { at, turn, geo, most };
    }) });
  }
  const dir = new THREE.Vector3(); let thin = 1;
  return {
    root,
    update(cam) {
      cam.getWorldDirection(dir); const flat = Math.hypot(dir.x, dir.z), eye = cam.position, half = Math.atan(Math.tan((cam.fov * Math.PI) / 360) * Math.max(1, cam.aspect) * 1.15), all = flat < 0.35, dx = dir.x / (flat || 1), dz = dir.z / (flat || 1), cs = Math.cos(half + 0.12), sn = Math.sin(half + 0.12);
      let total = 0; const far = (p: Plant) => Math.hypot(p.x - eye.x, p.y + p.tall * 0.5 - eye.y, p.z - eye.z);
      for (const { list, kit, tiers } of parts) {
        const n = tiers.map(() => 0);
        // Near ones first: what they hide costs nothing.
        list.sort((a, b) => far(a) - far(b));
        for (let i = 0; i < list.length; i++) {
          const p = list[i], x = p.x - eye.x, z = p.z - eye.z, r = p.tall * 1.2, fwd = x * dx + z * dz, off = Math.abs(x * dz - z * dx);
          if (!all && (fwd < -r || off * cs - fwd * sn > r)) continue;
          const full = leavesAt(kit.leaves, far(p), p.tall), show = Math.max(Math.min(260, full), Math.round(full * thin)); total += full; let t = tiers.length - 1; while (t > 0 && tiers[t].most < show) t--;
          const k = n[t]++; tiers[t].at.setXYZW(k, p.x, p.y, p.z, p.tall / kit.height); tiers[t].turn.setXYZW(k, Math.cos(p.turn), Math.sin(p.turn), p.tint, show);
        }
        tiers.forEach((q, t) => { q.geo.forEach((g) => { g.instanceCount = n[t]; }); q.at.clearUpdateRanges(); q.turn.clearUpdateRanges(); q.at.addUpdateRange(0, n[t] * 4); q.turn.addUpdateRange(0, n[t] * 4); q.at.needsUpdate = q.turn.needsUpdate = n[t] > 0; });
      }
      thin += (Math.min(1, MOST / Math.max(1, total)) - thin) * 0.2;
    },
    dispose() { junk.forEach((x) => x.dispose()); },
  };
}
