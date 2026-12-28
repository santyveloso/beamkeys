/** Glue between the browser and the show: keyboard, frame loop, opening, loops and sound. */
import { Quality } from './core/quality';
import * as THREE from 'three';
import { Sound } from './audio/sound';
import { AMBIENCE_KEYS, BLACKOUT_KEY, DROP_KEY, PLAY_KEYS } from './core/keymap';
import { OPENING, OPENING_LENGTH } from './core/opening';
import { AMBIENCES } from './core/palettes';
import { StageEditor } from './editor/stageEditor';
import { getMedia } from './persist';
import { Walker } from './explore/walker';
import { EYES } from './explore/walk';
import type { Atlas } from './atlas/atlas';
import { Show } from './show';
import { Secrets } from './secrets';
import { DayClock } from './core/daytime';
import { pixelsFor, savePass, type Settings } from './settings';
import { HOUSE, TRIAL, VENUES } from './stages';
import type { StageId } from './core/types';
import type { CameraId } from './stages';
import { addTake, goVenue, isPlayable, redo, setUi, ui, undo, useUi, walkTo } from './store';

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3];
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || (t instanceof HTMLInputElement && !['checkbox', 'range', 'color', 'button', 'file'].includes(t.type)));

/** Where a place of its own sends you back to, instead of the city street. */
const isHub = (id: StageId) => TRIAL.includes(id) && !!VENUES[id].place;
export class Controller {
  readonly show: Show;
  readonly editor: StageEditor;
  readonly walker: Walker;
  private from: StageId | undefined;
  /** The town you came in from, so a door back to the city leads there again. */
  private hub: StageId = 'street';
  private travelling = false;
  private strong = false;
  private atlas: Promise<Atlas> | null = null;
  readonly sound = new Sound();
  /** On-screen keys register here and are lit directly, without going through React. */
  readonly keyEls = new Map<string, HTMLElement>();
  readonly loopEls = new Map<string, HTMLElement>();
  /** Called with the printed letter of a physical key the first time it is seen. */
  onLetter: ((code: string, letter: string) => void) | null = null;
  private lit = new Map<string, number>();
  private raf = 0;
  private last = 0;
  private openingTime = 0;
  private cue = 0;
  private introAngle = 0.55;
  private diveT = 0;
  private diveFrom = { pos: [0, 42, 82] as [number, number, number], look: [0, 3, -6] as [number, number, number], fov: 52 };
  private dirty: 'none' | 'items' | 'stage' = 'none';
  private quality = new Quality(pixelsFor('auto'));
  private off: (() => void)[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.show = new Show(canvas, ui().doc, ui().settings);
    this.editor = new StageEditor(this.show.engine, canvas);
    this.walker = new Walker(this.show.engine, canvas);
    this.walker.onStep = () => this.sound.step(this.show.engine.venue.id);
    this.walker.onDoor = (to, door) => {
      if (door && !this.travelling) void this.sound.effect('door');
      void this.travel(to === 'street' && !isHub(this.show.engine.venue.id) ? this.hub : to);
    };
    this.walker.onUnlocked = () => { if (!document.hidden) setUi({ menu: true }); };
    this.show.engine.particles.onSound = (k, x, z) => this.sound.play(k, x, z);
    this.show.onBeat = (b) => this.sound.tick(b % 4 === 0);
    this.off.push(useUi.subscribe((s, p) => this.sync(s, p)));
    const on = <K extends keyof WindowEventMap>(t: K, f: (e: WindowEventMap[K]) => void) => { addEventListener(t, f); this.off.push(() => removeEventListener(t, f)); };
    on('keydown', (e) => this.keyDown(e));
    on('keyup', (e) => this.keyUp(e));
    on('blur', () => { this.show.releaseUnlatched(); this.walker.release(); });
    on('resize', () => this.resize());
    const vis = () => { if (document.hidden) this.show.releaseUnlatched(); this.last = 0; };
    document.addEventListener('visibilitychange', vis);
    this.off.push(() => document.removeEventListener('visibilitychange', vis));
    this.show.secrets = new Secrets(this.show, this.walker, this.sound, (to) => { void this.travel(to); });
    this.applySettings();
    if (ui().mode === 'walk') {
      if (isHub(ui().doc.stage.id)) this.hub = ui().doc.stage.id;
      this.walker.load(this.show.engine.venue, ui().doc.stage.items, undefined);
      this.wire();
      this.show.engine.rig.manual = true;
      if (ui().intro === 'orbit') this.show.down('KeyQ', false, 'opening');
      else this.walker.setActive(true);
    }
    void this.loadMedia();
    this.raf = requestAnimationFrame(this.frame);
  }
  dispose() { cancelAnimationFrame(this.raf); this.show.secrets?.dispose(); this.off.forEach((f) => f()); this.editor.dispose(); this.walker.dispose(); this.sound.disable(); this.show.engine.dispose(); }

