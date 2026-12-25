/** People modelled in Blender (tools/people). Two bodies share one kit of hair, clothes and accessories.
 * Any look from the wardrobe is put together from its pieces and posed on the CPU. */
import * as THREE from 'three';
import female from '../assets/people/female.bin?url';
import male from '../assets/people/male.bin?url';
import crowd from '../assets/people/crowd.bin?url';
import type { Look, Slot } from '../core/wardrobe';
import { pose, type PoseName } from './people';

interface Bone { name: string; parent: number; head: number[]; tail: number[] }
interface Level { n: number; pos: Int16Array; nor: Int8Array; col: Uint8Array; srf: Uint8Array; bones: Uint8Array; weights: Uint8Array; index: Uint16Array; regions?: number[] }
interface Piece { slot: string; name: string; hide: string[]; levels: Level[] }
interface Kit { bones: Bone[]; at: Map<string, number>; pieces: Map<string, Piece> }
/** A dressed person at rest: everything needed to bend them into a pose. */
export interface Figure { kit: Kit; look: Look; n: number; pos: Float32Array; nor: Float32Array; bones: Uint8Array; weights: Float32Array; arm: Float32Array }
/** Phase of the stride in radians and how far it swings, 0 to 1. */
export interface Stride { phase: number; amount: number }

const REGIONS = ['head', 'chest', 'belly', 'sleeve', 'fore', 'hips', 'thigh', 'shin', 'foot'];
const kits: Partial<Record<'female' | 'male', Kit>> = {};
let loading: Promise<void> | undefined;

/** Every column is stored on its own, as differences from the point before. */
function reader(b: ArrayBuffer) {
  const size = new DataView(b).getUint32(0, true), raw = new Uint8Array(b);
  let at = 4 + size;
  return {
    head: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, size))) as unknown,
    bytes: <T extends Int8Array | Uint8Array>(out: T, n: number, width: number) => { for (let c = 0; c < width; c++) for (let i = 0, v = 0; i < n; i++) { v = (v + raw[at++]) & 255; out[i * width + c] = v; } return out; },
    words: <T extends Int16Array | Uint16Array>(out: T, n: number, width: number) => { for (let c = 0; c < width; c++) { for (let i = 0, v = 0; i < n; i++) { const z = raw[at + i] | raw[at + n + i] << 8; v = (v + ((z >> 1) ^ -(z & 1))) & 65535; out[i * width + c] = v; } at += 2 * n; } return out; },
  };
}
function read(b: ArrayBuffer): Kit {
  const { head: h, bytes, words } = reader(b), head = h as { bones: Bone[]; pieces: { slot: string; name: string; hide: string[]; levels: { verts: number; index: number; regions?: number[] }[] }[] };
  const pieces = new Map<string, Piece>();
  for (const p of head.pieces) {
    const levels = p.levels.map(({ verts: n, index, regions }): Level => ({ n, regions, pos: words(new Int16Array(n * 3), n, 3), nor: bytes(new Int8Array(n * 3), n, 3), col: bytes(new Uint8Array(n * 3), n, 3), srf: bytes(new Uint8Array(n * 5), n, 5), bones: bytes(new Uint8Array(n * 4), n, 4), weights: bytes(new Uint8Array(n * 4), n, 4), index: words(new Uint16Array(index), index, 1) }));
    pieces.set(p.slot + '/' + p.name, { slot: p.slot, name: p.name, hide: p.hide, levels });
  }
  return { bones: head.bones, at: new Map(head.bones.map((k, i) => [k.name, i])), pieces };
}
interface Silhouette { name: string; sex: 'female' | 'male'; levels: { n: number; pos: Float32Array; nor: Float32Array; code: Uint8Array; bones: Uint8Array; weights: Float32Array; index: Uint16Array }[] }
let figures: Silhouette[] | undefined;
function readCrowd(b: ArrayBuffer): Silhouette[] {
  const { head, bytes, words } = reader(b);
  return (head as { name: string; sex: 'female' | 'male'; levels: { verts: number; index: number }[] }[]).map((f) => ({ name: f.name, sex: f.sex, levels: f.levels.map(({ verts: n, index }) => ({ n, pos: Float32Array.from(words(new Int16Array(n * 3), n, 3), (v) => v / 4000), nor: Float32Array.from(bytes(new Int8Array(n * 3), n, 3), (v) => v / 63), code: bytes(new Uint8Array(n * 2), n, 2), bones: bytes(new Uint8Array(n * 4), n, 4), weights: Float32Array.from(bytes(new Uint8Array(n * 4), n, 4), (v) => v / 255), index: words(new Uint16Array(index), index, 1) })) }));
}
/** Fetched only when somebody can be seen up close. A failed download leaves the simple figures in place. */
export function loadPeople(): Promise<void> {
  const get = async (url: string) => { const r = await fetch(url); if (!r.ok || !r.body) throw Error(r.statusText); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); };
  return loading ??= Promise.all([get(female), get(male), get(crowd).then(readCrowd).catch(() => undefined)]).then(([f, m, c]) => { kits.female = read(f); kits.male = read(m); figures = c; }, () => { loading = undefined; });
}
const isFemale = (l: Look) => l.body === 'slim' || l.body === 'curve';
export const ready = () => !!kits.female && !!kits.male;

