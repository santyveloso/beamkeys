/** Direct editing in the 3D view: picking, dragging, gizmo, orbit camera, snapping and mirrored edits. */
import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import type { Item, ItemKind, Vec3 } from '../core/types';
import { itemBox } from '../render/collide';
import type { Engine } from '../render/engine';
import { alongTruss, eulerOf, quatOf } from '../stages/kit';
import { endGesture, setItems, setUi, ui } from '../store';
import { HANGS, newId, newItem } from './library';

const GRID = 0.25, ACCENT = 0xffb648;
const round = (v: number) => Math.round(v * 1000) / 1000;
/** The same item reflected across the centre line of the stage. */
export const mirrored = (i: Item): Item => ({ ...i, p: [round(-i.p[0]), i.p[1], i.p[2]], r: [i.r[0], round(-i.r[1]), round(-i.r[2])], ...(i.aim ? { aim: [round(-i.aim[0]), i.aim[1]] as [number, number] } : {}) });

/** The item standing at the mirror position, if the stage has one. */
export function partnerOf(items: readonly Item[], it: Item): Item | undefined {
  if (Math.abs(it.p[0]) < 0.05) return undefined;
  return items.find((o) => o.id !== it.id && o.kind === it.kind && Math.abs(o.p[0] + it.p[0]) < 0.06 && Math.abs(o.p[1] - it.p[1]) < 0.06 && Math.abs(o.p[2] - it.p[2]) < 0.06);
}
/** Changes the given items and, when symmetry is on, reflects the result onto their partners. */
export function applyWithSymmetry(items: Item[], ids: readonly string[], symmetry: boolean, change: (i: Item) => Item): Item[] {
  const next = new Map<string, Item>(), byId = new Map(items.map((i) => [i.id, i]));
  for (const id of [...ids].reverse()) {
    const it = byId.get(id);
    if (!it || next.has(id)) continue;
    const pal = symmetry ? partnerOf(items, it) : undefined, out = change(it);
    next.set(id, out);
    if (pal) { const m = mirrored(out); next.set(pal.id, { ...m, id: pal.id, group: pal.group, ...(pal.content !== undefined || m.content !== undefined ? { content: m.content } : {}) }); }
  }
  return items.map((i) => next.get(i.id) ?? i);
}