  private applySettings(p?: Settings) {
    const s = ui().settings, e = this.show.engine;
    (this.show.day ??= new DayClock()).mode = s.time;
    this.sound.setVolume(s.volume);
    this.walker.look = s.look;
    this.setPass(ui().pass);
    if (!p || p.resolution !== s.resolution) this.quality = new Quality(pixelsFor(s.resolution));
    if (!p || p.graphics !== s.graphics) e.setGraphics(s.graphics);
    if (!p || p.crowd !== s.crowd) e.crowdDensity = s.crowd;
    e.smoke = s.smoke;
    if (!p || p.resolution !== s.resolution || p.graphics !== s.graphics) this.resize();
    if (!p || p.graphics !== s.graphics || p.crowd !== s.crowd) { if (p && this.dirty === 'none') this.dirty = 'items'; this.quality.pause(1.5); }
  }
  private resize() { this.quality.fit(innerWidth * innerHeight * devicePixelRatio ** 2); this.show.engine.setSize(innerWidth, innerHeight, devicePixelRatio, this.quality.pixels); }

  private sync(s: ReturnType<typeof ui>, p: ReturnType<typeof ui>) {
    const { show } = this;
    if (s.doc !== p.doc) {
      show.doc = s.doc;
      if (s.doc.stage.id !== p.doc.stage.id) { this.dirty = 'stage'; if (!s.opening) show.ambience = HOUSE[s.doc.stage.id]; }
      else if (s.doc.stage !== p.doc.stage && this.dirty === 'none') this.dirty = 'items';
      if (s.doc.keys !== p.doc.keys) for (const c of PLAY_KEYS) if (s.doc.keys[c] !== p.doc.keys[c]) show.voices.refresh(c);
      // A loop that stops must let go of the keys it was holding.
      for (const t of p.doc.takes) { const now = s.doc.takes.find((x) => x.id === t.id); if (!now || now.muted) { show.allUp(`loop:${t.id}`); show.loops.forget(t.id); } }
    }
    if (s.pass !== p.pass) this.setPass(s.pass);
    if (s.camera !== p.camera && s.mode === 'play') show.engine.rig.go(s.camera);
    if (s.mode !== p.mode || s.tab !== p.tab) {
      if (s.mixHint) setUi({ mixHint: false });
      this.stopOpening();
      this.editor.setActive(s.mode === 'edit' && s.tab === 'stage');
      if (s.mode === 'walk' && p.mode !== 'walk') { show.keepPlaying(); if (this.dirty !== 'stage') this.walker.load(show.engine.venue, s.doc.stage.items, this.from); }
      this.walker.setActive(s.mode === 'walk');
      if (s.mode !== 'walk' && !(s.mode === 'edit' && s.tab === 'stage')) show.engine.rig.go(s.camera);
    }
    if (s.settings !== p.settings) this.applySettings(p.settings);
    const paused = s.menu || s.map || s.notice === 'gotPass';
    if (paused !== (p.menu || p.map || p.notice === 'gotPass')) {
      this.walker.pause(paused);
      if (paused) show.releaseUnlatched();
    }
    if (s.map && !p.map) void this.sound.effect('map');
    if (s.map !== p.map && !s.map) this.closeMap();
    if (s.selection !== p.selection || s.gizmo !== p.gizmo || s.snap !== p.snap) this.editor.refresh();
    if (s.sound !== p.sound) { if (s.sound) this.sound.enable(); else this.sound.disable(); }
    if (s.near === 'pass' && (s.near !== p.near || s.sound !== p.sound)) this.sound.preparePass();
    this.sound.metronome = s.metronome;
    show.quantize = s.quantize;
    show.safeStrobe = !s.fullStrobe;
    show.speed = s.speed;
    show.intensity = s.intensity;
    if (s.layersOff !== p.layersOff || s.doc.stage.id !== p.doc.stage.id) show.mixer.muted = new Set(VENUES[s.doc.stage.id].layers?.flatMap((l) => (s.layersOff.includes(l.id) ? l.groups : [])));
    show.engine.flown = s.flown; show.engine.flownStill = s.mode === 'edit' && s.tab === 'stage';
  }