/** How each build differs from the two modelled bodies: width and depth of every part, in the resting pose. */
const BUILDS: Record<string, Record<string, [number, number]>> = {
  slim: {},
  curve: { hips: [1.1, 1.13], spine: [1.1, 1.16], chest: [1.06, 1.08], thigh: [1.13, 1.13], upper: [1.14, 1.14], fore: [1.06, 1.06], shin: [1.06, 1.06], neck: [1.05, 1.05], head: [1.02, 1.01] },
  regular: {},
  broad: { hips: [1.03, 1.05], spine: [1.07, 1.08], chest: [1.1, 1.09], upper: [1.17, 1.17], fore: [1.12, 1.12], thigh: [1.06, 1.06], neck: [1.12, 1.1] },
  round: { hips: [1.13, 1.2], spine: [1.17, 1.34], chest: [1.1, 1.16], thigh: [1.13, 1.12], upper: [1.16, 1.16], fore: [1.08, 1.08], shin: [1.07, 1.07], neck: [1.12, 1.1], head: [1.045, 1.02] },
};
const HATS = new Set(['cap', 'bucket']);

/** Tops that hang outside whatever is worn below. */
const LOOSE = new Set(['tee', 'tank', 'cut', 'jersey', 'linen', 'track', 'vest', 'apron', 'crew']), hems = new WeakMap<Piece, number>();
/** Where a shirt ends: the lowest level that most of its rim reaches. */
function hemOf(p: Piece) {
  let y = hems.get(p);
  if (y === undefined) { const l = p.levels[0], all = Array.from({ length: l.n }, (_, i) => l.pos[i * 3 + 1] / 4000).sort((a, b) => a - b); hems.set(p, y = p.name === 'apron' ? 0.9 : all[Math.floor(l.n * 0.03)]); }
  return y;
}
/** Which points of the scalp lie under a hairstyle: painted like it, so that nothing shines through between the locks. */
const scalps = new WeakMap<Piece, Map<Piece, Uint8Array>>();
function scalp(skin: Piece, hair: Piece, lv: number, lip: number) {
  let known = scalps.get(hair); if (!known) scalps.set(hair, known = new Map());
  const key = skin.levels[lv] as unknown as Piece, old = known.get(key); if (old) return old;
  const s = skin.levels[lv], h = hair.levels[0], out = new Uint8Array(s.n), near = (0.014 * 4000) ** 2, top = (lip + 0.134) * 4000, low = (lip - 0.01) * 4000;
  for (let i = 0; i < s.n; i++) {
    const x = s.pos[i * 3], y = s.pos[i * 3 + 1], z = s.pos[i * 3 + 2];
    if (y < low || y < top && z > -80) continue;
    for (let k = 0; k < h.pos.length; k += 3) if ((h.pos[k] - x) ** 2 + (h.pos[k + 1] - y) ** 2 + (h.pos[k + 2] - z) ** 2 < near) { out[i] = 1; break; }
  }
  known.set(key, out);
  return out;
}

