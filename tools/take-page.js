/** Runs in the page, after aim.js: films one take with a fixed step, so the picture never depends on how fast the computer is. */
{
  const { lab } = window, { show } = lab, e = show.engine, p = e.particles, cam = e.rig.camera, gl = document.getElementById('c'), W = gl.width, H = gl.height;
  const film = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = film.getContext('2d');
  const code = (k) => (k === 'SPACE' ? 'Space' : k === 'DARK' ? 'Backspace' : `Key${k}`);
  let o, at = 0, events = [], pending = 0, strong = false;
  const mix = (a, b, u) => a + (b - a) * u;

  /** The camera at `u`, from the first moment of the take (0) to the last (1). */
  const place = (u) => {
    u = u * u * (3 - 2 * u); const f = u * (o.path.length - 1), k = Math.min(o.path.length - 2, Math.floor(f)), a = o.path[Math.max(0, k)], b = o.path[Math.max(0, k) + 1] ?? a, t = f - Math.max(0, k), pos = a.pos.map((x, i) => mix(x, b.pos[i], t));
    e.rig.manual = true; cam.position.set(...pos); cam.near = o.near ?? 0.1; cam.up.set(0, 1, 0); cam.lookAt(...a.look.map((x, i) => mix(x, b.look[i], t)));
    cam.fov = (2 * Math.atan(Math.tan((mix(a.fov, b.fov, t) * Math.PI) / 360) / mix(o.zoom[0], o.zoom[1], u)) * 180) / Math.PI; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  };
  /** One step of the game. `at` is in seconds of the game, and zero is the first picture. */
  const step = (dt) => {
    const was = at; at += dt;
    for (const [on, off, k] of o.keys) { if (on > was - 1e-9 && on <= at - 1e-9) lab.keys([code(k)]); if (off > was - 1e-9 && off <= at - 1e-9) lab.keys([], [code(k)]); }
    show.frame(dt); pending += dt;
    if (o.fine) seeds();
    if (o.sound && pending >= 1 / 61) { hear(pending); pending = 0; }
  };
  /** Writes down what the game would tell its sound, as `controller.ts` does. The sound is made afterwards, from this. */
  const hear = (dt) => {
    events.push([at, 'cables', e.world.cableLengths && Float64Array.from(e.world.cableLengths), dt]);
    if (p.held) events.push([at, 'hold', structuredClone(p.held)]);
    if (show.isBlackout) return;
    let keys = 0, drop = false; for (const v of show.voices.voices) { if (v.index !== 0 || !v.age) continue; if (v.code === 'Space' && v.age <= dt + 1e-9) drop = true; if (!v.releasing) keys++; }
    if (drop || (keys >= 4 && !strong)) events.push([at, 'react', drop]); strong = keys >= 4;
  };

  // In slow motion the fireball's own 30 pictures a second would show, so the gas is carried on by its wind in between and filmed four times as
  // often. The simulation is the one of the game. Only its first blast is filmed, and the seeds are the ones that play it.
  const FINE = 4, SEEDS = [0.97, 0.8, 0.9, 0.7];
  const seeds = () => { let i = 0; for (const m of p.emitters) if (m.kind === 'flame') { const s = m.shots[m.now], n = i++; if (s.on < 0 || s.seed === SEEDS[n % 4]) continue; s.seed = SEEDS[n % 4]; s.mirror = n % 2 ? -1 : 1; if (o.only && !(o.only[0] <= m.x && m.x <= o.only[1])) s.on = -1; } };
  const finer = () => {
    const b = p.ball, c = b?.spec, k = 2 * FINE; if (!c?.blasts || b.solver || b.complete) return false;
    const own = b.develop; c.pace = [1, 1]; c.on *= k; c.off *= k; c.rate *= k; c.cols = 20; c.blasts = [{ ...c.blasts[0], on: c.blasts[0].on * k }]; b.grid.value.x = c.cols; b.grid.value.y = Math.ceil((c.on + c.off) / c.cols);
    b.develop = function (r, steps) {
      if (!this.done && !this.solver) {
        own.call(this, r, 0); const s = this.solver, u = s.u, dt = u.uDt.value, adv = s.advance; let v = u.uSecs.value; Object.defineProperty(u.uSecs, 'value', { configurable: true, get: () => v, set: (x) => { v = x / FINE; } });
        s.advance = function (r) {
          let done = adv.call(this, r); const t0 = u.uClock.value;
          for (let i = 1; i < FINE && !done; i++) {
            u.uDt.value = (dt * i) / FINE; this.pass(r, 'advect', 'tmp', { uVel: 'vel', uF: 'mix' }); this.pass(r, 'sharpen', 'mix2', { uVel: 'vel', uF: 'mix', uHat: 'tmp' });
            u.uClock.value = t0 + u.uDt.value; u.uMix.value = this.t.mix2.texture; u.uVel.value = this.t.vel.texture;
            const x = (this.frame % c.cols) * c.px[0], y = Math.floor(this.frame / c.cols) * c.px[1]; u.uPx.value.set(x, y, c.px[0], c.px[1]);
            for (let n = 0; n < 2; n++) { u.uOut.value = n; this.film.shoot(r, this.k.film, n, x, y); }
            this.film.ready.value = ++this.frame; done = this.frame >= c.on + c.off;
          }
          u.uDt.value = dt; return done;
        };
      }
      own.call(this, r, steps);
    };
    return true;
  };
  /** Only the fire gives light: no sky, haze, lamps, LED strips, screens or people, and the exposure is held. */
  const fireOnly = (c) => {
    const s = e.shared, w = e.world, f = e.post.final.uniforms, day = e.daylight, lights = e.updateLights, upd = w.update;
    e.daylight = function (dt) { day.call(this, dt); s.uSkyLight.value.set(0, 0, 0); s.uSunCol.value.set(0, 0, 0); s.uHaze.value = 0; };
    e.updateLights = function (i) {
      this.extra.lamps.length = 0; this.extra.flares.length = 0; lights.call(this, i); s.uFogColor.value.set(0, 0, 0);
      const a = s.uAmbient.value; a.set(Math.max(0, a.x - 0.006), Math.max(0, a.y - 0.0065), Math.max(0, a.z - 0.009));
      for (let j = 0; j < s.uPointCount.value * 3; j++) this.pointCol[j] *= c.light; this.flares.count = 0; this.flares.commit();
    };
    w.update = function (...a) { upd.apply(this, a); for (const m of this.dynamic) { const q = m.geometry.getAttribute('iEmit'); if (q) { q.array.fill(0); q.needsUpdate = true; } } };
    w.stripMat.visible = false; if (w.dj) w.dj.visible = false; w.lamps = []; w.stripLamps = []; e.sky.visible = false; e.crowd.group.visible = false; for (const { mesh } of w.screens) mesh.visible = false;
    const D = Object.values(s).map((u) => u?.value).find((v) => v?.isDataTexture).constructor, tex = new D(new Float32Array([c.exposure, 0, 0, 1]), 1, 1, 1023, 1015); tex.needsUpdate = true;
    Object.defineProperty(f.uExposure, 'value', { get: () => tex, set() {} }); f.uGrade.value.set(...c.grade);
  };

  window.take = {
    /** Everything up to the first picture: the clips of fire and fog filmed, cloth moving, early keys already down. */
    ready(opts) {
      o = opts; o.path = o.views.map((v) => window.angle(v) ?? window.aim(v)); lab.show.allUp(); if (o.amb !== undefined) show.ambience = o.amb; if (o.hour !== undefined) e.hour = o.hour;
      if (o.bpm !== undefined) { show.doc.bpm = o.bpm; show.clock.bpm = o.bpm; }
      if (o.fine) o.fine = finer(); if (o.fire) fireOnly(o.fire); place(0);
      lab.run(1 / 30); for (let f, n = 0; (f = p.pending?.()) && n < 2000; n++) { f.develop(e.renderer, 24); lab.finish(); } if (p.pending?.()) throw new Error('the fire and fog clips never finished');
      p.onSound = (...a) => events.push([at, 'play', ...a]);
      const pre = Math.max(3, ...o.keys.map((k) => 0.5 - k[0])), n = Math.round(pre * 60); at = -n / 60; o.pre = -at; for (let i = 0; i < n; i++) { e.unseen = i < n - 12 && i % 8 !== 0; step(1 / 60); } e.unseen = false; at = 0;
      if (o.bpm !== undefined) show.clock.beat = 0;
      return o.path;
    },
    /** Pictures `i` to `j` as JPEGs. The shutter is open for half of each one. */
    shoot(i, j) {
      const out = [], T = 1 / (o.fps * o.slow), sub = o.blur;
      for (; i < j; i++) {
        place(o.frames > 1 ? i / (o.frames - 1) : 0);
        for (let q = 0; q < sub; q++) { step(q ? (0.5 / sub) * T : (1 - (0.5 * (sub - 1)) / sub) * T); g.globalAlpha = 1 / (q + 1); g.drawImage(gl, 0, 0); }
        g.globalAlpha = 1;
        if (o.label) { const z = H / 720; g.font = `600 ${28 * z}px system-ui`; const w = g.measureText(o.label).width; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(24 * z, 24 * z, w + 32 * z, 46 * z); g.fillStyle = '#fff'; g.fillText(o.label, 40 * z, 57 * z); }
        out.push(film.toDataURL('image/jpeg', 0.95).split(',')[1]);
      }
      return out;
    },
    /** The game's own sound for the same take, worked out in memory: no loudspeaker is ever opened. Returns 16-bit stereo at 48 kHz. */
    async sound() {
      const { Sound } = await import(/* @vite-ignore */ '/src/audio/sound.ts'), RATE = 48000, total = o.pre + o.frames / (o.fps * o.slow), ctx = new OfflineAudioContext(2, Math.ceil(total * RATE), RATE), go = () => OfflineAudioContext.prototype.resume.call(ctx);
      ctx.resume = () => Promise.resolve(); const real = window.AudioContext; window.AudioContext = function () { return ctx; };
      const s = new Sound(); s.setVolume(0.8); s.enable(); window.AudioContext = real;
      const settle = async () => { for (let n = -1; n !== s.cache.size; ) { n = s.cache.size; await Promise.all(s.cache.values()); for (let i = 0; i < 50; i++) await null; } };
      const still = { active: false, x: 0, z: 0, yaw: 0 }, run = (list) => { for (const [, name, ...a] of list) s[name]?.(...a); };
      // The clips are fetched before the clock starts, so nothing is late.
      s.update(e.venue, still, 1); await settle();
      const groups = new Map(); for (const v of events) { const k = Math.floor((v[0] + o.pre) * RATE / 128); if (k * 128 >= ctx.length) continue; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(v); }
      let failed = null; for (const [k, list] of groups) if (k > 0) ctx.suspend((k * 128) / RATE).then(async () => { try { run(list); s.update(e.venue, still, 1); await settle(); } catch (x) { failed ??= x; } go(); });
      const buf = await ctx.startRendering(); if (failed) throw failed;
      const from = Math.round(o.pre * RATE), n = buf.length - from, L = buf.getChannelData(0), R = buf.getChannelData(1), pcm = new Int16Array(n * 2); let peak = 0;
      for (let i = 0; i < n; i++) { const l = L[from + i], r = R[from + i]; peak = Math.max(peak, Math.abs(l), Math.abs(r)); pcm[i * 2] = Math.max(-1, Math.min(1, l)) * 32767; pcm[i * 2 + 1] = Math.max(-1, Math.min(1, r)) * 32767; }
      const b = new Uint8Array(pcm.buffer); let t = ''; for (let i = 0; i < b.length; i += 32768) t += String.fromCharCode(...b.subarray(i, i + 32768));
      return { pcm: btoa(t), peak: +peak.toFixed(3), heard: events.filter((v) => v[1] === 'play').length };
    },
  };
}