  // ---- Walking ----
  /** Lets the toys of this place be heard and play the lights. */
  private wire() {
    const t = this.walker.toys; if (!t) return;
    t.play = (code, down) => { if (down) this.show.down(code, false, 'town'); else this.show.up(code, 'town'); };
    t.on = (what, i) => {
      if (!this.sound.enabled) return;
      // A scale without wrong notes: the lanterns sound good in any order.
      const note = (k: number) => 220 * 2 ** ([0, 2, 4, 7, 9][k % 5] / 12 + Math.floor(k / 5));
      void import('./secrets/kit').then(({ pluck }) => {
        if (what === 'lantern') pluck(this.sound, note(i + 3), 0.22, 2.4);
        else if (what === 'all') for (let k = 0; k < 6; k++) setTimeout(() => pluck(this.sound, note(k * 2 + 2), 0.16, 2), 150 + k * 90);
        else if (what === 'bell') { pluck(this.sound, 146.8, 0.4, 7, 'sine'); pluck(this.sound, 349.2, 0.16, 5, 'sine'); pluck(this.sound, 881, 0.07, 3, 'sine'); }
        else if (what === 'cloth') pluck(this.sound, 98, 0.35, 0.5, 'sine');
        else if (what === 'land') pluck(this.sound, 62, 0.25, 0.25, 'sine');
        else if (what === 'board' || what === 'leave') pluck(this.sound, what === 'board' ? 196 : 147, 0.2, 0.4, 'sine');
      });
      if (what === 'jet' || what === 'splash') void this.sound.effect('co2', what === 'jet' ? 0.7 : Math.min(0.8, i / 14));
    };
  }
  private setPass(on: boolean) { this.walker.vip = on; this.show.engine.world.setVip(on); }
  explore() { this.stopOpening(); setUi({ mode: 'walk' }); }
  /** Go to a place chosen from a list or the map: on foot if you are walking or there is nothing to play there. */
  visit(to: StageId) { this.stopOpening(); if (VENUES[to].place || ui().mode === 'walk') { this.explore(); void this.travel(to); } else goVenue(to); }
  /** Fetches the map the first time, then puts it in front of the venue. Null if it was closed in the meantime. */
  async openMap(): Promise<Atlas | null> {
    const a = await (this.atlas ??= import('./atlas/atlas').then(({ Atlas }) => Atlas.load(() => this.show.doc)).catch((e) => { this.atlas = null; throw e; }));
    if (!ui().map) return null;
    a.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    a.open(TRIAL.includes(ui().doc.stage.id) ? 'street' : ui().doc.stage.id, this.show.ambience);
    this.mapAmbience = this.show.ambience;
    this.show.atlas = a;
    this.show.engine.resetView();
    this.quality.pause(2.5);
    return a;
  }
  private mapAmbience = 0;
  private closeMap() {
    if (!this.show.atlas) return;
    this.show.atlas = null;
    this.show.releaseUnlatched();
    // Colours tried on the map stay on the map.
    this.show.ambience = this.mapAmbience;
    this.show.engine.resetView();
    this.quality.pause(1.5);
  }
  /** Sit down at the light desk of this place. */
  sit() { setUi({ mode: 'play', camera: 'stage', nearDesk: false }); }
  /** Fade out, swap the place while the screen is black, fade in on the other side of the door. */
  async travel(to: StageId) {
    if (this.travelling) return;
    this.travelling = true;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    setUi({ fade: true, nearDesk: false });
    await wait(280);
    this.from = ui().doc.stage.id;
    this.show.secrets?.leave(to);
    this.show.allUp();
    walkTo(to);
    if (to === 'street' || isHub(to)) this.hub = to;
    await wait(120);
    setUi({ fade: false });
    this.travelling = false;
  }