export function dressUp(look: Look, fine: boolean) {
  const kit = isFemale(look) ? kits.female : kits.male;
  if (!kit) return;
  const list: Piece[] = [], add = (slot: string, name: string) => { const p = kit.pieces.get(slot + '/' + name); if (p) list.push(p); };
  for (const n of ['skin', 'eyes', 'lashes']) add('skin', n);
  add('brows', 'brows');
  for (const k of ['hair', 'beard', 'top', 'bottom', 'shoes', 'hat', 'eyes', 'bag', 'jewel', 'hand', 'ears', 'glitter'] as const) if (look[k] !== 'none') add(k, look[k]);
  const hidden = new Set(list.flatMap((p) => p.hide)), lv = fine ? 0 : 1;
  let n = 0, tris = 0;
  for (const p of list) { n += p.levels[lv].n; tris += p.levels[lv].index.length; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), bones = new Uint8Array(n * 4), weights = new Float32Array(n * 4), arm = new Float32Array(n), albedo = new Float32Array(n * 3), surface = new Float32Array(n * 3), index = new Uint32Array(tris);
  const c = new THREE.Color(), rgb = (hex: number): [number, number, number] => { c.setHex(hex); return [c.r, c.g, c.b]; };
  const skin = rgb(look.colors.skin), beard = rgb(look.beard === 'none' ? 0 : look.colors.beard), ink = rgb(look.ink === 'none' ? 0 : look.colors.ink);
  const limbs = kit.bones.map((b) => /^(upper|fore|hand|finger|tip)/.test(b.name)), headBone = kit.at.get('head')!, elbow = kit.bones[kit.at.get('fore.L')!].head, wrist = kit.bones[kit.at.get('fore.L')!].tail;
  const face = look.face, F = isFemale(look) ? { lip: 1.54, chin: 1.497, cheek: 0.047 } : { lip: 1.59, chin: 1.542, cheek: 0.052 };
  const wig = look.hair !== 'none' && kit.pieces.get('hair/' + look.hair), roots = wig ? scalp(kit.pieces.get('skin/skin')!, wig, lv, F.lip) : undefined, dye = rgb(look.colors.hair);
  // Whatever is covered gives way: trousers under a loose shirt, boots inside trousers.
  const shirt = LOOSE.has(look.top) ? kit.pieces.get('top/' + look.top) : undefined, hem = shirt ? hemOf(shirt) : 9, long = !['shorts', 'wrap'].includes(look.bottom), ankle = kit.bones[kit.at.get('foot.L')!].head, covered = new Uint8Array(n);
  let at = 0, t = 0;
  for (const p of list) {
    const l = p.levels[lv], k = p.slot === 'brows' ? 'hair' : p.slot as Slot, hue = p.slot === 'skin' ? skin : rgb(p.slot === 'brows' && look.hair === 'none' && look.beard === 'none' ? 0x2a1d17 : look.colors[k]);
    const tuck = p.slot === 'bottom' && hem < 9, sock = p.name === 'boots' && long, isSkin = p.name === 'skin', squash = p.slot === 'hair' && HATS.has(look.hat);
    for (let i = 0; i < l.n; i++) {
      const o = at + i, i3 = i * 3, o3 = o * 3, i4 = i * 4, o4 = o * 4, i5 = i * 5;
      let x = l.pos[i3] / 4000, y = l.pos[i3 + 1] / 4000, z = l.pos[i3 + 2] / 4000, hand = 0;
      const main = l.bones[i4];
      for (let q = 0; q < 4; q++) { bones[o4 + q] = l.bones[i4 + q]; const w = l.weights[i4 + q] / 255; weights[o4 + q] = w; if (limbs[l.bones[i4 + q]]) hand += w; }
      arm[o] = hand;
      if (main === headBone) {
        // Faces: a stronger or a softer jaw. Everything worn on the head follows the same field.
        const cheek = z > 0.0 ? Math.exp(-(((Math.abs(x) - F.cheek) / 0.022) ** 2) - ((y - F.lip) / 0.028) ** 2) : 0, chin = z > 0.05 ? Math.exp(-((x / 0.02) ** 2) - ((y - F.chin) / 0.016) ** 2) : 0, sx = Math.sign(x);
        if (face === 'angular') { x -= sx * 0.0035 * cheek; y -= 0.003 * chin; z += 0.002 * chin; }
        else if (face === 'soft') { x += sx * 0.005 * cheek; z += 0.002 * cheek; y += 0.002 * chin; }
        else if (face === 'mature') { x += sx * 0.003 * cheek; y -= 0.003 * cheek; }
        if (squash && p.name !== 'cap') { const flat = Math.max(0, y - (F.lip + 0.12)); y -= flat * 0.35; }
      }
      // How far under its cover, in metres: first it moves in a little, further up it is not drawn at all.
      const under = tuck && (look.top !== 'linen' || z < -0.02) ? y - hem : sock ? y - 0.115 : 0;
      if (under > 0) {
        const cx = sock ? Math.sign(x) * ankle[0] : 0, cz = sock ? ankle[2] : 0, d = Math.hypot(x - cx, z - cz), k = 1 - 0.012 * Math.min(1, under / 0.03) / Math.max(d, 0.03);
        x = cx + (x - cx) * k; z = cz + (z - cz) * k;
        if (under > 0.045) covered[o] = 1;
      }
      pos[o3] = x; pos[o3 + 1] = y; pos[o3 + 2] = z; nor[o3] = l.nor[i3] / 63; nor[o3 + 1] = l.nor[i3 + 1] / 63; nor[o3 + 2] = l.nor[i3 + 2] / 63;
      if (Math.abs(nor[o3]) + Math.abs(nor[o3 + 1]) + Math.abs(nor[o3 + 2]) < 0.2) nor[o3 + 2] = 1; // folded slivers would spark in the light
      const tinted = l.srf[i5 + 3] > 0, ao = 0.3 + 0.7 * l.srf[i5 + 2] / 63;
      let mask = 0, over = beard;
      if (isSkin) {
        const m = l.srf[i5 + 4] / 127;
        if (hand > 0.5) {
          over = ink;
          if (look.ink === 'sleeve') mask = m;
          else if (look.ink === 'bands') { const u = ((Math.abs(x) - elbow[0]) * (wrist[0] - elbow[0]) + (y - elbow[1]) * (wrist[1] - elbow[1]) + (z - elbow[2]) * (wrist[2] - elbow[2])) / ((wrist[0] - elbow[0]) ** 2 + (wrist[1] - elbow[1]) ** 2 + (wrist[2] - elbow[2]) ** 2); mask = (u > 0.18 && u < 0.3) || (u > 0.36 && u < 0.41) || (u > -0.5 && u < -0.36) ? 0.82 : 0; }
        } else if (look.beard !== 'none' && look.beard !== 'moustache') mask = m * (beard[1] > skin[1] ? 0.45 : 1); // pale stubble hardly shows
      }
      for (let q = 0; q < 3; q++) {
        const v = (l.col[i3 + q] / 127) ** 2, base = tinted ? Math.min(0.92, v * 3 * hue[q]) : v;
        albedo[o3 + q] = (base * (1 - mask) + over[q] * 0.7 * mask) * ao;
        if (isSkin && roots?.[i]) albedo[o3 + q] = dye[q] * 0.55;
      }
      surface[o3] = l.srf[i5] / 127; surface[o3 + 1] = l.srf[i5 + 1] / 127;
    }
    let from = 0;
    const runs = l.regions ?? [l.index.length];
    runs.forEach((len, r) => { if (!l.regions || !hidden.has(REGIONS[r])) for (let i = from; i < from + len; i += 3) { const a = l.index[i] + at, b = l.index[i + 1] + at, c = l.index[i + 2] + at; if (!(covered[a] && covered[b] && covered[c])) { index[t++] = a; index[t++] = b; index[t++] = c; } } from += len; });
    at += l.n;
  }
  const g = new THREE.BufferGeometry(), figure: Figure = { kit, look, n, pos, nor, bones, weights, arm };
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aAlbedo', new THREE.BufferAttribute(albedo, 3)); g.setAttribute('color', g.getAttribute('aAlbedo')); g.setAttribute('aSurface', new THREE.BufferAttribute(surface, 3)); g.setAttribute('aInfo', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  if (look.hand === 'phone') info(g, list, lv);
  g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(index.subarray(0, t)) : index.slice(0, t), 1));
  g.userData.figure = figure;
  return g;
}

