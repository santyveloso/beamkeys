import { useRef } from 'react';
import type { Item, ItemKind } from '../core/types';
import { isFixture, isSfx } from '../core/types';
import { applyWithSymmetry } from '../editor/symmetry';
import { groupName } from '../i18n';
import { LIBRARY, newId } from '../editor/library';
import { putMedia } from '../persist';
import { setItems, setUi, ui, useUi } from '../store';
import { useController, useWords } from './context';
import { Slider } from './KeyPanel';
import { Segmented } from './TopBar';

function LibraryItem({ kind }: { kind: ItemKind }) {
  const ctl = useController(), { t } = useWords(), drag = useRef<{ x: number; y: number; on: boolean } | null>(null);
  const over = (e: React.PointerEvent) => document.elementFromPoint(e.clientX, e.clientY) instanceof HTMLCanvasElement;
  return <button className="lib" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, on: false }; }}
    onPointerMove={(e) => { const d = drag.current; if (!d) return; d.on ||= Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6; if (d.on) ctl.editor.showGhost(over(e) ? kind : null, e.clientX, e.clientY); }}
    onPointerUp={(e) => { const d = drag.current; drag.current = null; ctl.editor.showGhost(null); if (!d?.on) { ctl.editor.addDefault(kind); return; } if (over(e)) { const it = ctl.editor.place(kind, e.clientX, e.clientY); if (it) ctl.editor.add(it); } }}
    onPointerCancel={() => { drag.current = null; ctl.editor.showGhost(null); }}
    onClick={(e) => { if (e.detail === 0) ctl.editor.addDefault(kind); }}>{t(kind as 'beam')}</button>;
}

function Num({ label, value, step = 0.25, onChange }: { label: string; value: number; step?: number; onChange: (v: number) => void }) {
  return <label className="num"><span>{label}</span><input type="number" step={step} value={Math.round(value * 100) / 100} onChange={(e) => { const v = Number(e.target.value); if (e.target.value !== '' && Number.isFinite(v)) onChange(v); }} /></label>;
}