  // ---- Opening ----
  playOpening() { this.show.allUp(); this.openingTime = 0; this.cue = 0; setUi({ opening: true, mode: 'play' }); }
  stopOpening() {
    if (!ui().opening) return;
    this.show.allUp('opening');
    this.show.ambience = HOUSE[ui().doc.stage.id];
    setUi({ opening: false });
  }
  private runOpening(dt: number) {
    if (!ui().opening) return;
    this.openingTime += dt;
    for (; this.cue < OPENING.length && OPENING[this.cue].at <= this.openingTime; this.cue++) {
      const c = OPENING[this.cue];
      c.up?.forEach((k) => this.show.up(k, 'opening'));
      c.down?.forEach((k) => this.show.down(k, false, 'opening'));
      if (c.ambience !== undefined) this.show.ambience = c.ambience;
      if (c.camera) { if (this.cue === 0) this.show.engine.rig.cut(c.camera); setUi({ camera: c.camera }); }
    }
    if (this.openingTime > OPENING_LENGTH + 0.5) this.stopOpening();
  }

  // ---- Drone intro ----
  enterWorld() {
    if (ui().intro !== 'orbit') return;
    const c = this.show.engine.rig.camera;
    this.diveFrom = { pos: [c.position.x, c.position.y, c.position.z], look: [0, 3, -6], fov: c.fov };
    this.diveT = 0;
    setUi({ intro: 'dive' });
  }
  private updateIntro(dt: number) {
    const state = ui().intro;
    if (state === 'done') return;
    const cam = this.show.engine.rig.camera;
    if (state === 'orbit') {
      this.introAngle += dt * 0.14;
      const r = 88;
      cam.position.set(Math.sin(this.introAngle) * r, 42 + 4 * Math.sin(this.introAngle), -6 + Math.cos(this.introAngle) * r);
      cam.fov = 52;
      cam.up.set(0, 1, 0);
      cam.lookAt(0, 3, -6);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      return;
    }
    this.diveT = Math.min(1, this.diveT + dt / 2.2);
    const t = this.diveT, s1 = t * t * (3 - 2 * t), e = s1 * s1 * (3 - 2 * s1);
    const w = this.walker, tx = w.x, ty = w.y + EYES, tz = w.z;
    const sw = Math.sin(w.yaw), cw = Math.cos(w.yaw), cp = Math.cos(w.pitch);
    const lx = tx - sw * cp * 14, ly = ty + Math.sin(w.pitch) * 14, lz = tz - cw * cp * 14;
    const f = this.diveFrom, arc = Math.sin(t * Math.PI) * 5;
    cam.position.set(f.pos[0] + (tx - f.pos[0]) * e, f.pos[1] + (ty - f.pos[1]) * e + arc, f.pos[2] + (tz - f.pos[2]) * e);
    cam.up.set(0, 1, 0);
    cam.lookAt(f.look[0] + (lx - f.look[0]) * e, f.look[1] + (ly - f.look[1]) * e, f.look[2] + (lz - f.look[2]) * e);
    const targetFov = Math.min(95, 66 * Math.max(1, 1.45 / cam.aspect));
    cam.fov = f.fov + (targetFov - f.fov) * e;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    if (this.diveT >= 1) {
      this.show.allUp('opening');
      setUi({ intro: 'done' });
      this.walker.setActive(true);
    }
  }