/** The lit screen of a phone. */
function info(g: THREE.BufferGeometry, list: Piece[], lv: number) {
  const a = g.getAttribute('aInfo').array as Float32Array;
  let at = 0;
  for (const p of list) { const l = p.levels[lv]; if (p.slot === 'hand') for (let i = 0; i < l.n; i++) if (!l.srf[i * 5 + 3]) a[(at + i) * 2] = 4; at += l.n; }
}

const V = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const q = (axis: THREE.Vector3, a: number) => new THREE.Quaternion().setFromAxisAngle(axis, a);

/** What a body is doing right now. Lengths in metres, angles in radians. */
export interface Motion extends Stride {
  /** Raised arms: 0 = hanging, 1 = as the pose says. */
  up: number;
  /** Hips down, with the feet planted and the knees taking the weight. */
  drop: number;
  /** Hips to the side, onto one leg. */
  shift: number;
  /** Off the ground. */
  rise: number;
  lean: number; nod: number; twist: number;
  /** Head turned to one side. */
  look: number;
  /** Elbow bend and swing of hanging arms. */
  loose: number; swing: number;
  /** How far each free forearm is lifted to make a point, radians, and how far that hand opens outwards. */
  left: number; right: number; open: number;
  /** Raised arms moving with the beat. */
  pump: number;
}
export const still = (): Motion => ({ phase: 0, amount: 0, up: 1, drop: 0, shift: 0, rise: 0, lean: 0, nod: 0, twist: 0, look: 0, loose: 0.1, swing: 0, left: 0, right: 0, open: 0, pump: 0 });

