/** Runs in the lab page: one unbroken take. Light, motors and lens all read the same score, in beats. */
import * as THREE from 'three';
import { VENUES } from '/src/stages/index.ts';
import { PACKED } from '/src/render/post.ts';

const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (6 * x - 15) + 10); };
/** Cubic Hermite through keys [beat, value...] at uneven times. A turning point is a rest, so nothing overshoots. */
function curve(keys, b, flow = 0) {
  const n = keys.length; if (b <= keys[0][0]) return keys[0].slice(1); if (b >= keys[n - 1][0]) return keys[n - 1].slice(1);
  let i = 0; while (keys[i + 1][0] < b) i++;
  const [p, q] = [keys[i], keys[i + 1]], h = q[0] - p[0], t = (b - p[0]) / h, slope = (j, k) => {
    // A shot may be cut while it is moving: `flow` is how much of its speed is there at the first and last frame.
    if (j === 0 || j === n - 1) { const a = j ? n - 2 : 0; return (flow * (keys[a + 1][k] - keys[a][k])) / (keys[a + 1][0] - keys[a][0]); }
    const h0 = keys[j][0] - keys[j - 1][0], h1 = keys[j + 1][0] - keys[j][0], a = (keys[j][k] - keys[j - 1][k]) / h0, c = (keys[j + 1][k] - keys[j][k]) / h1;
    return a * c <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / a + (h1 + 2 * h0) / c);
  };
  return p.slice(1).map((v, k) => { const w = q[k + 1], m0 = slope(i, k + 1) * h, m1 = slope(i + 1, k + 1) * h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * w + (t3 - t2) * m1; });
}
/** Straight ramps between [beat, value]. */
const ramp = (keys, b) => { if (!keys) return 1; let i = 0; while (i < keys.length && keys[i][0] <= b) i++; if (!i) return keys[0][1]; if (i === keys.length) return keys[i - 1][1]; const [p, q] = [keys[i - 1], keys[i]]; return p[1] + (q[1] - p[1]) * ((b - p[0]) / (q[0] - p[0])); };