export class StageEditor {
  private active = false;
  private gizmo: TransformControls;
  private pivot = new THREE.Object3D();
  private outline = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: ACCENT, depthTest: false, transparent: true, opacity: 0.95 }));
  private ghost = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.5 }));
  private marquee: HTMLElement;
  private target = new THREE.Vector3(0, 6, -3);
  private dist = 40;
  private yaw = 0.35;
  private pitch = 0.22;
  private pointers = new Map<number, { x: number; y: number }>();
  private action: null | { kind: 'orbit' | 'pan' | 'box' | 'drag'; x: number; y: number; moved: boolean; id?: string; start?: Map<string, Item>; plane?: THREE.Plane; from?: THREE.Vector3 } = null;
  private grab: { start: Item[]; pos: THREE.Vector3; quat: THREE.Quaternion } | null = null;
  private ray = new THREE.Raycaster();
  private off: (() => void)[] = [];

  constructor(private engine: Engine, private canvas: HTMLCanvasElement) {
    this.gizmo = new TransformControls(engine.rig.camera, canvas);
    this.gizmo.setSize(0.8);
    this.gizmo.enabled = false;
    this.gizmo.addEventListener('dragging-changed', (e) => {
      if (e.value) this.grab = { start: ui().doc.stage.items, pos: this.pivot.position.clone(), quat: this.pivot.quaternion.clone() };
      else { this.grab = null; endGesture(); this.refresh(); }
    });
    this.gizmo.addEventListener('objectChange', () => this.fromGizmo());
    this.marquee = Object.assign(document.createElement('div'), { className: 'marquee' });
    document.body.append(this.marquee);
    const on = <K extends keyof HTMLElementEventMap>(t: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => { canvas.addEventListener(t, f, o); this.off.push(() => canvas.removeEventListener(t, f)); };
    on('pointerdown', (e) => this.down(e));
    on('pointermove', (e) => this.move(e));
    on('pointerup', (e) => this.up(e));
    on('pointercancel', (e) => this.up(e));
    on('contextmenu', (e) => { if (this.active) e.preventDefault(); });
    on('wheel', (e) => { if (!this.active) return; e.preventDefault(); this.dist = Math.min(110, Math.max(1.6, this.dist * Math.exp(e.deltaY * 0.0012))); }, { passive: false });
  }
  dispose() { this.off.forEach((f) => f()); this.gizmo.dispose(); this.marquee.remove(); }

  setActive(on: boolean) {
    this.active = on;
    this.gizmo.enabled = on;
    this.engine.rig.manual = on;
    this.engine.workLight = on ? 1 : 0;
    this.engine.overlay.clear();
    if (on) { this.engine.overlay.add(this.pivot, this.outline, this.ghost, this.gizmo.getHelper()); this.ghost.visible = false; this.reset(); }
  }
  reset() {
    const club = this.engine.venue.id === 'club';
    this.target.set(0, club ? 2.4 : 7, club ? 1 : -3);
    this.dist = club ? 13 : 40;
    this.yaw = 0.35;
    this.pitch = 0.2;
    this.refresh();
  }
  private get items() { return ui().doc.stage.items; }
  private get selected() { const s = new Set(ui().selection); return this.items.filter((i) => s.has(i.id)); }

  /** Camera follows the orbit while editing. */
  update() {
    if (!this.active) return;
    const c = this.engine.rig.camera, cp = Math.cos(this.pitch);
    c.position.set(this.target.x + Math.sin(this.yaw) * cp * this.dist, Math.max(0.3, this.target.y + Math.sin(this.pitch) * this.dist), this.target.z + Math.cos(this.yaw) * cp * this.dist);
    const r = this.engine.venue.room;
    if (r) { c.position.x = Math.min(r.half - 0.6, Math.max(-r.half + 0.6, c.position.x)); c.position.y = Math.min(r.height - 0.4, c.position.y); c.position.z = Math.min(r.front - 0.6, Math.max(r.back + 0.6, c.position.z)); }
    c.fov = 46;
    c.lookAt(this.target);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }

  // ---- Selection drawing ----
  private lines(list: Item[], to: THREE.LineSegments) {
    const v: number[] = [], q = new THREE.Quaternion(), p = new THREE.Vector3(), w = new THREE.Vector3();
    for (const i of list) {
      if (i.kind === 'truss') {
        const n = i.s[1] ? 14 : 1, h = i.s[2] / 2 + 0.06, pts: THREE.Vector3[][] = [];
        for (let k = 0; k <= n; k++) { alongTruss(i, k / n, p, q); pts.push([[h, h], [h, -h], [-h, -h], [-h, h]].map(([y, z]) => new THREE.Vector3(0, y, z).applyQuaternion(q).add(p))); }
        for (let k = 0; k < n; k++) for (let c = 0; c < 4; c++) v.push(...pts[k][c].toArray(), ...pts[k + 1][c].toArray());
        for (const e of [pts[0], pts[n]]) for (let c = 0; c < 4; c++) v.push(...e[c].toArray(), ...e[(c + 1) % 4].toArray());
        continue;
      }
      const b = itemBox(i), e = new THREE.EdgesGeometry(new THREE.BoxGeometry(b.size[0] + 0.08, b.size[1] + 0.08, b.size[2] + 0.08)), a = e.getAttribute('position');
      quatOf(i.r, q);
      for (let k = 0; k < a.count; k++) { w.fromBufferAttribute(a, k).add(p.set(...b.offset)).applyQuaternion(q); v.push(w.x + i.p[0], w.y + i.p[1], w.z + i.p[2]); }
      e.dispose();
    }
    to.geometry.dispose();
    to.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    to.frustumCulled = false;
    to.visible = v.length > 0;
  }
  refresh() {
    if (!this.active) return;
    const sel = this.selected, s = ui();
    this.lines(sel, this.outline);
    this.gizmo.setMode(s.gizmo === 'move' ? 'translate' : 'rotate');
    this.gizmo.setSpace(s.gizmo === 'move' ? 'world' : 'local');
    this.gizmo.setTranslationSnap(s.snap ? GRID : null);
    this.gizmo.setRotationSnap(s.snap ? (5 * Math.PI) / 180 : null);
    if (this.grab) return;
    if (!sel.length) { this.gizmo.detach(); return; }
    this.pivot.position.set(0, 0, 0);
    for (const i of sel) this.pivot.position.add(new THREE.Vector3(...i.p).multiplyScalar(1 / sel.length));
    if (sel.length === 1) quatOf(sel[0].r, this.pivot.quaternion); else this.pivot.quaternion.identity();
    this.gizmo.attach(this.pivot);
  }
  private fromGizmo() {
    const g = this.grab;
    if (!g) return;
    const s = ui(), turn = this.pivot.quaternion.clone().multiply(g.quat.clone().invert()), d = this.pivot.position.clone().sub(g.pos), rotate = s.gizmo === 'rotate';
    setItems('gizmo', () => applyWithSymmetry(g.start, s.selection, s.symmetry, (i) => {
      if (!rotate) return { ...i, p: [round(i.p[0] + d.x), round(Math.max(0, i.p[1] + d.y)), round(i.p[2] + d.z)] };
      const p = new THREE.Vector3(...i.p).sub(g.pos).applyQuaternion(turn).add(g.pos);
      return { ...i, p: [round(p.x), round(p.y), round(p.z)], r: eulerOf(turn.clone().multiply(quatOf(i.r).clone())) };
    }));
  }

  // ---- Picking ----
  private aim(x: number, y: number) {
    const r = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), this.engine.rig.camera);
    return this.ray.ray;
  }
  /** Item under the pointer. Small fixtures get a little extra room and win over the truss behind them. */
  pick(x: number, y: number): Item | null {
    const ray = this.aim(x, y), q = new THREE.Quaternion(), p = new THREE.Vector3(), hit = new THREE.Vector3(), box = new THREE.Box3();
    let best: Item | null = null, score = 1e9;
    for (const i of this.items) {
      let t = -1;
      if (i.kind === 'truss') {
        const n = Math.max(2, Math.ceil(i.s[0] / i.s[2])), r2 = (i.s[2] * 0.7) ** 2;
        for (let k = 0; k <= n; k++) { alongTruss(i, k / n, p, q); if (ray.distanceSqToPoint(p) < r2) { const d = p.sub(ray.origin).dot(ray.direction); if (d > 0 && (t < 0 || d < t)) t = d; } }
      } else {
        const b = itemBox(i), small = Math.max(...b.size) < 1.2;
        quatOf(i.r, q).invert();
        const o = ray.origin.clone().sub(p.set(...i.p)).applyQuaternion(q), d = ray.direction.clone().applyQuaternion(q), grow = small ? 0.12 + 0.004 * o.length() : 0.02;
        box.setFromCenterAndSize(p.set(...b.offset), new THREE.Vector3(...b.size)).expandByScalar(grow);
        if (!box.containsPoint(o) && new THREE.Ray(o, d).intersectBox(box, hit)) t = hit.distanceTo(o) - (small ? 1.5 : 0);
      }
      if (t > -1.5 && t !== -1 && t < score) { score = t; best = i; }
    }
    return best;
  }
  /** Where something dropped at this point of the screen should go: under a truss, on a deck, or on the floor. */
  place(kind: ItemKind, x: number, y: number): Item | null {
    const ray = this.aim(x, y), p = new THREE.Vector3(), q = new THREE.Quaternion(), snap = (v: number) => (ui().snap ? Math.round(v / GRID) * GRID : v);
    if (HANGS.includes(kind)) {
      let best: { d: number; pos: THREE.Vector3; quat: THREE.Quaternion } | null = null;
      for (const t of this.items) if (t.kind === 'truss') {
        const n = Math.max(2, Math.round(t.s[0] / GRID));
        for (let k = 0; k <= n; k++) { alongTruss(t, k / n, p, q); const d = Math.sqrt(ray.distanceSqToPoint(p)); if (d < t.s[2] && (!best || d < best.d)) best = { d, pos: p.clone().add(new THREE.Vector3(0, -t.s[2] / 2 - 0.04, 0).applyQuaternion(q)), quat: q.clone() }; }
      }
      if (best) return { ...newItem(kind, best.pos.toArray().map(round) as Vec3, true), r: eulerOf(best.quat) };
    }
    let t = ray.direction.y < -1e-3 ? -ray.origin.y / ray.direction.y : 60, top = 0;
    for (const d of this.items) if (d.kind === 'deck') {
      const h = d.p[1] + d.s[1] / 2, k = (h - ray.origin.y) / ray.direction.y;
      if (k > 0 && k < t && Math.abs(ray.origin.x + ray.direction.x * k - d.p[0]) < d.s[0] / 2 && Math.abs(ray.origin.z + ray.direction.z * k - d.p[2]) < d.s[2] / 2) { t = k; top = h; }
    }
    if (t > 140) return null;
    ray.at(t, p);
    const it = newItem(kind, [round(snap(p.x)), round(top), round(snap(p.z))], false), lift = kind === 'truss' ? 6 : kind === 'screen' ? it.s[1] / 2 + 1 : kind === 'deck' || kind === 'wall' ? it.s[1] / 2 : kind === 'strobe' ? 0.25 : kind === 'blinder' ? 0.55 : kind === 'laser' ? 0.15 : 0;
    it.p[1] = round(it.p[1] + lift);
    return it;
  }
  showGhost(kind: ItemKind | null, x = 0, y = 0) { const it = kind && this.place(kind, x, y); this.lines(it ? [it] : [], this.ghost); }
  add(it: Item) {
    const lights = this.items.filter((i) => HANGS.includes(i.kind)).length, s = ui(), twin = s.symmetry && Math.abs(it.p[0]) > 0.3;
    if (HANGS.includes(it.kind) && lights + (twin ? 2 : 1) > 254) { setUi({ notice: 'tooMany' }); return; }
    setItems(`add ${it.id}`, (l) => [...l, it, ...(twin ? [{ ...mirrored(it), id: newId(it.kind) }] : [])]);
    setUi({ selection: [it.id] });
  }
  /** Clicked in the library instead of dragged: goes to the front of the stage. */
  addDefault(kind: ItemKind) {
    const v = this.engine.venue, deck = this.items.find((i) => i.kind === 'deck'), top = deck ? deck.p[1] + deck.s[1] / 2 : 0, z = deck ? deck.p[2] + deck.s[2] / 2 - 1.2 : v.rig.cz + 2, it = newItem(kind, [2, top, z], false);
    if (kind === 'truss') it.p = [0, v.rig.cy - 1, z]; else if (kind === 'screen') it.p[1] += it.s[1] / 2 + 0.5; else if (kind === 'deck' || kind === 'wall') it.p[1] += it.s[1] / 2; else if (kind === 'strobe' || kind === 'blinder') it.p[1] += 0.55;
    this.add(it);
  }

  // ---- Commands ----
  private targets() { const s = ui(), ids = new Set(s.selection); if (s.symmetry) for (const i of this.selected) { const p = partnerOf(this.items, i); if (p) ids.add(p.id); } return ids; }
  remove() { const ids = this.targets(); if (!ids.size) return; setUi({ selection: [] }); setItems(`remove ${Date.now()}`, (l) => l.filter((i) => !ids.has(i.id))); }
  duplicate() {
    const s = ui(), sel = this.selected, copies: Item[] = [], picked: string[] = [], done = new Set<string>();
    for (const i of sel) {
      if (done.has(i.id)) continue;
      const pal = s.symmetry ? partnerOf(this.items, i) : undefined, step = i.p[0] < 0 ? -1 : 1, c: Item = { ...i, id: newId(i.kind), p: [round(i.p[0] + step), i.p[1], i.p[2]] };
      copies.push(c); picked.push(c.id);
      if (pal) { copies.push({ ...mirrored(c), id: newId(i.kind) }); done.add(pal.id); }
    }
    if (this.items.filter((i) => HANGS.includes(i.kind)).length + copies.filter((i) => HANGS.includes(i.kind)).length > 254) { setUi({ notice: 'tooMany' }); return; }
    if (copies.length) { setItems(`duplicate ${Date.now()}`, (l) => [...l, ...copies]); setUi({ selection: picked }); }
  }
  nudge(dx: number, d: number, vertical: boolean) { const s = ui(); setItems('nudge', (l) => applyWithSymmetry(l, s.selection, s.symmetry, (i) => ({ ...i, p: [round(i.p[0] + dx), round(Math.max(0, i.p[1] + (vertical ? d : 0))), round(i.p[2] - (vertical ? 0 : d))] }))); }

  // ---- Pointer ----
  private down(e: PointerEvent) {
    if (!this.active || (this.gizmo.dragging || this.gizmo.axis)) return;
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const base = { x: e.clientX, y: e.clientY, moved: false };
    if (e.button === 2 || e.button === 1 || this.pointers.size > 1) { this.action = { ...base, kind: 'pan' }; return; }
    const hit = this.pick(e.clientX, e.clientY), s = ui();
    if (!hit) { this.action = { ...base, kind: e.shiftKey ? 'box' : 'orbit' }; return; }
    if (e.shiftKey) { setUi({ selection: s.selection.includes(hit.id) ? s.selection.filter((i) => i !== hit.id) : [...s.selection, hit.id] }); this.action = null; return; }
    const already = s.selection.includes(hit.id);
    if (!already) setUi({ selection: [hit.id] });
    // Low camera angles move things across the picture; high ones move them over the floor.
    const n = Math.abs(this.engine.rig.camera.getWorldDirection(new THREE.Vector3()).y) > 0.45 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, new THREE.Vector3(...hit.p)), from = this.aim(e.clientX, e.clientY).intersectPlane(plane, new THREE.Vector3());
    this.action = { ...base, kind: already && from ? 'drag' : 'orbit', id: hit.id, plane, from: from ?? undefined, start: new Map(this.items.map((i) => [i.id, i])) };
  }
  private move(e: PointerEvent) {
    const a = this.action, last = this.pointers.get(e.pointerId);
    if (!this.active || !a || !last) return;
    const dx = e.clientX - last.x, dy = e.clientY - last.y;
    if (!a.moved && Math.hypot(e.clientX - a.x, e.clientY - a.y) < 4) return;
    a.moved = true;
    if (this.pointers.size === 2) {
      const o = [...this.pointers].find(([k]) => k !== e.pointerId)![1];
      this.dist = Math.min(110, Math.max(1.6, (this.dist * Math.hypot(last.x - o.x, last.y - o.y)) / Math.max(10, Math.hypot(e.clientX - o.x, e.clientY - o.y))));
    }
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (a.kind === 'orbit') { this.yaw -= dx * 0.005; this.pitch = Math.min(1.5, Math.max(-0.25, this.pitch + dy * 0.004)); }
    else if (a.kind === 'pan') { const k = this.dist * 0.0014; this.target.x -= Math.cos(this.yaw) * dx * k; this.target.z += Math.sin(this.yaw) * dx * k; this.target.y = Math.min(35, Math.max(0, this.target.y + dy * k)); }
    else if (a.kind === 'box') Object.assign(this.marquee.style, { display: 'block', left: `${Math.min(a.x, e.clientX)}px`, top: `${Math.min(a.y, e.clientY)}px`, width: `${Math.abs(a.x - e.clientX)}px`, height: `${Math.abs(a.y - e.clientY)}px` });
    else {
      const to = this.aim(e.clientX, e.clientY).intersectPlane(a.plane!, new THREE.Vector3());
      if (!to || to.distanceTo(a.from!) > 150) return;
      const s = ui(), d = to.sub(a.from!), g = (v: number) => (s.snap ? Math.round(v / GRID) * GRID : v);
      setItems('drag', () => applyWithSymmetry([...a.start!.values()], s.selection, s.symmetry, (i) => ({ ...i, p: [round(i.p[0] + g(d.x)), round(Math.max(0, i.p[1] + g(d.y))), round(i.p[2] + g(d.z))] })));
    }
  }
  private up(e: PointerEvent) {
    const a = this.action;
    this.pointers.delete(e.pointerId);
    if (!this.active || !a) return;
    if (a.kind === 'box') {
      this.marquee.style.display = 'none';
      if (a.moved) {
        const r = this.canvas.getBoundingClientRect(), x0 = Math.min(a.x, e.clientX), x1 = Math.max(a.x, e.clientX), y0 = Math.min(a.y, e.clientY), y1 = Math.max(a.y, e.clientY), v = new THREE.Vector3();
        setUi({ selection: this.items.filter((i) => { v.set(...i.p).project(this.engine.rig.camera); const x = r.left + (v.x * 0.5 + 0.5) * r.width, y = r.top + (0.5 - v.y * 0.5) * r.height; return v.z < 1 && x > x0 && x < x1 && y > y0 && y < y1; }).map((i) => i.id) });
      }
    } else if (a.kind === 'orbit' && !a.moved && !a.id) setUi({ selection: [] });
    if (a.kind === 'drag') endGesture();
    this.action = null;
  }
}