interface Arms { upper: THREE.Quaternion; fore: THREE.Quaternion; hand: THREE.Quaternion; curl: number }
interface Side { s: number; upper: number; fore: number; hand: number; finger: number; tip: number; thigh: number; shin: number; foot: number; across: THREE.Vector3; hang: THREE.Quaternion; raised?: Arms; grip: boolean; held: THREE.Vector3 }
/** Everything about a posed person that does not change from frame to frame. */
export interface Actor { kit: Kit; sides: Side[]; shape: (THREE.Matrix4 | null)[]; leg: number; hips: number; spine: number; chest: number; neck: number; head: number; heads: THREE.Vector3[]; dj: boolean }

export function actor(kit: Kit, look: Pick<Look, 'body' | 'hand'>, name: PoseName): Actor {
  const { bones, at: names } = kit, at = (n: string) => names.get(n)!, dir = (i: number) => V(bones[i].tail).sub(V(bones[i].head)).normalize();
  const held = look.hand !== 'none', aloft = look.hand === 'phone' || look.hand === 'flag', arms = pose(name).arms;
  const sides = [1, -1].map((s): Side => {
    const side = s > 0 ? '.L' : '.R', i = { upper: at('upper' + side), fore: at('fore' + side), hand: at('hand' + side), finger: at('finger' + side), tip: at('tip' + side), thigh: at('thigh' + side), shin: at('shin' + side), foot: at('foot' + side) };
    // Things are held in the right hand. One raised arm is that one only if it makes sense to hold them up.
    const both = pose(name).armSide === 2 || name === 'dj', from = arms.find((a) => a.side === (both || !aloft ? s : -s)), grip = held && s < 0;
    const lifted = name === 'dj' || !!from && from.hand[1] > 1.4 && (!grip || aloft);
    const d = dir(i.hand), inward = new THREE.Vector3(-s, 0, 0).addScaledVector(d, s * d.x).normalize(), thumb = d.clone().cross(inward).normalize(); if (thumb.z < 0) thumb.negate();
    let raised: Arms | undefined;
    if (lifted && from) {
      // These arms have their own lengths: bend from their own elbow towards where the hand should be.
      const flip = from.side === s ? 1 : -1, sh = V(bones[i.upper].head), elbow = V(from.elbow), to = V(from.hand); elbow.x *= flip; to.x *= flip;
      if (name === 'dj') to.y += 0.12;
      const upper = new THREE.Quaternion().setFromUnitVectors(dir(i.upper), elbow.sub(sh).normalize()), el = V(bones[i.upper].tail).sub(sh).applyQuaternion(upper).add(sh), aim = to.sub(el).normalize();
      const fore = new THREE.Quaternion().setFromUnitVectors(dir(i.fore).applyQuaternion(upper), aim).multiply(upper), hand = fore.clone();
      let curl = grip ? 1.15 : 0.3;
      if (name === 'dj') { hand.setFromUnitVectors(d.clone().applyQuaternion(fore), new THREE.Vector3(-s * 0.12, -0.16, 1).normalize()).multiply(fore).premultiply(q(Z, s * 1.25)); fore.premultiply(q(aim, s * 0.5)); curl = 0.5; }
      else if (grip) hand.premultiply(new THREE.Quaternion().setFromUnitVectors(thumb.clone().applyQuaternion(fore), Y));
      raised = { upper, fore, hand, curl };
    }
    return { s, ...i, across: d.clone().cross(new THREE.Vector3(-s, 0, 0)).normalize(), hang: q(Z, -s * 0.27), raised, grip, held: thumb };
  });
  const build = BUILDS[look.body] ?? {};
  const shape = bones.map((b) => {
    const wide = build[b.name.split('.')[0]]; if (!wide) return null;
    const h = V(b.head), a = V(b.tail).sub(h).normalize(), limb = b.name.includes('.'), grow = new THREE.Matrix4(), s = wide[0] - 1;
    if (limb) grow.set(1 + s * (1 - a.x * a.x), -s * a.x * a.y, -s * a.x * a.z, 0, -s * a.x * a.y, 1 + s * (1 - a.y * a.y), -s * a.y * a.z, 0, -s * a.x * a.z, -s * a.y * a.z, 1 + s * (1 - a.z * a.z), 0, 0, 0, 0, 1);
    else grow.makeScale(wide[0], 1, wide[1]);
    const rest = limb ? h : new THREE.Vector3(0, 0, h.z);
    return new THREE.Matrix4().makeTranslation(rest).multiply(grow).multiply(new THREE.Matrix4().makeTranslation(rest.clone().negate()));
  });
  const thigh = bones[at('thigh.L')], shin = bones[at('shin.L')];
  return { kit, sides, shape, leg: V(thigh.head).distanceTo(V(thigh.tail)) + V(shin.head).distanceTo(V(shin.tail)), hips: at('hips'), spine: at('spine'), chest: at('chest'), neck: at('neck'), head: at('head'), heads: bones.map((b) => V(b.head)), dj: name === 'dj' };
}