function Properties({ list }: { list: Item[] }) {
  const ctl = useController(), { t, lang } = useWords(), file = useRef<HTMLInputElement>(null), it = list[list.length - 1], one = list.length === 1, same = list.every((i) => i.kind === it.kind);
  const items = useUi((s) => s.doc.stage.items), groups = [...new Set(items.filter((i) => i.kind === it.kind).map((i) => i.group))];
  const change = (label: string, f: (i: Item) => Item) => { const s = ui(); setItems(`prop ${label}`, (l) => applyWithSymmetry(l, s.selection, s.symmetry, f)); };
  const vec = (key: 'p' | 'r' | 's', n: number, v: number) => change(`${key}${n}`, (i) => { const x = [...i[key]] as Item['p']; x[n] = v; return { ...i, [key]: x }; });
  const size: [string, number, number, number, number][] = it.kind === 'truss' ? [[t('length'), 0, 1, 30, 0.5], [t('bend'), 1, 0, 180, 1], [t('width'), 2, 0.25, 1.2, 0.05]] : it.kind === 'screen' || it.kind === 'deck' || it.kind === 'wall' ? [[t('width'), 0, 0.5, 40, 0.5], [t('height'), 1, 0.2, 20, 0.1], [t('depth'), 2, 0.1, 16, 0.1]] : it.kind === 'speaker' ? [[t('cabinets'), it.content === 'sub' ? 1 : 0, 1, it.content === 'sub' ? 4 : 18, 1]] : isSfx(it.kind) ? [[t('size'), 0, 0.2, 1.6, 0.05]] : [];
  return (
    <>
      <div className="head big"><h2>{one ? t(it.kind as 'beam') : `${list.length} ${t('selected')}`}</h2></div>
      <div className="chips"><button onClick={() => ctl.editor.duplicate()}>{t('duplicate')}</button><button onClick={() => ctl.editor.remove()}>{t('remove')}</button></div>
      {one && <div className="field"><span>{t('position')}</span><div className="nums">{['X', 'Y', 'Z'].map((a, n) => <Num key={a} label={a} value={it.p[n]} onChange={(v) => vec('p', n, v)} />)}</div></div>}
      {same && it.aim && <><Slider label={t('pan')} value={it.aim[0]} min={-180} max={180} step={1} unit="°" onChange={(v) => change('pan', (i) => ({ ...i, aim: [v, i.aim?.[1] ?? 0] }))} /><Slider label={t('tilt')} value={it.aim[1]} min={-72} max={88} step={1} unit="°" onChange={(v) => change('tilt', (i) => ({ ...i, aim: [i.aim?.[0] ?? 0, v] }))} /></>}
      {same && size.map(([label, n, min, max, step]) => <Slider key={label} label={label} value={it.s[n]} min={min} max={max} step={step} onChange={(v) => vec('s', n, v)} />)}
      {same && isFixture(it.kind) && it.kind !== 'laser' && it.kind !== 'blinder' && <div className="field"><span>{t('color')}</span><div className="chips"><button aria-pressed={!it.color} onClick={() => change('color', (i) => { const { color: _, ...rest } = i; void _; return rest; })}>{t('followAmb')}</button><label className={`swatch${it.color ? ' on' : ''}`} style={{ background: it.color }}><input type="color" aria-label={t('fixed')} value={it.color ?? '#ffffff'} onChange={(e) => change('color', (i) => ({ ...i, color: e.target.value }))} />{!it.color && t('fixed')}</label></div></div>}
      {same && it.kind === 'screen' && <div className="field"><span>{t('content')}</span><div className="chips"><button aria-pressed={!it.content?.startsWith('media:')} onClick={() => change('content', (i) => ({ ...i, content: 'show' }))}>{t('followShow')}</button><button aria-pressed={!!it.content?.startsWith('media:')} onClick={() => file.current?.click()}>{t('ownMedia')}</button></div>
        <input ref={file} type="file" accept="image/*,video/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; const key = `media:${newId('file')}`; try { await putMedia(key, f); change('content', (i) => ({ ...i, content: key })); } catch { setUi({ notice: 'saveFail' }); } }} /></div>}
      {same && (isFixture(it.kind) || isSfx(it.kind)) && <label className="field"><span>{t('group')}</span><select value={it.group} onChange={(e) => change('group', (i) => ({ ...i, group: e.target.value }))}>{groups.map((g) => <option key={g} value={g}>{groupName(lang, g)}</option>)}</select></label>}
      {one && <details><summary>{t('more')}</summary><div className="field"><span>{t('rotation')}</span><div className="nums">{['X', 'Y', 'Z'].map((a, n) => <Num key={a} label={a} step={5} value={it.r[n]} onChange={(v) => vec('r', n, v)} />)}</div></div></details>}
    </>
  );
}

export function StagePanel() {
  const { t } = useWords(), sel = useUi((s) => s.selection), items = useUi((s) => s.doc.stage.items), gizmo = useUi((s) => s.gizmo), symmetry = useUi((s) => s.symmetry), snap = useUi((s) => s.snap);
  const list = sel.map((id) => items.find((i) => i.id === id)).filter((i): i is Item => !!i);
  return (
    <div className="scroll">
      <div className="tools">
        <Segmented label="Gizmo" value={gizmo} onChange={(g) => setUi({ gizmo: g })} options={[['move', t('move')], ['rotate', t('rotate')]]} />
        <label className="check"><input type="checkbox" checked={symmetry} onChange={(e) => setUi({ symmetry: e.target.checked })} /><i className="diamond" aria-hidden="true" /><span>{t('symmetry')}</span></label>
        <label className="check"><input type="checkbox" checked={snap} onChange={(e) => setUi({ snap: e.target.checked })} /><i className="diamond" aria-hidden="true" /><span>{t('snap')}</span></label>
      </div>
      {list.length ? <Properties list={list} /> : <p className="tip">{t('selectHint')}</p>}
      <h2 className="sub">{t('library')}</h2>
      <p className="tip">{t('dragIn')}</p>
      {LIBRARY.map((g) => <div key={g.title}><h3>{t(g.title)}</h3><div className="chips">{g.kinds.map((k) => <LibraryItem key={k} kind={k} />)}</div></div>)}
    </div>
  );
}
