import { useEffect, useMemo, useState } from 'react';
import { ANIMATIONS, ANIM_BY_ID } from '../core/animations';
import { defaultKeyMap, defaultLayer } from '../core/keymap';
import type { Layer } from '../core/types';
import { isFixture, isSfx } from '../core/types';
import { groupName } from '../i18n';
import { setBinding, useUi } from '../store';
import { useController, useWords } from './context';

export function Slider({ label, value, min, max, step, unit = '', onChange }: { label: string; value: number; min: number; max: number; step: number; unit?: string; onChange: (v: number) => void }) {
  const pct = `${Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100))}%`;
  return <label className="slider" style={{ '--pct': pct } as React.CSSProperties}><span>{label}</span><input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} /><output>{Math.round(value * 100) / 100}{unit}</output></label>;
}

function AnimPicker({ value, onPick }: { value?: string; onPick: (id: string) => void }) {
  const { t, lang } = useWords();
  return <div className="anims">{([['move', 'movement'], ['light', 'light'], ['sfx', 'effects']] as const).map(([type, title]) => (
    <div key={type}><h3>{t(title)}</h3><div className="chips">{ANIMATIONS.filter((a) => a.type === type).map((a) => <button key={a.id} aria-pressed={a.id === value} onClick={() => onPick(a.id)}>{a[lang]}</button>)}</div></div>
  ))}</div>;
}

function LayerEditor({ code, index, layer, only }: { code: string; index: number; layer: Layer; only: boolean }) {
  const { t, lang } = useWords(), items = useUi((s) => s.doc.stage.items), [picking, setPicking] = useState(false), [more, setMore] = useState(false), anim = ANIM_BY_ID.get(layer.anim)!;
  const groups = useMemo(() => [...new Set(items.filter((i) => (anim.sfx ? i.kind === anim.sfx : isFixture(i.kind) && anim.kinds.includes(i.kind)) && (isFixture(i.kind) || isSfx(i.kind))).map((i) => i.group))].sort(), [items, anim]);
  const set = (part: Partial<Layer>, label: string) => setBinding(`${code}${index}${label}`, code, (b) => ({ layers: b.layers.map((l, i) => (i === index ? { ...l, ...part } : l)) }));
  return (
    <article className="layer">
      <div className="head">
        <button className="anim" aria-expanded={picking} onClick={() => setPicking(!picking)}>{anim[lang]}</button>
        {!only && <button className="quiet" onClick={() => setBinding(`${code} remove ${Date.now()}`, code, (b) => ({ layers: b.layers.filter((_, i) => i !== index) }))}>{t('remove')}</button>}
      </div>
      {picking && <AnimPicker value={layer.anim} onPick={(id) => { const d = defaultLayer(id); set({ anim: id, attack: d.attack, release: d.release, groups: [] }, 'anim'); setPicking(false); }} />}
      <Slider label={t('speed')} value={layer.speed} min={0.25} max={4} step={0.05} unit="×" onChange={(speed) => set({ speed }, 'speed')} />
      <Slider label={t('size')} value={layer.size} min={0.2} max={2} step={0.05} unit="×" onChange={(size) => set({ size }, 'size')} />
      <div className="field"><span>{t('color')}</span><div className="chips"><button aria-pressed={!layer.color} onClick={() => set({ color: null }, 'color')}>{t('followAmb')}</button><label className={`swatch${layer.color ? ' on' : ''}`} style={{ background: layer.color ?? undefined }}><input type="color" aria-label={t('fixed')} value={layer.color ?? '#ff3b6b'} onChange={(e) => set({ color: e.target.value }, 'color')} />{!layer.color && t('fixed')}</label></div></div>
      {groups.length > 1 && <div className="field"><span>{t('where')}</span><div className="chips"><button aria-pressed={!layer.groups.length} onClick={() => set({ groups: [] }, 'groups')}>{t('all')}</button>{groups.map((g) => <button key={g} aria-pressed={layer.groups.includes(g)} onClick={() => set({ groups: layer.groups.includes(g) ? layer.groups.filter((x) => x !== g) : [...layer.groups, g] }, `groups${g}`)}>{groupName(lang, g)}</button>)}</div></div>}
      <button className="quiet" aria-expanded={more} onClick={() => setMore(!more)}>{t(more ? 'less' : 'more')}</button>
      {more && <><Slider label={t('attack')} value={layer.attack} min={0} max={3} step={0.01} unit=" s" onChange={(attack) => set({ attack }, 'attack')} /><Slider label={t('release')} value={layer.release} min={0.05} max={5} step={0.05} unit=" s" onChange={(release) => set({ release }, 'release')} /></>}
    </article>
  );
}

export function KeyPanel() {
  const ctl = useController(), { t } = useWords(), code = useUi((s) => s.editKey), binding = useUi((s) => s.doc.keys[s.editKey]), [adding, setAdding] = useState(false), [playing, setPlaying] = useState(false), layers = binding?.layers ?? [];
  // The preview keeps running while you change sliders, and stops when you pick another key.
  useEffect(() => { if (!playing) return; ctl.show.down(code, false, 'preview'); return () => ctl.show.up(code, 'preview'); }, [ctl, code, playing]);
  useEffect(() => setPlaying(false), [code]);
  return (
    <div className="scroll">
      <p className="tip">{t('pickKey')} {t('swapHint')}</p>
      <div className="head big"><h2>{code.replace('Key', '')}</h2><button className="main" aria-pressed={playing} onClick={() => setPlaying(!playing)}>{t(playing ? 'stopPreview' : 'preview')}</button></div>
      {!layers.length && <p className="tip">{t('nothing')}</p>}
      {layers.map((l, i) => <LayerEditor key={`${code}${i}${l.anim}`} code={code} index={i} layer={l} only={false} />)}
      {adding ? <AnimPicker onPick={(id) => { setBinding(`${code} add ${Date.now()}`, code, (b) => ({ layers: [...b.layers, defaultLayer(id)] })); setAdding(false); }} /> : layers.length < 8 && <button onClick={() => setAdding(true)}>{t('addAnim')}</button>}
      <button className="quiet" onClick={() => setBinding(`${code} reset ${Date.now()}`, code, () => defaultKeyMap()[code])}>{t('resetKey')}</button>
    </div>
  );
}