const turn = Array.from({ length: 32 }, () => new THREE.Quaternion()), rigid = Array.from({ length: 32 }, () => new THREE.Matrix4()), hold = new THREE.Vector3(), tmp = new THREE.Vector3(), mat = new THREE.Matrix4(), A = new THREE.Quaternion(), B = new THREE.Quaternion(), C = new THREE.Quaternion();
/** Writes one matrix for each bone, taking the resting body into the motion. */
export function solve(a: Actor, m: Motion, out: Float32Array) {
  const { kit, sides } = a, k = m.amount, bend = Math.acos(Math.max(0.6, 1 - m.drop / a.leg)), roll = -m.shift / a.leg;
  const sinP = Math.sin(m.phase);
  turn[a.hips].setFromAxisAngle(Y, m.twist * 0.5).multiply(A.setFromAxisAngle(Z, m.shift * 0.9));
  turn[a.spine].setFromAxisAngle(Y, m.twist + 0.07 * k * sinP).multiply(A.setFromAxisAngle(X, m.lean)).multiply(A.setFromAxisAngle(Z, m.shift * 0.4));
  turn[a.chest].setFromAxisAngle(Y, m.twist * 1.6 + 0.07 * k * sinP).multiply(A.setFromAxisAngle(X, m.lean * 1.5)).multiply(A.setFromAxisAngle(Z, -m.shift * 0.9));
  turn[a.neck].setFromAxisAngle(X, m.lean * 0.8 + m.nod * 0.5).multiply(A.setFromAxisAngle(Z, -m.shift * 0.5));
  turn[a.head].setFromAxisAngle(X, m.lean * 0.4 + m.nod).multiply(A.setFromAxisAngle(Z, m.shift * 0.8));
  if (m.look) { turn[a.neck].premultiply(A.setFromAxisAngle(Y, m.look * 0.45)); turn[a.head].premultiply(A.setFromAxisAngle(Y, m.look)); }
  for (const f of sides) {
    const swing = sinP * f.s * k, up = turn[f.upper], fore = turn[f.fore], hand = turn[f.hand];
    let curl = 0.55 + 0.2 * k;
    if (f.grip) { up.setFromAxisAngle(X, 0.12 + 0.2 * swing + m.swing * 0.4 * f.s).multiply(f.hang); fore.setFromAxisAngle(X, -1.25 - 0.25 * m.loose).multiply(up); curl = 1.15; }
    else { const say = f.s > 0 ? m.left : m.right; up.setFromAxisAngle(X, 0.42 * swing + m.swing * f.s + m.loose * 0.12 - say * 0.22).multiply(f.hang); fore.setFromAxisAngle(Y, f.s * m.open * Math.min(1, say)).multiply(A.setFromAxisAngle(X, -m.loose - 0.13 * k - 0.22 * Math.max(0, -swing) - say)).multiply(up).multiply(A.setFromAxisAngle(Z, -f.s * (0.06 + 0.25 * m.loose))); }
    // Hanging hands turn their backs outwards, thumbs to the front.
    if (!f.grip) fore.multiply(A.setFromAxisAngle(Y, -f.s * 0.3));
    hand.copy(fore); if (!f.grip) hand.multiply(A.setFromAxisAngle(Y, -f.s * 0.55));
    if (f.grip) hand.premultiply(A.setFromUnitVectors(tmp.copy(f.held).applyQuaternion(fore), Y));
    if (f.raised) {
      const r = f.raised, u = m.up; B.setFromAxisAngle(X, m.pump); C.setFromAxisAngle(X, m.pump * 2.1);
      up.slerp(A.multiplyQuaternions(B, r.upper), u); fore.slerp(A.multiplyQuaternions(C, r.fore), u); hand.slerp(A.multiplyQuaternions(f.grip ? B.identity() : C, r.hand), u); curl += (r.curl - curl) * u;
    }
    if (!a.dj) { up.premultiply(turn[a.chest]); fore.premultiply(turn[a.chest]); hand.premultiply(turn[a.chest]); }
    turn[f.finger].copy(hand).multiply(A.setFromAxisAngle(f.across, curl)); turn[f.tip].copy(hand).multiply(A.setFromAxisAngle(f.across, curl * 2.1));
    const leg = -0.46 * swing, step = k * 0.75 * Math.max(0, Math.sin(m.phase + (f.s > 0 ? Math.PI - 0.9 : -0.9)));
    turn[f.thigh].setFromAxisAngle(Z, roll).multiply(A.setFromAxisAngle(X, leg - bend)); turn[f.shin].setFromAxisAngle(Z, roll).multiply(A.setFromAxisAngle(X, leg + step + bend)); turn[f.foot].setFromAxisAngle(X, (leg + step) * 0.45 + Math.min(0.5, m.rise * 2.2));
  }
  for (let i = 0; i < kit.bones.length; i++) {
    const parent = kit.bones[i].parent;
    hold.copy(a.heads[i]);
    if (parent >= 0) hold.applyMatrix4(rigid[parent]); else { hold.x += m.shift; hold.y += m.rise - m.drop - a.leg * (1 - Math.cos(0.46 * k * sinP)); }
    rigid[i].makeRotationFromQuaternion(turn[i]).setPosition(hold.sub(tmp.copy(a.heads[i]).applyQuaternion(turn[i])));
    const g = a.shape[i];
    (g ? mat.multiplyMatrices(rigid[i], g) : rigid[i]).toArray(out, i * 16);
  }
  return out;
}