export function setup(take) {
  // Cuts fall between two frames, never inside one. A shot may bring its own pose of the block, its own lamps and its own fold of the picture.
  const cut = (at) => (Math.ceil((at * 60 / take.bpm) * 24 - 1e-6) / 24 / 60) * take.bpm;
  take.shots?.forEach((x) => { x.from = cut(x.from); });
  const shot = (b) => take.shots?.filter((x) => x.from <= b + 1e-6 || x.from === 0).at(-1), pose = (b) => curve(shot(b)?.hang ?? take.hang, b);
  const { lab } = window, show = lab.show, e = show.engine, s = e.shared, r = e.renderer, cam = e.rig.camera, W = e.width, H = e.height, spb = 60 / take.bpm, venue = VENUES[take.stage];
  let beat = -99, fresh = true; const fader = (g) => ramp(take.faders[g], beat);
  e.detail = { smoke: 1 / 2, mirror: 1, samples: 4, shadows: 4, contact: true, bounce: true, ...take.detail };
  venue.crowd = take.people; e.floorKey = ''; show.refreshStage(); e.crowd.people.forEach((p) => p.guests.forEach((g) => { const c = g.look.colors; for (const k of Object.keys(c)) if (!['skin', 'hair', 'hand'].includes(k) && typeof c[k] === 'number') c[k] = take.wears[k] ?? take.wears.rest; }));
  { const twelve = (h) => ((h >> 20) & 15) * 256 + ((h >> 12) & 15) * 16 + ((h >> 4) & 15); for (const p of e.crowd.people) for (let i = 2; i < p.look.length; i += 4) p.look[i] = twelve(take.wears.rest) + 4096 * twelve(take.wears.bottom); const m = e.crowd.mergedRefl?.geometry.getAttribute('iLook'); if (m) for (let i = 0; i < m.count; i++) m.setZ(i, twelve(take.wears.rest) + 4096 * twelve(take.wears.bottom)); } e.width = 0; e.setSize(W, H, 1, 1e9);
  show.doc.bpm = take.bpm; show.engine.rig.manual = true; show.clock.beat = 0;
  for (const [name, layers] of Object.entries(take.voices)) show.doc.keys[name] = { layers: layers.map(([anim, o]) => ({ ...lab.layer(anim), ...o })) };

  // Faders: every group of lamps, the screen and the drawn edges, each on its own.
  const mix = show.mixer.update.bind(show.mixer); show.mixer.update = (q) => { mix(q); const m = show.mixer; m.lights.forEach((l, i) => { m.level[i] *= fader(l.group); }); play(m); solo(m); };
  /** One lamp of the block, alone, on the person. */
  let alone = -1; const solo = (m) => {
    const k = take.faders.solo ? fader('solo') : 0; if (k <= 0) return;
    if (alone < 0) m.lights.forEach((l, i) => { if (l.group === 'belly' && l.z < -2 && (alone < 0 || Math.abs(l.x - take.man[0]) < Math.abs(m.lights[alone].x - take.man[0]))) alone = i; });
    const p = e.world.lensPos, o = alone * 3;
    // Lamps are aimed as if the block still hung in its first pose, so the aim is turned back by as much as it has turned.
    const n = [...f.now, ...f.sway], back = new THREE.Quaternion().setFromEuler(new THREE.Euler(n[0], n[1], n[2])).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...lab.left)).invert()).invert(), { x: dx, y: dy, z: dz } = new THREE.Vector3(take.man[0] - p[o], 1.66 - p[o + 1], take.man[1] - p[o + 2]).applyQuaternion(back); m.yaw[alone] = Math.atan2(dx, dz); m.pitch[alone] = Math.atan2(dy, Math.hypot(dx, dz)); m.level[alone] = Math.max(m.level[alone], k); m.color.set([0.85, 0.93, 1], o);
  };
  /** Lamps played one by one. `take.lamps(row, u, beat)`: row is front, rear, topFront or topRear, u runs 0..1 along the block; angles are in the block's own frame. */
  const base = new THREE.Quaternion().setFromEuler(new THREE.Euler(...lab.left)), unbase = base.clone().invert(), at0 = new THREE.Vector3(...venue.hung.at), d0 = new THREE.Vector3();
  const play = (m) => { const lamps = shot(beat)?.lamps ?? take.lamps; if (!lamps) return; m.lights.forEach((l, i) => {
    if (l.group !== 'belly' && l.group !== 'back') return;
    const q = d0.set(l.x, l.y, l.z).sub(at0).applyQuaternion(unbase), top = l.group === 'back', o = lamps((top ? 'top' : '') + (q.z > 0 ? (top ? 'Front' : 'front') : top ? 'Rear' : 'rear'), q.x / 24 + 0.5, beat);
    const v = d0.set(Math.sin(o.lean ?? 0), (top ? 1 : -1) * Math.cos(o.arc) * Math.cos(o.lean ?? 0), Math.sin(o.arc) * Math.cos(o.lean ?? 0)).applyQuaternion(base);
    m.yaw[i] = Math.atan2(v.x, v.z); m.pitch[i] = Math.atan2(v.y, Math.hypot(v.x, v.z)); m.level[i] = o.level; if (o.color) m.color.set(o.color, i * 3);
  }); };
  // Light stops at the person instead of going through: an upright cylinder, a head tall. The block moves under its lamps, so where each beam lands is looked up every time.
  if (take.man) {
    const cast = e.colliders.cast.bind(e.colliders), [mx, mz] = take.man, R = 0.2, TOP = 1.7;
    e.colliders.cast = (x, y, z, dx, dy, dz, max) => {
      const far = cast(x, y, z, dx, dy, dz, max), px = x - mx, pz = z - mz, a = dx * dx + dz * dz, k = px * dx + pz * dz, c = px * px + pz * pz - R * R; let hit = far;
      if (dy < 0 && y > TOP) { const t = (TOP - y) / dy; if ((px + dx * t) ** 2 + (pz + dz * t) ** 2 < R * R) hit = Math.min(hit, t); }
      const q = k * k - a * c; if (a > 1e-9 && c > 0 && q > 0) { const t = (-k - Math.sqrt(q)) / a, h = y + dy * t; if (t > 0 && h > 0 && h < TOP) hit = Math.min(hit, t); }
      return hit < far ? hit + 0.1 : far;
    };
  }
  const world = e.world.update.bind(e.world); e.world.update = (m, ...a) => { const g = m.gate; m.gate = g * fader('lines'); world(m, ...a); m.gate = g; };
  let level = s.uScreenLevel.value; Object.defineProperty(s.uScreenLevel, 'value', { get: () => level * fader('screen'), set: (v) => { level = v; } });
  const mirror = e.renderReflection.bind(e); e.renderReflection = (c) => { const was = venue.lake; venue.lake = venue.lake ?? {}; try { mirror(c); } finally { venue.lake = was; } };

  // The motors follow the score; the weight on its cables answers by itself, as in the game.
  const f = e.flying; let was = null, speed = null; const HZ = 240;
  let on = null; f.update = (dt) => { if (shot(beat) !== on) { on = shot(beat); if (on?.hang) { was = speed = null; f.swing.fill?.(0); f.sway.fill?.(0); } } const now = pose(beat); f.now = now; const v = was ? now.map((x, i) => (x - was[i]) / dt) : [0, 0, 0, 0], a = speed ? v.map((x, i) => (x - speed[i]) / dt) : [0, 0, 0, 0]; was = now; speed = v;
    const n = Math.max(1, Math.ceil(dt * HZ)); for (let k = 0; k < n; k++) for (const [ax, i, reach] of [[0, 2, 12], [1, 0, 6]]) { const push = Math.max(-3, Math.min(3, a[i] * reach)) * 0.16; f.swing[ax] += (push - f.sway[ax] * 1.6 - f.swing[ax] * 0.5) * (dt / n); f.sway[ax] += f.swing[ax] * (dt / n); } };

  const state = { gain: 1, spot: [0, 0], wide: 0 }, film = take.film;
  // Every exposure of a frame is added up as light, before the film curve: beams leave trails, not ghosts.
  const sum = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, depthBuffer: false }), packed = new THREE.WebGLRenderTarget(W, H, { ...PACKED, depthBuffer: false });
  const vert = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const add = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: `varying vec2 vUv; uniform sampler2D uT; uniform float uK, uBarrel, uWide; uniform vec2 uSpot, uShape; void main() {
    // Towards the corners the barrel of the lens hides part of the glass, so circles of light turn into cat's eyes. Closed down, the small opening is clear of it.
    float open = 1.0; if (uBarrel > 0.0 && uWide > 0.0) open = 1.0 - smoothstep(0.96, 1.04, length(uSpot * uWide + (vUv - 0.5) * uShape * uBarrel));
    gl_FragColor = vec4(min(texture2D(uT, vUv).rgb, vec3(60.0)) * uK * open, 1.0); }`, uniforms: { uT: { value: null }, uK: { value: 1 }, uBarrel: { value: film?.barrel ?? 0 }, uWide: { value: 0 }, uSpot: { value: new THREE.Vector2() }, uShape: { value: new THREE.Vector2(W, H).multiplyScalar(2 / Math.hypot(W, H)) } }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  const copy = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: 'varying vec2 vUv; uniform sampler2D uT; void main() { gl_FragColor = vec4(texture2D(uT, vUv).rgb, 1.0); }', uniforms: { uT: { value: null } }, depthTest: false, depthWrite: false });
  // Anamorphic glass: bright points draw a thin blue line across the picture, bleed a little red into the film around them, and the corners fall off.
  const half = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(W >> 1, H >> 2, { type: THREE.HalfFloatType, depthBuffer: false }));
  const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: 'varying vec2 vUv; ' + fragmentShader, uniforms, depthTest: false, depthWrite: false });
  const bright = pass('uniform sampler2D uT; uniform vec2 uPx; void main() { vec3 c = vec3(0.0); for (int i = -1; i <= 1; i++) for (int j = -2; j <= 2; j++) c += texture2D(uT, vUv + vec2(float(i), float(j)) * uPx).rgb; c /= 15.0; float m = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * min(max(m - 2.2, 0.0), 14.0) / max(m, 1e-4), 1.0); }', { uT: { value: null }, uPx: { value: new THREE.Vector2(1 / W, 1 / H) } });
  const smear = pass('uniform sampler2D uT; uniform float uStep; void main() { vec3 c = vec3(0.0); float t = 0.0; for (int i = -4; i <= 4; i++) { float w = exp(-abs(float(i)) * 0.42); c += texture2D(uT, vUv + vec2(float(i) * uStep, 0.0)).rgb * w; t += w; } gl_FragColor = vec4(c / t, 1.0); }', { uT: { value: null }, uStep: { value: 0 } });
  const glass = pass(`uniform sampler2D uT, uS, uB; uniform vec3 uTint; uniform vec2 uFold; uniform float uGain, uStreak, uBarrel, uFall; void main() {
    vec2 c = vUv - 0.5; if (uFold.x != 0.0) c.x = -abs(c.x) * uFold.x; if (uFold.y != 0.0) c.y = abs(c.y) * uFold.y; float r2 = dot(c * vec2(1.0, 0.45), c * vec2(1.0, 0.45)); vec2 at = 0.5 + c * (1.0 - uBarrel * 0.25 + uBarrel * r2);
    vec3 col = texture2D(uT, at).rgb, s = texture2D(uS, at).rgb, b = texture2D(uB, at).rgb; float l = dot(s, vec3(0.3, 0.5, 0.2)), m = dot(b, vec3(0.3, 0.5, 0.2));
    col += (uTint * l * 0.75 + s * 0.25) * uStreak + vec3(1.0, 0.16, 0.05) * m * 0.02;
    gl_FragColor = vec4(col * uGain * (1.0 - uFall * smoothstep(0.04, 0.34, r2)), 1.0); }`, { uT: { value: null }, uS: { value: null }, uB: { value: null }, uGain: { value: 1 }, uStreak: { value: 0 }, uBarrel: { value: 0 }, uFall: { value: 0 }, uFold: { value: new THREE.Vector2() }, uTint: { value: new THREE.Vector3(...(take.glass?.tint ?? [0.1, 0.34, 1])) } });
  const throughGlass = (from, to) => {
    bright.uniforms.uT.value = from.texture; e.post.draw(bright, half[0]); let a = half[0], b = half[1];
    [0.0022, 0.0085, 0.032].forEach((k, i) => { b = half[1 + (i % 2)]; smear.uniforms.uT.value = a.texture; smear.uniforms.uStep.value = k; e.post.draw(smear, b); a = b; });
    const u = glass.uniforms; u.uT.value = from.texture; u.uS.value = a.texture; u.uB.value = half[0].texture; u.uGain.value = state.gain; u.uFold.value.set(...(state.fold ?? [0, 0])); u.uStreak.value = take.glass.streak; u.uBarrel.value = take.glass.barrel; u.uFall.value = take.glass.fall; e.post.draw(glass, to);
  };
  const post = e.post, finish = post.finish.bind(post); let job = null, metered = null;
  post.finish = (scene, dt, out) => {
    if (!job) return finish(scene, dt, out);
    if (job.i === 0) { r.setRenderTarget(sum); r.setClearColor(0, 0); r.clear(true, false, false); }
    // Real glass gathers a little more light at its rim, which gives circles of light an edge.
    const edge = film?.rim ?? 0, r2 = state.spot[0] ** 2 + state.spot[1] ** 2; add.uniforms.uSpot.value.set(...state.spot); add.uniforms.uWide.value = state.wide;
    add.uniforms.uT.value = scene.texture; add.uniforms.uK.value = (1 + edge * (r2 * r2 - 1 / 3)) / job.n; post.draw(add, sum);
    if (job.i === job.n - 1) { if (film && shot(beat) !== metered) { metered = shot(beat); post.resetExposure(); } if (take.glass) throughGlass(sum, packed); else { copy.uniforms.uT.value = sum.texture; post.draw(copy, packed); } finish(packed, job.dt, out); }
  };

  if (film) {
    // The film: strong light burns towards warm white, a veil of light lies over the dark around it, and the grain lives in the middle tones.
    const m = post.final, cutAt = m.fragmentShader.indexOf('float l = dot(col, vec3(0.333))'), last = post.mips.length - 1;
    Object.assign(m.uniforms, { uVeil: { value: post.mips[last].texture }, uBurn: { value: film.burn ?? 0 }, uHaze: { value: film.veil ?? 0 }, uGrain: { value: film.grain ?? 0 }, uFrame: { value: 0 } });
    m.fragmentShader = m.fragmentShader.slice(0, cutAt).replace('uniform sampler2D uScene', 'uniform sampler2D uVeil; uniform float uBurn, uHaze, uGrain, uFrame; uniform sampler2D uScene')
      .replace('void main() {', `float n1(vec2 p, float k) { float s = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) s += (h(p + vec2(float(x), float(y)) + k + fract(uFrame * 0.6180340) * 917.0) - 0.5) * exp(-0.9 * float(x * x + y * y)); return s * 2.06; }
      void main() {`)
      .replace('col *= texture2D(uExposure', 'vec3 veil = vec3(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) veil += texture2D(uVeil, at + vec2(float(x), float(y)) * vec2(0.09, 0.2)).rgb / 9.0; col += veil * uHaze;\n col *= texture2D(uExposure')
      .replace('col = agx(col);', 'float top = max(col.r, max(col.g, col.b)), burn = uBurn * smoothstep(1.4, 7.0, top); col = mix(col, vec3(1.0, 0.9, 0.78) * mix(dot(col, vec3(0.2126, 0.7152, 0.0722)), top, 0.6), burn); col = agx(col);')
      + `float l = dot(col, vec3(0.2126, 0.7152, 0.0722)), much = uGrain * mix(0.35, 1.0, smoothstep(0.0, 0.08, l)) * mix(1.0, 0.25, smoothstep(0.2, 0.75, l)); vec2 p = gl_FragCoord.xy;
      col += much * (n1(p, 0.0) + 0.4 * vec3(n1(p, 31.0), n1(p, 57.0), n1(p, 83.0))); gl_FragColor = vec4(col + (h(p + 7.7 + fract(uFrame * 0.7548777) * 311.0) - 0.5) / 1023.0, 1.0); }`;
    m.needsUpdate = true;
  }
  const eye = new THREE.Vector3(), aim = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), to = new THREE.Vector3(), to2 = new THREE.Quaternion(), tmp = new THREE.Vector3(), axis = new THREE.Vector3();
  const hand = (t, a, p) => Math.sin(t * a + p) + 0.5 * Math.sin(t * a * 2.3 + p * 3);
  /** Where the lens is. `spot` is a place on the glass, `sub` a place inside one pixel. */
  function lens(b, spot = [0, 0], sub = [0, 0]) {
    const c = shot(b) ?? take.camera, t = b * spb, flow = c.flow ?? film?.flow ?? 0, [px, py, pz] = curve(c.pos, b, flow), [lx, ly, lz] = curve(c.look, b, flow), roll = curve(c.roll, b, flow)[0]; let fov, aperture, focus; state.fold = c.fold;
    const h = ramp(c.hand, b), shake = take.hits.reduce((m, [at, g]) => (b >= at ? m + g * Math.exp(-(b - at) * spb * 5) : m), 0);
    eye.set(px + hand(t, 1.1, 1) * h, py + hand(t, 1.4, 2) * h * 0.7, pz); aim.set(lx, ly, lz); const L = eye.distanceTo(aim);
    aim.x += (hand(t, 0.9, 4) * h * 0.1 + Math.sin(t * 71) * shake * 0.012) * L; aim.y += (hand(t, 1.2, 5) * h * 0.1 + Math.sin(t * 83 + 1) * shake * 0.014) * L;
    cam.up.set(0, 1, 0);
    // Bolted to the block: x along it, y up from its middle, z towards the crowd.
    if (c.ride) { const n = pose(b), q = to2.setFromEuler(new THREE.Euler(n[0], n[1], n[2])); for (const v of [eye, aim]) v.applyQuaternion(q).add(at0).add(d0.set(f.sway[0], n[3], f.sway[1])); cam.up.applyQuaternion(q); }
    cam.position.copy(eye); state.spot = spot; state.wide = 0;
    if (c.mm) {
      // A real lens: focal length in millimetres, a stop, and somebody pulling focus from one point to another.
      const mm = curve(c.mm, b, flow)[0], stop = Math.exp(curve(c.stop.map(([at, n]) => [at, Math.log(n)]), b)[0]), k = c.pull.length - 1; let i = 0; while (i < k && c.pull[i + 1][0] <= b) i++;
      const [p, q] = [c.pull[i], c.pull[Math.min(k, i + 1)]], u = q[0] > p[0] ? (b - p[0]) / (q[0] - p[0]) : 0, far = (v) => { const w = tmp.set(v[1], v[2], v[3]); if (c.ride) w.applyQuaternion(to2).add(at0).add(d0.set(f.sway[0], pose(b)[3], f.sway[1])); return Math.max(0.5, w.sub(eye).dot(axis.copy(aim).sub(eye).normalize())); };
      // Focus moves evenly on the ring of the lens, that is in one over the distance.
      focus = 1 / (1 / far(p) + (1 / far(q) - 1 / far(p)) * smooth(u)); const image = (mm * focus * 1000) / (focus * 1000 - mm);
      fov = (2 * Math.atan(10.42 / 2 / image) * 180) / Math.PI; aperture = mm / stop / 2000; state.gain = Math.min(1, (take.open / stop) ** 1.6); state.wide = Math.min(1, (film?.widest ?? 1.2) / stop); state.blades = Math.min(1, Math.max(0, (stop - 1.6) / 3));
    } else [fov, aperture, focus] = [c.fov, c.aperture, c.focus].map((k) => curve(k, b)[0]); cam.lookAt(aim); cam.rotateZ((roll * Math.PI) / 180);
    if (aperture > 0 && (spot[0] || spot[1])) {
      // The point in focus stays where it is while the eye moves over the glass.
      const q = cam.quaternion; right.set(1, 0, 0).applyQuaternion(q); up.set(0, 1, 0).applyQuaternion(q); to.set(0, 0, -1).applyQuaternion(q).multiplyScalar(focus).add(eye);
      // Anamorphic glass is squeezed, so what is out of focus is oval; closing the iris shows its blades.
      const oval = c.mm ? 0.55 : 1, a = Math.atan2(spot[1], spot[0]), edge = 1 - (state.blades ?? 0) * (1 - Math.cos(Math.PI / 8) / Math.cos(((a + 9) % (Math.PI / 4)) - Math.PI / 8));
      cam.position.addScaledVector(right, spot[0] * aperture * oval * edge).addScaledVector(up, spot[1] * aperture * edge); cam.up.copy(up); cam.lookAt(to);
    }
    cam.position.y = Math.max(cam.position.y, 0.08);
    cam.fov = fov; cam.setViewOffset(W, H, sub[0], sub[1], W, H); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); return { eye: eye.toArray(), fov, focus, aperture };
  }
  const events = take.cues.flatMap(([on, off, k]) => [[on, true, k], [off, false, k]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]); let next = 0, clocked = false;
  function step(b, dt) {
    beat = b; while (next < events.length && events[next][0] <= b) { const [, on, k] = events[next++]; if (on) show.down(k); else show.up(k); }
    show.ambience = take.palette.filter(([at]) => at <= b || at === 0).at(-1)[1]; show.clock.beat = b - dt / spb; e.lastAim?.fill(99); if (clocked) show.time = b * spb - dt; show.frame(dt);
  }
  const order = (i, n) => { const k = (i * 7 + 3) % n, a = k * 2.39996, d = Math.sqrt((k + 0.5) / n); return [Math.cos(a) * d, Math.sin(a) * d]; };
  /** One frame of the film: the shutter is open for `open` of it. */
  function frame(i, fps, n, open = 0.5) {
    const dt = 1 / fps; let last = (i - 1 + open) / fps;
    if (n === 1) { job = null; lens(((i + open) * dt) / spb); step(((i + open) * dt) / spb, dt); return; }
    for (let k = 0; k < n; k++) { const t = (i + (open * (k + 1)) / n) / fps; lens(t / spb, order(k, n), [((k * 0.754877) % 1) - 0.5, ((k * 0.569840) % 1) - 0.5]); job = { i: k, n, dt }; step(t / spb, Math.max(1e-5, t - last)); last = t; } job = null;
  }
  // The stage has been running for a while before the lens opens.
  beat = 0; lens(0); lab.run(1.5); show.clock.beat = 0; void fresh;
  /** Plays without drawing every frame, for tests of one moment. */
  const skip = (from, to, fps) => { for (let i = from; i < to; i++) { e.unseen = i < to - 5 && (i - from) % 6 !== 0; frame(i, fps, 1); } e.unseen = false; };
  /** Runs up to a shot from a clean start: nothing of what was drawn before is left in the swing, the exposure, the smoke or the crowd. */
  const settle = (from, to, fps) => {
    for (const [, , k] of events) show.up(k); next = 0; on = null; was = speed = null; f.swing.fill?.(0); f.sway.fill?.(0); show.mixer.energy = 0.3; metered = null; clocked = true;
    skip(from, to, fps); post.resetExposure();
  };
  /** Metres between the lens and the nearest thing it must not touch. */
  function room(b) {
    lens(b); const h = venue.hung, n = pose(b), L = lab.left, turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(n[0], n[1], n[2])), mid = new THREE.Vector3(...h.at).add(new THREE.Vector3(0, n[3], 0)), p = eye.clone().sub(mid).applyQuaternion(turn.clone().invert());
    const d = new THREE.Vector3(Math.max(0, Math.abs(p.x) - 12.2), Math.max(0, Math.abs(p.y) - 2.95), Math.max(0, Math.abs(p.z) - 2.95)).length(), base = new THREE.Quaternion().setFromEuler(new THREE.Euler(...L)).invert();
    let cable = 99; for (const k of h.hooks) { const on = new THREE.Vector3(...k.on).sub(new THREE.Vector3(...h.at)).applyQuaternion(base).applyQuaternion(turn).add(mid), top = new THREE.Vector3(...k.top), at = new THREE.Vector3(); new THREE.Line3(on, top).closestPointToPoint(eye, true, at); cable = Math.min(cable, at.distanceTo(eye)); }
    const man = take.man ? Math.hypot(Math.max(0, Math.hypot(eye.x - take.man[0], eye.z - take.man[1]) - 0.35), Math.max(0, eye.y - 1.9)) : 99;
    return { block: +d.toFixed(2), cable: +cable.toFixed(2), man: +man.toFixed(2), wall: +Math.min(20 - Math.abs(eye.x), 24 - Math.abs(eye.z), 28 - eye.y, eye.y).toFixed(2), eye: eye.toArray().map((x) => +x.toFixed(1)) };
  }
  /** The picture as sixteen-bit numbers, top row first. */
  const wide = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, depthBuffer: false }), pixels = new Float32Array(W * H * 4), deep = new Uint16Array(W * H * 3);
  function picture(i, fps, n, open) {
    if (film) post.final.uniforms.uFrame.value = i + 1;
    const draw = post.finish; post.finish = (scene, dt) => draw(scene, dt, wide); try { frame(i, fps, n, open); } finally { post.finish = draw; }
    r.readRenderTargetPixels(wide, 0, 0, W, H, pixels);
    for (let y = 0, k = 0; y < H; y++) for (let x = 0, o = (H - 1 - y) * W * 4; x < W; x++, o += 4) for (let c = 0; c < 3; c++) { const v = pixels[o + c]; deep[k++] = v <= 0 ? 0 : v >= 1 ? 65535 : v * 65535 + 0.5; }
    return deep;
  }
  /** How many exposures frame i needs: enough that the copies of an edge lie a few pixels apart, in its circle of blur and along its trail. */
  const world0 = new THREE.Vector3(), seen = new THREE.Vector3();
  function need(i, fps, open, most) {
    const at = (t) => { const g = lens(t / fps / spb), n = pose(t / fps / spb), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(n[0], n[1], n[2])), all = []; cam.updateMatrixWorld(true);
      const px = H / 2 / Math.tan((g.fov * Math.PI) / 360); for (const y of [-3.6, 3.6, 0]) for (const z of [-2.2, 2.2]) for (let k = 0; k < 22; k++) {
        world0.set(((k + 0.5) / 22 * 2 - 1) * 11.64, y, z).applyQuaternion(q).add(at0); world0.y += n[3]; seen.copy(world0).applyMatrix4(cam.matrixWorldInverse); const d = -seen.z;
        all.push(d > 0.3 ? { x: (seen.x / d) * px, y: (seen.y / d) * px, d, blur: g.aperture > 0 ? 2 * g.aperture * Math.abs(1 / g.focus - 1 / d) * px : 0 } : null); } return all; };
    const a = at(i), b = at(i + open); let want = 12;
    a.forEach((p, k) => { const q = b[k]; if (!p || !q || Math.abs(p.x) - p.blur > W * 0.55 || Math.abs(p.y) - p.blur > H * 0.55) return; const trail = Math.hypot(q.x - p.x, q.y - p.y), gap = (6 * H) / 804; want = Math.max(want, ((0.89 * p.blur) / gap) ** 2, (1.6 * trail) / gap); });
    return Math.round(Math.min(most, want));
  }
  return { frame, skip, settle, room, lens, picture, need, cuts: take.shots?.map((x) => x.from) };
}