  // ---- Keys ----
  press(code: string, latch = false) {
    if (ui().opening) setUi({ mixHint: true });
    this.stopOpening();
    const v = this.show.down(code, latch);
    if (ui().mixHint && new Set(this.show.voices.voices.filter((x) => !x.releasing && x.source === 'live').map((x) => x.code)).size > 1) setUi({ mixHint: false });
    return v;
  }
  release(code: string) { this.show.up(code); }

  private keyDown(e: KeyboardEvent) {
    const s = ui(), editStage = s.mode === 'edit' && s.tab === 'stage';
    if (s.intro !== 'done') {
      if (s.intro === 'orbit' && !e.repeat && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); this.enterWorld(); }
      return;
    }
    if (s.notice === 'gotPass') return;
    if (typing(e.target)) { if (e.code === 'Escape') (e.target as HTMLElement).blur(); return; }
    if (s.menu || s.map) {
      // Everything else belongs to the open window: Tab moves the focus, arrows move the sliders.
      if (e.code === 'Escape' || (e.code === 'KeyM' && s.map)) { e.preventDefault(); if (!e.repeat) setUi({ menu: false, map: false }); return; }
      // The letters written beside the first buttons of the menu.
      if (s.menu && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.code === 'KeyM') { e.preventDefault(); setUi({ menu: false, map: true }); return; }
        if (e.code === 'KeyE' && !(s.mode === 'walk' && VENUES[s.doc.stage.id].place)) { e.preventDefault(); setUi({ menu: false }); if (s.mode === 'walk') this.sit(); else this.explore(); return; }
      }
      // On the map the keys play the whole world.
      if (s.map && !e.metaKey && !e.ctrlKey && !e.altKey && (isPlayable(e.code) || AMBIENCE_KEYS.includes(e.code) || e.code === BLACKOUT_KEY)) { e.preventDefault(); if (!e.repeat) this.show.down(e.code, e.shiftKey && isPlayable(e.code)); }
      return;
    }
    if (e.metaKey || e.ctrlKey) {
      if (e.code === 'KeyZ') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (e.code === 'KeyY') { e.preventDefault(); redo(); }
      else if (e.code === 'KeyD' && editStage) { e.preventDefault(); this.editor.duplicate(); }
      return;
    }
    if (e.altKey && !isPlayable(e.code)) return;
    if (e.key.length === 1 && /^\p{L}$/u.test(e.key)) this.onLetter?.(e.code, e.key.toUpperCase());
    if (s.mode === 'walk') {
      if (e.code === 'KeyE' && s.near === 'pass') { e.preventDefault(); void this.sound.effect('pass'); savePass(); setUi({ pass: true, near: null, notice: 'gotPass' }); return; }
      if (e.code === 'KeyE' && !e.repeat && !this.travelling && this.walker.use()) { e.preventDefault(); return; }
      if (e.code === 'KeyE' && s.nearDesk) { e.preventDefault(); this.sit(); return; }
      if (e.code === 'Escape') { e.preventDefault(); if (!e.repeat) setUi({ menu: true }); return; }
      if (e.code === 'KeyM') { e.preventDefault(); if (!e.repeat && !this.travelling) setUi({ map: true }); return; }
      if (e.code === 'Tab') { e.preventDefault(); if (!e.repeat && !VENUES[s.doc.stage.id].place) this.sit(); return; }
      const step = !this.travelling && this.walker.key(e.code, true);
      if (step) e.preventDefault();
      if (AMBIENCE_KEYS.includes(e.code) && !e.repeat) this.show.down(e.code);
      // Where there are toys, the letters you do not walk with play the lights.
      else if (this.walker.toys && PLAY_KEYS.includes(e.code) && !step && !e.repeat && !this.travelling) this.show.down(e.code);
      return;
    }
    switch (e.code) {
      case 'Tab':
        if (e.shiftKey) return; // Shift+Tab still moves the focus, for keyboard and screen-reader users.
        e.preventDefault();
        if (!e.repeat) { this.show.allUp('live'); setUi({ mode: s.mode === 'play' ? 'edit' : 'play' }); }
        return;
      case 'Escape': if (s.selection.length) setUi({ selection: [] }); else if (s.opening) this.stopOpening(); else if (!e.repeat) setUi({ menu: true }); return;
      case 'Enter': if (e.target instanceof HTMLButtonElement) return; e.preventDefault(); if (!e.repeat) this.toggleRecord(); return;
      case 'ArrowLeft': case 'ArrowRight': case 'ArrowUp': case 'ArrowDown': {
        if (e.target instanceof HTMLInputElement) return;
        e.preventDefault();
        const x = e.code === 'ArrowLeft' ? -1 : e.code === 'ArrowRight' ? 1 : 0, y = e.code === 'ArrowDown' ? -1 : e.code === 'ArrowUp' ? 1 : 0;
        if (editStage && s.selection.length) { this.editor.nudge(x * 0.25, y * 0.25, e.shiftKey); return; }
        this.stopOpening();
        if (x) { const i = SPEEDS.reduce((b, v, k) => (Math.abs(v - s.speed) < Math.abs(SPEEDS[b] - s.speed) ? k : b), 0); setUi({ speed: SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, i + x))] }); }
        if (y) setUi({ intensity: Math.round(Math.min(1.5, Math.max(0.1, s.intensity + y * 0.1)) * 10) / 10 });
        return;
      }
      case 'Delete': if (editStage) { e.preventDefault(); this.editor.remove(); } return;
    }
    if (e.code === BLACKOUT_KEY && editStage && s.selection.length) { e.preventDefault(); if (!e.repeat) this.editor.remove(); return; }
    if (e.code === BLACKOUT_KEY || AMBIENCE_KEYS.includes(e.code) || isPlayable(e.code)) {
      e.preventDefault();
      if (e.repeat) return;
      if (s.mode === 'edit' && s.tab === 'keys' && PLAY_KEYS.includes(e.code)) setUi({ editKey: e.code });
      this.press(this.named(e.code), e.shiftKey && isPlayable(e.code));
    }
  }
  private keyUp(e: KeyboardEvent) {
    // macOS never reports the release of keys held together with Cmd, so let everything go.
    if (e.key === 'Meta') this.show.releaseUnlatched();
    this.walker.key(e.code, false);
    if (e.code === BLACKOUT_KEY || isPlayable(e.code)) this.release(this.named(e.code));
  }
  private named(code: string) { return this.show.secrets?.code(code) ?? code; }

  toggleRecord() {
    const { recorder, clock } = this.show;
    this.stopOpening();
    if (!recorder.recording) { recorder.start(clock.beat); setUi({ recording: true }); return; }
    const n = ui().doc.takes.reduce((m, t) => Math.max(m, Number(t.name.replace(/\D/g, '')) || 0), 0) + 1, take = recorder.stop(clock.beat, `take-${Date.now().toString(36)}`, String(n));
    setUi({ recording: false });
    if (take) addTake(take);
  }

  // ---- Media ----
  private fetching = new Set<string>();
  async loadMedia() {
    const { world } = this.show.engine;
    for (const i of ui().doc.stage.items) {
      const key = i.content;
      if (!key?.startsWith('media:') || world.hasMedia(key) || this.fetching.has(key)) continue;
      // Every edit of the stage comes through here, also while a file is still opening.
      this.fetching.add(key);
      let url = '';
      try {
        const blob = await getMedia(key).catch(() => undefined);
        if (!blob) continue;
        url = URL.createObjectURL(blob);
        if (blob.type.startsWith('video/')) {
          const v = Object.assign(document.createElement('video'), { src: url, muted: true, loop: true, playsInline: true });
          await v.play();
          world.setMedia(key, new THREE.VideoTexture(v));
        } else {
          const t = await new THREE.TextureLoader().loadAsync(url);
          t.generateMipmaps = true;
          world.setMedia(key, t);
          URL.revokeObjectURL(url);
        }
        if (this.dirty === 'none') this.dirty = 'items';
      } catch { URL.revokeObjectURL(url); } finally { this.fetching.delete(key); }
    }
  }

  // ---- Frame ----
  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    // The show never jumps ahead more than a tenth of a second; the picture size is judged by the real time.
    const real = this.last ? (now - this.last) / 1000 : 1 / 60, dt = Math.min(0.1, real);
    this.last = now;
    if (this.dirty === 'stage') { this.quality.pause(2.5); this.show.loadStage(); this.editor.reset(); void this.loadMedia(); this.walker.load(this.show.engine.venue, ui().doc.stage.items, this.from); this.wire(); if (ui().mode === 'walk') this.show.engine.rig.manual = true; }
    else if (this.dirty === 'items') { this.show.refreshStage(); this.editor.refresh(); void this.loadMedia(); }
    this.dirty = 'none';
    this.runOpening(dt);
    this.editor.update();
    if (!this.travelling) this.walker.update(dt);
    this.updateIntro(dt);
    if (this.walker.active && (this.walker.nearDesk !== ui().nearDesk || this.walker.near !== ui().near)) setUi({ nearDesk: this.walker.nearDesk, near: this.walker.near });
    // Before drawing: changing the size clears the picture.
    if (ui().settings.resolution === 'auto' && this.quality.update(real)) this.resize();
    this.sound.update(this.show.engine.venue, this.walker, ui().settings.crowd);
    this.show.frame(dt);
    if (this.sound.enabled) {
      const e = this.show.engine;
      this.sound.cables(this.show.atlas || e.flownStill ? undefined : e.world.cableLengths, dt);
    }
    if (this.sound.enabled && !this.show.isBlackout && !this.show.atlas) {
      let keys = 0, drop = false;
      for (const v of this.show.voices.voices) {
        if (v.index !== 0 || !v.age) continue;
        if (v.code === DROP_KEY && v.age === dt) drop = true;
        if (!v.releasing) keys++;
      }
      if (drop || (keys >= 4 && !this.strong)) this.sound.react(drop);
      this.strong = keys >= 4;
    }
    this.drawKeys();
  };
  private drawKeys() {
    const { show } = this, amb = AMBIENCES[show.ambience], level = new Map<string, number>();
    if (ui().ambience !== show.ambience) setUi({ ambience: show.ambience });
    for (const v of show.voices.voices) level.set(v.code, Math.max(level.get(v.code) ?? 0, v.releasing ? v.env * 0.6 : 0.55 + 0.45 * v.env));
    if (show.isBlackout) level.set(BLACKOUT_KEY, 1);
    for (const [code, el] of this.keyEls) {
      const l = Math.round((level.get(code) ?? 0) * 20) / 20;
      if (this.lit.get(code) !== l) { this.lit.set(code, l); el.style.setProperty('--on', String(l)); el.classList.toggle('lit', l > 0.3); }
      if (l > 0) { const own = show.doc.keys[code]?.layers.find((x) => x.color)?.color, i = [...code].reduce((a, c) => a + c.charCodeAt(0), 0) % amb.colors.length; el.style.setProperty('--c', own ?? (code === DROP_KEY || code === BLACKOUT_KEY ? '#ffffff' : amb.colors[i])); }
      el.classList.toggle('latched', show.voices.isLatched(code));
    }
    for (const t of show.doc.takes) this.loopEls.get(t.id)?.style.setProperty('--p', String(t.muted ? 0 : show.loops.progress(t, show.clock.beat)));
  }
  setCamera(camera: CameraId) { this.stopOpening(); setUi({ camera }); }
}