function skin(f: Pick<Figure, 'n' | 'pos' | 'nor' | 'bones' | 'weights'>, e: Float32Array, out: Float32Array, no: Float32Array) {
  const { pos, nor, bones, weights } = f;
  for (let i = 0; i < f.n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], a = nor[i * 3], b = nor[i * 3 + 1], c = nor[i * 3 + 2];
    let px = 0, py = 0, pz = 0, A = 0, B = 0, C = 0;
    for (let k = i * 4; k < i * 4 + 4; k++) {
      const w = weights[k]; if (!w) break; const j = bones[k] * 16;
      px += w * (e[j] * x + e[j + 4] * y + e[j + 8] * z + e[j + 12]); py += w * (e[j + 1] * x + e[j + 5] * y + e[j + 9] * z + e[j + 13]); pz += w * (e[j + 2] * x + e[j + 6] * y + e[j + 10] * z + e[j + 14]);
      A += w * (e[j] * a + e[j + 4] * b + e[j + 8] * c); B += w * (e[j + 1] * a + e[j + 5] * b + e[j + 9] * c); C += w * (e[j + 2] * a + e[j + 6] * b + e[j + 10] * c);
    }
    const d = 1 / (Math.sqrt(A * A + B * B + C * C) || 1);
    out[i * 3] = px; out[i * 3 + 1] = py; out[i * 3 + 2] = pz; no[i * 3] = A * d; no[i * 3 + 1] = B * d; no[i * 3 + 2] = C * d;
  }
}
/** The crowd's shader swings raised arms with the beat. */
function lifted(name: PoseName, n: number, arm: Float32Array, p: Float32Array, info: Float32Array) {
  if (pose(name).armSide) for (let i = 0; i < n; i++) if (arm[i] > 0.3) info[i * 2 + 1] = Math.min(1, Math.max(0, (p[i * 3 + 1] - 1.4) / 0.46));
}
const matrices = new Float32Array(32 * 16), plain = (stride?: Stride) => Object.assign(still(), stride);
/** Bends a geometry made by person() into another pose. */
export function bend(g: THREE.BufferGeometry, name: PoseName, stride?: Stride) {
  const f = g.userData.figure as Figure, a = (g.userData[name] ??= actor(f.kit, f.look, name)) as Actor;
  skin(f, solve(a, plain(stride), matrices), g.getAttribute('position').array as Float32Array, g.getAttribute('normal').array as Float32Array);
  g.getAttribute('position').needsUpdate = g.getAttribute('normal').needsUpdate = true;
}
/** Standing still, but alive: weight on one leg, then the other, and a slow breath. */
export function breathe(g: THREE.BufferGeometry, name: PoseName, time: number) {
  const f = g.userData.figure as Figure, a = (g.userData[name] ??= actor(f.kit, f.look, name)) as Actor, m = still(), slow = Math.sin(time * 0.55);
  m.shift = 0.016 * slow; m.drop = 0.004 + 0.002 * Math.sin(time * 1.7); m.lean = 0.008 * Math.sin(time * 1.7); m.twist = 0.03 * Math.sin(time * 0.37); m.nod = 0.03 + 0.02 * Math.sin(time * 0.8); m.loose = 0.14 + 0.02 * slow;
  skin(f, solve(a, m, matrices), g.getAttribute('position').array as Float32Array, g.getAttribute('normal').array as Float32Array);
  g.getAttribute('position').needsUpdate = g.getAttribute('normal').needsUpdate = true;
}
export function person(look: Look, name: PoseName, fine: boolean, stride?: Stride) {
  const g = dressUp(look, fine);
  if (!g) return;
  bend(g, name, stride);
  g.computeBoundingSphere();
  return g;
}
/** Somebody in the crowd within arm's reach: the resting body, to be moved by its bones on the graphics card. */
export function guest(look: Look, name: PoseName, fine = false) {
  const g = dressUp(look, fine);
  if (!g) return;
  const f = g.userData.figure as Figure;
  g.setAttribute('position', new THREE.BufferAttribute(f.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(f.nor, 3));
  g.setAttribute('aBone', new THREE.BufferAttribute(f.bones, 4)); g.setAttribute('aWeight', new THREE.BufferAttribute(f.weights, 4));
  return { geometry: g, actor: actor(f.kit, look, name), matrices: new Float32Array(BONES * 16) };
}
export const BONES = 23;

/** Whether the figures further back have arrived too. */
export const distant = () => !!figures && ready();
/** The figures further back: one for each pose of the crowd, at three levels of detail. */
export function silhouettes(poses: readonly PoseName[]) {
  if (!ready() || !figures) return;
  return poses.map((name) => {
    const f = figures!.find((x) => x.name === name)!, kit = kits[f.sex]!, limb = kit.bones.map((b) => /^(upper|fore|hand|finger|tip)/.test(b.name));
    const e = solve(actor(kit, { body: 'regular', hand: name === 'phone' ? 'phone' : 'none' }, name), still(), matrices);
    return f.levels.map((l) => {
      const g = new THREE.BufferGeometry(), p = new Float32Array(l.n * 3), n = new Float32Array(l.n * 3), info = new Float32Array(l.n * 2), arm = new Float32Array(l.n);
      skin(l, e, p, n);
      for (let i = 0; i < l.n; i++) { info[i * 2] = l.code[i * 2] + l.code[i * 2 + 1] / 127 * 0.9; for (let k = i * 4; k < i * 4 + 4; k++) if (limb[l.bones[k]]) arm[i] += l.weights[k]; }
      lifted(name, l.n, arm, p, info);
      g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('aInfo', new THREE.BufferAttribute(info, 2)); g.setIndex(new THREE.BufferAttribute(l.index, 1));
      return g;
    });
  });
}
