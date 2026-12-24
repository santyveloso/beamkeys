import { person } from './model';
import * as THREE from 'three';
import type { Look } from '../core/wardrobe';
import { pose, type PoseName } from './people';

type P = [number, number, number];
type Ring = [y: number, rx: number, rz: number, z?: number, x?: number];
const tau = 2 * Math.PI;
const charcoal = 0x1d1b20, ivory = 0xebe4d9, silver = 0xabb4bb;

/** Build a single indexed mesh. Clothes replace covered skin. All sleeves and props
 * use the same shoulder, elbow and wrist anchors as the distant silhouettes. */
export function character(l: Look, name: PoseName = 'idle', fine = true) {
  const model = person(l, name, fine);
  if (model) return model;
  const pos: number[] = [], indices: number[] = [], colors: number[] = [], info: number[] = [], surfaces: number[] = [];
  const rgb = new THREE.Color();
  let raised = false, phone = false;
  const N = fine ? 20 : 12;
  function vertex(x: number, y: number, z: number, c: number) {
    pos.push(x, y, z);
    rgb.setHex(c);
    colors.push(rgb.r, rgb.g, rgb.b);
    info.push(phone ? 4 : 0, raised ? Math.min(1, Math.max(0, (y - 1.4) / .46)) : 0);
    const metal = c === silver || c === 0xd6dce0 || c === 0xe1b15a;
    surfaces.push(metal ? .29 : .76, metal ? .68 : 0, 0);
  }
  function strip(n: number) {
    const start = pos.length / 3 - 2 * n;
    for (let i = 0; i < n; i++) {
      const a = start + i, b = start + (i + 1) % n;
      indices.push(a, b, a + n, b, b + n, a + n);
    }
  }
  function loft(c: number, rings: Ring[], n = N) {
    rings.forEach(([y, w, d, z = 0, x = 0], j) => {
      for (let i = 0; i < n; i++) {
        const a = i * tau / n;
        vertex(x + w * Math.sin(a), y, z + d * Math.cos(a), c);
      }
      if (j) strip(n);
    });
  }
  function oval(c: number, x: number, y: number, z: number, w: number, h: number, d: number, n = fine ? 16 : 8) {
    const m = Math.ceil(n / 2);
    for (let j = 0; j <= m; j++) {
      const a = Math.PI * (j / m - .5), r = Math.cos(a);
      for (let i = 0; i < n; i++) {
        const b = i * tau / n;
        vertex(x + w * r * Math.sin(b), y + h * Math.sin(a), z + d * r * Math.cos(b), c);
      }
      if (j) strip(n);
    }
  }
  function rod(c: number, a: P, b: P, w: number, end = w, n = fine ? 14 : 7) {
    const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const u = new THREE.Vector3(1, 0, 0);
    if (Math.abs(dir.x) > .95) u.set(0, 0, 1);
    const v = u.clone().cross(dir).normalize();
    u.crossVectors(dir, v);
    for (const [p, r] of [[a, w], [b, end]] as const) {
      for (let i = 0; i < n; i++) {
        const s = Math.sin(i * tau / n) * r, t = Math.cos(i * tau / n) * r;
        vertex(p[0] + s * u.x + t * v.x, p[1] + s * u.y + t * v.y, p[2] + s * u.z + t * v.z, c);
      }
    }
    strip(n);
    const start = pos.length / 3 - 2 * n;
    for (let i = 1; i < n - 1; i++) indices.push(start, start + i + 1, start + i, start + n, start + n + i, start + n + i + 1);
  }
  function line(c: number, w: number, ...points: P[]) {
    for (let i = 1; i < points.length; i++) rod(c, points[i - 1], points[i], w, w, 5);
  }
  const { skin, top, bottom, shoes, hair, beard, hat, eyes, bag, jewel, ears, hand, ink, glitter } = l.colors;
  const round = l.body === 'round', curve = l.body === 'curve', slim = l.body === 'slim';
  const chest = round ? .239 : l.body === 'broad' ? .244 : slim ? .168 : curve ? .205 : .195;
  const waist = round ? .235 : curve ? .156 : slim ? .135 : .171, hip = curve ? .229 : round ? .222 : slim ? .159 : .185;
  const depth = round ? .174 : curve ? .149 : slim ? .104 : .125, belly = round ? .19 : depth * .89;
  const jacket = ['racer', 'track'].includes(l.top), sleeveless = ['cut', 'tank', 'leather', 'mesh'].includes(l.top);
  const loose = ['tee', 'jersey', 'linen', 'cut'].includes(l.top);
  const hem = l.top === 'racer' ? 1.115 : loose ? .91 : 1.00;
  const short = l.bottom === 'shorts' || l.bottom === 'wrap', boot = l.shoes === 'boots';
  const collar = l.top === 'tank' ? .095 : .068;
  // From sole to hip. Both halves share the same fitted waistband.
  for (const s of [-1, 1]) {
    const x = s * hip * .53, foot = x + s * .028, r = hip * .51;
    const cuff = l.bottom === 'jog' ? .052 : l.bottom === 'cargo' ? .085 : .073;
    loft(short ? skin : bottom, [
      [.064, .045, .055, -.01, foot],
      [.12, short ? .04 : cuff, .07, -.01, foot],
      [.16, short ? .04 : cuff + .01, .074, 0, foot],
      [.33, short ? .061 : .079, .078, -.01, foot],
      [.51, .068, .078, .018, x],
      [.67, r, .095, 0, x],
    ], N / 2);
    if (l.bottom !== 'wrap') {
      loft(bottom, [
        [short ? .55 : .49, short ? .097 : .069, short ? .106 : .079, .018, x],
        [.63, r + .008, .108, 0, x],
        [.83, r + .009, .11, 0, x],
        [.915, r, .107, 0, x],
        [.97, r * .89, .08, 0, x],
      ], N / 2);
    }
    if (l.bottom === 'cargo') {
      const px = x + s * (r - .006);
      loft(bottom, [[.611, 0, 0, 0, px], [.615, .025, .072, 0, px], [.732, .026, .076, 0, px], [.738, 0, 0, 0, px]], 8);
      loft(bottom, [[.711, .03, .079, 0, px], [.742, .028, .08, 0, px], [.743, 0, 0, 0, px]], 8);
    }
    if (l.bottom === 'jog') line(ivory, .008, [foot + s * .055, .13, 0], [x + s * .069, .5, .018], [x + s * r, .87, 0]);
    const sole = l.shoes === 'runner' ? ivory : charcoal;
    loft(sole, [[.003, 0, 0, .046, foot], [.005, .064, .136, .046, foot], [boot ? .049 : .031, .064, .136, .046, foot], [
      .033,
      0,
      0,
      .046,
      foot,
    ]], 10);
    if (l.shoes === 'slides') {
      oval(skin, foot, .052, .054, .056, .043, .115);
      oval(shoes, foot, .076, .084, .061, .027, .049);
    } else {
      loft(shoes, [[.029, .064, .134, .046, foot], [.065, .062, .131, .046, foot], [.095, .055, .092, .01, foot], [
        boot ? .21 : .12,
        .056,
        .067,
        0,
        foot,
      ], [boot ? .211 : .123, 0, 0, 0, foot]], 10);
      if (fine && l.shoes !== 'loafer') {
        for (let j = 0; j < 3; j++) {
          line(sole, .003, [foot - .025, .1 - j * .007, .08 + j * .012], [foot + .025, .1 - j * .007, .08 + j * .012]);
        }
      }
    }
  }
  loft(bottom, [[.85, .14, .037], [.872, hip * .94, .095], [.911, hip + .007, .13], [.99, hip * .97, Math.max(belly, .127)], [
    1.045,
    waist,
    belly,
  ], [1.05, 0, 0]]);
  if (l.bottom === 'wrap') loft(bottom, [[.5, hip + .05, .17], [.9, hip + .017, .147], [1.03, waist + .01, belly + .01]]);
  if (hem > 1.05) loft(skin, [[1.04, waist, belly], [1.13, waist, belly]]);
  if (l.bottom !== 'wrap' && hem > 1.04) {
    loft(charcoal, [[1.002, hip * .98, Math.max(belly, .13) + .002], [1.034, waist + .008, belly + .009]]);
    oval(silver, 0, 1.02, Math.max(belly, .13) + .002, .027, .014, .006);
  }
  const hemW = Math.max(waist, hem < 1.04 ? hip : waist) + (loose ? .018 : .007);
  const wd = waist + (loose ? .032 : .005), hd = Math.max(belly, .13) + (loose ? .016 : .006);
  const torso: Ring[] = [
    [hem, 0, 0],
    [hem, hemW, hd],
    [hem + .024, hemW + .004, hd + .002],
    [1.16, wd, belly + .01],
    [1.31, chest, depth, .008],
    [1.396, chest + .009, .10],
    [1.443, chest * .83, .08, -.01],
    [1.472, collar, .068],
    [1.469, 0, 0],
  ];
  loft(top, torso);
  loft(skin, [[1.427, .069, .065], [1.515, .056, .06], [1.59, .064, .068]]);
  if (jacket) {
    for (let i = 2; i < torso.length - 2; i++) {
      const [y, , d, z = 0] = torso[i - 1], [ny, , nd, nz = 0] = torso[i];
      line(silver, .0035, [0, y, z + d + .002], [0, ny, nd + nz + .002]);
    }
    oval(silver, 0, 1.404, .104, .007, .015, .006);
  }
  if (l.top === 'linen') {
    // A ribbed undershirt showing through the open front.
    loft(ivory, torso.slice(1, 8).map(([y, , d, z = 0]) => [y, .068, .015, z + d - .005] as Ring), 8);
  }
  if (l.top === 'vest') {
    const w = .012;
    for (const s of [-1, 1]) {
      line(
        l.top === 'vest' ? silver : ivory,
        w,
        [s * .1, hem + .02, hd],
        [s * .1, 1.16, belly + .01],
        [s * .1, 1.31, depth + .008],
        [s * .1, 1.438, .079],
      );
    }
  }
  if (l.top === 'leather' || l.top === 'racer' || l.top === 'mesh') {
    for (const s of [-1, 1]) {
      const c = jacket ? ivory : silver;
      line(c, jacket ? .014 : .009, [s * chest * .87, 1.425, .065], [s * chest * .64, 1.346, depth * .78 + .01], [
        s * .013,
        1.272,
        (belly + depth) * .5 + .011,
      ]);
      if (l.top === 'mesh' && fine) {
        for (let j = 0; j < 6; j++) line(0x575258, .002, [0, 1.18 + .032 * j, .135], [s * .121, 1.23 + .03 * j, .096]);
      }
    }
  }
  if (l.top === 'cut' || l.top === 'jersey') {
    for (let j = 0; j < 3; j++) {
      const path: P[] = [];
      for (let i = -8; i <= 8; i++) {
        const t = i / 10;
        path.push([t * chest, 1.25 + j * .046 + .032 * Math.sin(7 * t + j), -depth * Math.sqrt(1 - t * t)]);
      }
      line(ivory, .007, ...path);
    }
  }
  if (l.top === 'jersey') {
    for (const s of [-1, 1]) {
      line(ivory, .011, [s * .081, 1.45, .065], [0, 1.391, .109]);
      line(ivory, .008, [s * .085, 1.45, .055], [s * chest, 1.452, 0]);
    }
  }
  if (l.top === 'apron') loft(0x393335, [[.65, hip + .04, .155], [1.04, hemW + .02, hd + .02]]);
  if (l.top === 'tank') { for (const s of [-1, 1]) oval(skin, s * chest * .93, 1.397, 0, .074, .071, .091); }

  for (const { side: s, elbow: b, hand: h } of pose(name).arms) {
    const a: P = [s * (chest + .012), 1.395, 0];
    const up = b[1] > 1.4;
    if (!up) {
      b[0] = s * Math.max(Math.abs(b[0]), wd + .073);
      h[0] = s * Math.max(Math.abs(h[0]), hemW + .065);
    }
    raised = up;
    const along = (x: P, y: P, t: number): P => [x[0] + t * (y[0] - x[0]), x[1] + t * (y[1] - x[1]), x[2] + t * (y[2] - x[2])];
    const rad = round || l.body === 'broad' ? .075 : slim ? .052 : .061;
    const shirt = sleeveless ? skin : top, fore = jacket ? top : skin;
    const relaxed = !up && name !== 'dj';
    if (relaxed) {
      // Tailor the relaxed sleeve around its shoulder instead of stacking capped tubes.
      const mid = along(a, b, .63), width = rad + (sleeveless ? 0 : .012);
      const upper: Ring[] = [
        [mid[1], width, width, mid[2], mid[0]],
        [1.32, width + .003, width + .004, -.009, a[0] + s * .012],
        [1.391, width + .006, width + .006, 0, a[0]],
        [1.435, width * .87, width * .88, 0, a[0] - s * .013],
        [1.456, width * .5, width * .58, 0, a[0] - s * .026],
        [1.458, 0, 0, 0, a[0] - s * .036],
      ];
      const elbow = jacket ? .061 : .046;
      const arm: Ring[] = [
        [h[1], jacket ? .046 : .029, jacket ? .046 : .031, h[2], h[0]],
        [h[1] + .06, jacket ? .052 : .036, jacket ? .051 : .038, h[2] - .035, h[0]],
        [1.068, elbow + .003, elbow + .005, .002, b[0]],
        [b[1], elbow, elbow, b[2], b[0]],
      ];
      // Use the same elliptical cross sections for the ink so it follows the forearm.
      if (!jacket && ink && (s === 1 || l.ink === 'sleeve')) {
        const band = (lo: Ring, hi: Ring, t: number, width: number) => {
          const at = (u: number) => lo.map((v, i) => v! + u * (hi[i]! - v!) + (i === 1 || i === 2 ? .001 : 0)) as Ring;
          loft(ink, [at(t), at(t + width)], N);
        };
        band(arm[1], arm[2], .12, .13);
        band(arm[1], arm[2], .32, .08);
        if (l.ink === 'sleeve') {
          band(arm[1], arm[2], .52, .38);
          band(arm[2], arm[3], .1, .2);
          if (sleeveless) {
            band(upper[0], upper[1], .04, .22);
            band(upper[0], upper[1], .31, .07);
            band(upper[0], upper[1], .44, .37);
          }
        }
      }
      if (sleeveless || jacket) loft(shirt, [...arm, ...upper], N);
      else {
        loft(skin, [...arm, [mid[1] + .012, rad, rad, mid[2], mid[0]]], N);
        loft(top, [[mid[1], 0, 0, mid[2], mid[0]], ...upper], N);
      }
    } else {
      oval(shirt, ...a, rad + .012, rad + .009, rad + .013);
      const mid = along(a, b, .63);
      if (!sleeveless && !jacket) {
        rod(top, a, mid, rad + .012, rad + .009);
        rod(skin, mid, b, rad, .046);
      } else rod(shirt, a, b, rad, jacket ? .062 : .046);
      oval(fore, ...b, jacket ? .063 : .047, jacket ? .063 : .047, jacket ? .063 : .047);
      rod(fore, b, h, jacket ? .062 : .046, jacket ? .045 : .03);
    }
    if (jacket) line(ivory, .009, [a[0] + s * rad, a[1], a[2]], [b[0] + s * .056, b[1], b[2]], [h[0] + s * .042, h[1], h[2]]);
    if (!relaxed && !jacket && ink && (s === 1 || l.ink === 'sleeve')) {
      for (let j = 0; j < (l.ink === 'bands' ? 2 : 6); j++) {
        const t = .09 + j * .12;
        rod(ink, along(b, h, t), along(b, h, t + .065), .047 - t * .016, .046 - t * .016);
      }
    }
    if (l.jewel === 'bandsW' || l.jewel === 'chain') rod(jewel, along(b, h, .86), along(b, h, .96), jacket ? .049 : .035);
    const palm = along(b, h, 1.14);
    oval(skin, ...palm, .032, .052, .041, fine ? 12 : 8);
    if (fine) {
      for (let i = -1.5; i < 2; i++) {
        const f = along(b, h, 1.44 - Math.abs(i) * .035);
        f[2] += i * .014;
        if (!up && name !== 'dj') {
          f[1] = palm[1] - .093 + Math.abs(i) * .011;
          f[2] = palm[2] + i * .016 + .01;
          f[0] -= s * .009;
        }
        rod(skin, [palm[0], palm[1], palm[2] + i * .015], f, .01, .007, 6);
      }
      oval(skin, palm[0] - s * .027, palm[1], palm[2] + .021, .016, .034, .017);
    }
    if (s === 1) {
      const [x, y, z] = palm;
      if (l.hand === 'phone' || l.hand === 'radio') {
        phone = l.hand === 'phone';
        loft(hand, [
          [y - .035, 0, 0, z + .031, x],
          [y - .032, .043, .012, z + .031, x],
          [y + .123, .043, .012, z + .031, x],
          [y + .126, 0, 0, z + .031, x],
        ], 8);
        phone = false;
        if (l.hand === 'radio') rod(charcoal, [x, y + .1, z], [x, y + .18, z], .005);
      }
      if (l.hand === 'bottle' || l.hand === 'shaker') {
        rod(hand, [x, y - .09, z + .025], [x, y + .085, z + .025], .035, .037);
        rod(l.hand === 'bottle' ? 0x2366bb : hand, [x, y + .084, z + .025], [x, y + .115, z + .025], .028, .018);
      }
      if (l.hand === 'flag') {
        rod(ivory, [x, y - .05, z], [x, y + .58, z], .009);
        for (let j = 0; j < 9; j++) rod(hand, [x, y + .56 - j * .018, z], [x + .28, y + .53 - j * .018, z + .035], .011);
      }
      if (l.hand === 'fan') {
        for (let j = -5; j <= 5; j++) {
          rod(hand, [x, y, z], [x + .16 * Math.cos(j * .17), y + .16 * Math.sin(j * .17), z], .004, .018);
        }
      }
    }
    raised = false;
  }
  // Face profile, jaw and cheekbones. Forward is +Z.
  const jaw = l.face === 'angular' ? .075 : l.face === 'soft' ? .066 : .057;
  const head = l.face === 'soft' ? .107 : .098;
  loft(skin, [
    [1.512, 0, 0, .042],
    [1.523, .039, .047, .044],
    [1.551, jaw, .078, .024],
    [1.599, head * .91, .096, .011],
    [1.633, head, .10, .01],
    [1.66, head, .103, .005],
    [1.708, head, .104],
    [1.752, .08, .084],
    [1.777, .043, .046],
    [1.782, 0, 0],
  ], fine ? 28 : 16);
  const lip = 0x86453e;
  oval(skin, 0, 1.623, .109, .016, .03, .017);
  oval(skin, 0, 1.607, .119, .019, .012, .014);
  oval(lip, 0, 1.574, .106, .029, .006, .005);
  line(0x592c2a, .0016, [-.031, 1.579, .102], [0, 1.574, .112], [.031, 1.579, .102]);
  if (l.beard === 'full' || l.beard === 'stubble') {
    loft(beard, [
      [l.beard === 'full' ? 1.461 : 1.505, .028, .034, .045],
      [1.524, .056, .073, .03],
      [1.553, jaw + .007, .088, .022],
      [1.564, jaw + .009, .081, .017],
    ]);
  }
  if (beard) oval(beard, 0, 1.588, .108, .035, .008, .007);
  for (const s of [-1, 1]) {
    oval(skin, s * head, 1.615, -.003, .016, .033, .02);
    const x = s * .039;
    if (!fine) {
      oval(0x302223, x, 1.64, .103, .018, .008, .006);
      line(hair || charcoal, .004, [s * .017, 1.656, .108], [s * .062, 1.661, .092]);
    } else {
      oval(0x51352d, x, 1.64, .101, .023, .009, .006);
      oval(ivory, x, 1.639, .103, .02, .006, .006);
      oval(0x372921, x, 1.639, .108, .007, .007, .004);
      oval(ivory, x - .002, 1.642, .112, .0018, .0018, .001);
      line(hair || charcoal, .004, [s * .016, 1.656, .108], [s * .049, 1.665, .097], [s * .068, 1.659, .08]);
      if (l.face === 'mature') line(lip, .001, [s * .02, 1.61, .111], [s * .038, 1.577, .099]);
      if (glitter) {
        for (let i = 0; i < 4; i++) oval(glitter, s * (.053 + i * .007), 1.618 + i * .003, .101 - i * .006, .004, .004, .004, 6);
      }
    }
    if (l.eyes === 'specs') {
      const path: P[] = [];
      for (let j = 0; j <= 16; j++) path.push([x + .037 * Math.cos(tau * j / 16), 1.639 + .024 * Math.sin(tau * j / 16), .121]);
      line(eyes, .0028, ...path);
      line(eyes, .003, [0, 1.644, .124], [s * .006, 1.644, .121]);
      line(eyes, .003, [s * .077, 1.644, .121], [s * (head + .003), 1.647, 0]);
    } else if (l.eyes !== 'none') {
      const d = l.eyes === 'dust', r = d ? .033 : l.eyes === 'ovalShades' ? .014 : .022;
      oval(eyes, x, 1.641, .121, .043, r, .009);
      oval(0x171723, x, 1.641, .125, .039, r * .82, .008);
      line(eyes, .004, [0, 1.642, .123], [x, 1.642, .123], [s * .083, 1.643, .118], [s * (head + .003), 1.647, 0]);
      if (fine) line(silver, .0015, [x - .02, 1.644, .132], [x, 1.649, .132]);
    }
    if (l.ears === 'plugs') oval(ears, s * (head + .014), 1.614, .014, .008, .009, .007);
    if (l.jewel === 'hoops') oval(jewel, s * .107, 1.576, .004, .008, .024, .016);
  }
  if (hair) {
    const long = l.hair === 'bob' || l.hair === 'waves';
    const cap = l.hat === 'cap' || l.hat === 'bucket';
    loft(hair, [
      [1.675, head - .003, .099],
      [1.68, head + .004, .111],
      [1.688, head + .005, .112],
      [1.73, head + .003, .102],
      [1.771, .084, .085],
      [1.797, .036, .045],
      [1.801, 0, 0],
    ]);
    oval(hair, 0, 1.67, -.057, head + .003, .117, .069);
    if (l.hair === 'bun') oval(hair, 0, 1.804, -.07, .073, .068, .071);
    if (l.hair === 'curls') {
      for (let i = 0; i < 14; i++) {
        const a = i * tau / 14;
        oval(hair, .085 * Math.cos(a), 1.73 + .019 * Math.cos(a * 5), .09 * Math.sin(a), .045, .055, .047, 8);
      }
    }
    if (l.hair === 'braids' || long) {
      const end = l.hair === 'bob' ? 1.52 : 1.265;
      for (let j = -6; j <= 6; j++) {
        const a = j * .3, x = Math.sin(a) * head, z = -Math.cos(a) * .098;
        const w = l.hair === 'braids' ? .013 : .028;
        if (l.hair === 'bob') oval(hair, x, 1.635, z - .014, .031, .109, .036);
        rod(hair, [x, 1.72, z], [x * 1.17, end + .015 * Math.cos(a * 4), z - .055], w, w * .87);
      }
    }
    if (!cap && fine && ['bob', 'crop'].includes(l.hair)) {
      for (let i = -5; i <= 5; i++) {
        const t = i / 6;
        const z = .102 * Math.sqrt(1 - t * t);
        rod(hair, [t * .092, 1.746, z * .88], [t * .099 - .009, 1.675 + .01 * Math.sin(5 * t), z + .006], .017, .007);
      }
    }
  }
  if (l.hat === 'cap' || l.hat === 'bucket') {
    loft(hat, [[1.69, .116, .127], [1.749, .116, .127], [1.803, .082, .084], [1.812, 0, 0]]);
    if (l.hat === 'bucket') oval(hat, 0, 1.704, 0, .157, .021, .167);
    else oval(hat, 0, 1.714, -.118, .103, .01, .091);
  }
  if (l.hat === 'lamp') oval(hat, 0, 1.704, .119, .037, .026, .025);
  if (l.hat === 'scarf') oval(hat, 0, 1.49, 0, .14, .062, .141);
  if (l.jewel === 'chain') {
    for (const s of [-1, 1]) line(jewel, .006, [s * .08, 1.461, 0], [s * .082, 1.435, .078], [0, 1.34, depth + .019]);
  }
  if (l.ears === 'neckphones' || l.ears === 'phones') {
    const neck = l.ears === 'neckphones';
    for (const s of [-1, 1]) {
      const x = s * (neck ? .094 : .121), y = neck ? 1.478 : 1.623, z = neck ? .102 : 0;
      oval(charcoal, x, y, z, .035, .063, .051);
      oval(ears, x + s * .021, y, z, .021, .056, .046);
      oval(charcoal, x + s * .037, y, z, .009, .034, .032);
      if (neck) line(ears, .014, [x, y, z], [s * .106, 1.494, -.055], [0, 1.494, -.106]);
      else line(ears, .012, [x, y, 0], [x, 1.751, 0], [s * .076, 1.81, 0], [0, 1.826, 0]);
    }
  }
  if (l.bag === 'waterpack') {
    oval(bag, 0, 1.24, -depth - .039, .15, .229, .083);
    for (const s of [-1, 1]) {
      line(bag, .017, [s * .119, 1.3, -depth], [s * .121, 1.464, 0], [s * .113, 1.317, depth * .91], [s * waist, 1.11, 0], [
        0,
        1.12,
        -depth - .053,
      ]);
    }
  }
  if (l.bag === 'camera' || l.bag === 'sling') {
    const camera = l.bag === 'camera', x = camera ? 0 : -.095;
    line(bag, .014, [x, 1.13, belly + .04], [.06, 1.315, depth + .024], [.137, 1.464, 0], [0, 1.292, -depth - .024], [
      -waist,
      1.13,
      0,
    ], [x, 1.13, belly + .04]);
    oval(bag, x, 1.134, belly + .045, .114, .069, .056);
    if (camera) rod(charcoal, [0, 1.14, belly + .076], [0, 1.14, belly + .2], .046);
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 2));
  g.setAttribute('aAlbedo', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('color', g.getAttribute('aAlbedo'));
  g.setAttribute('aSurface', new THREE.Float32BufferAttribute(surfaces, 3));
  g.computeVertexNormals();
  return g;
}
