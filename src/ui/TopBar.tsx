import { useEffect, useRef, useState } from 'react';
import { exportFile, importFile } from '../persist';
import { STAGE_IDS, VENUES, type CameraId } from '../stages';
import { edit, redo, resetKeys, resetStage, setBpm, setUi, tap, ui, undo, useUi } from '../store';
import { useController, useWords } from './context';

const CAMERAS: CameraId[] = ['crowd', 'wide', 'drone', 'stage'];

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return <div className="seg" role="group" aria-label={label}>{options.map(([v, text]) => <button key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>)}</div>;
}
function Check({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return <label className="check"><input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} /><i className="diamond" aria-hidden="true" /><span>{children}</span></label>;
}

function StrobeDialog({ close }: { close: () => void }) {
  const { t } = useWords(), ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="strobe-dialog" onClose={close} aria-labelledby="strobe-title">
      <div className="dialog-kicker">SIGNAL // 3 HZ LIMIT</div>
      <h2 id="strobe-title">{t('strobeTitle')}</h2>
      <p>{t('strobeText')}</p>
      <div className="buttons">
        <button className="main" autoFocus onClick={close}>{t('strobeKeep')}</button>
        <button onClick={() => { setUi({ fullStrobe: true }); close(); }}>{t('strobeOff')}</button>
      </div>
    </dialog>
  );
}

function More({ close }: { close: () => void }) {
  const ctl = useController(), { t, lang } = useWords(), s = useUi(), file = useRef<HTMLInputElement>(null), box = useRef<HTMLDivElement>(null), [ask, setAsk] = useState(false);
  useEffect(() => {
    const f = (e: PointerEvent) => { if (!ask && e.target instanceof Element && !box.current?.contains(e.target) && !e.target.closest('.more-button')) close(); };
    addEventListener('pointerdown', f);
    return () => removeEventListener('pointerdown', f);
  }, [close, ask]);
  const save = async () => {
    const url = URL.createObjectURL(await exportFile(ui().doc)), a = Object.assign(document.createElement('a'), { href: url, download: 'show.beamkeys.json' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="more" ref={box}>
      <div className="more-kicker">01 / {t('rhythm')}</div>
      <div className="field"><span>{t('quantize')}</span><Segmented label={t('quantize')} value={s.quantize} onChange={(quantize) => setUi({ quantize })} options={[['off', t('off')], ['beat', t('beat')], ['bar', t('bar')]]} /></div>
      <Check on={s.metronome} onChange={(metronome) => setUi({ metronome, ...(metronome ? { sound: true } : {}) })}>{t('metronome')}</Check>
      <Check on={s.fullStrobe} onChange={(v) => (v ? setAsk(true) : setUi({ fullStrobe: false }))}>{t('fullStrobe')}</Check>
      <Check on={!s.keyboard} onChange={(v) => setUi({ keyboard: !v })}>{t('hideKeys')}</Check>
      <hr />
      <div className="more-kicker">02 / {t('showMenu')}</div>
      <button onClick={() => void save()}>{t('exportShow')}</button>
      <button onClick={() => file.current?.click()}>{t('importShow')}</button>
      <button onClick={resetStage}>{t('resetStage')}</button>
      <button onClick={resetKeys}>{t('resetKeys')}</button>
      <hr />
      <div className="more-kicker">03 / {t('viewMenu')}</div>
      <button onClick={() => { ctl.playOpening(); close(); }}>{t('demo')}</button>
      <button onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen(); }}>{t('fullscreen')}</button>
      <button onClick={() => setUi({ lang: lang === 'en' ? 'pt' : 'en' })}>{t('language')}</button>
      <input ref={file} type="file" accept=".json,application/json" hidden onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        const doc = await importFile(f);
        if (doc) { setUi({ selection: [] }); edit(`import ${Date.now()}`, () => doc); close(); } else setUi({ notice: 'badFile' });
      }} />
      {ask && <StrobeDialog close={() => setAsk(false)} />}
    </div>
  );
}

export function TopBar() {
  const ctl = useController(), { t, lang } = useWords(), [more, setMore] = useState(false);
  const mode = useUi((s) => s.mode), camera = useUi((s) => s.camera), sound = useUi((s) => s.sound), bpm = useUi((s) => s.doc.bpm), stage = useUi((s) => s.doc.stage.id), past = useUi((s) => s.past.length), future = useUi((s) => s.future.length), tab = useUi((s) => s.tab);
  return (
    <header className="top">
      <h1 className="brand"><i className="diamond" aria-hidden="true" />Beamkeys</h1>
      <Segmented label="Mode" value={mode} onChange={(m) => (m === 'walk' ? ctl.explore() : VENUES[stage].place ? undefined : setUi({ mode: m }))} options={[['walk', t('walk')], ['play', t('play')], ['edit', t('edit')]]} />
      <span className="venue-wrap">
        <select aria-label={t('venue')} value={stage} onChange={(e) => { ctl.visit(e.target.value as typeof stage); e.target.blur(); }}>{STAGE_IDS.map((id) => <option key={id} value={id}>{VENUES[id][lang]}</option>)}</select>
      </span>
      <button className="top-act" onClick={() => setUi({ map: true })}>{t('map')}</button>
      {mode === 'edit' && <span className="pair"><button disabled={!past} onClick={undo}>{t('undo')}</button><button disabled={!future} onClick={redo}>{t('redo')}</button></span>}
      <span className="space" />
      {mode !== 'walk' && !(mode === 'edit' && tab === 'stage') && <div className="cam-slot"><Segmented label={t('camera')} value={camera} onChange={(c) => ctl.setCamera(c)} options={CAMERAS.map((c) => [c, t(c)])} /></div>}
      {mode !== 'walk' && (
        <>
          <span className="bpm"><input type="number" aria-label="BPM" min={60} max={200} value={bpm} onChange={(e) => { const v = Number(e.target.value); if (v >= 60) setBpm(v); }} /><i>BPM</i><button onPointerDown={(e) => tap(e.timeStamp)}>{t('tap')}</button></span>
          <button className={`top-act sound-btn${sound ? ' on' : ''}`} title={t('soundWhat')} aria-pressed={sound} onClick={() => setUi({ sound: !sound, ...(sound ? { metronome: false } : {}) })}>{t(sound ? 'soundOff' : 'sound')}</button>
        </>
      )}
      <button className="top-act more-button" aria-expanded={more} onClick={() => setMore(!more)}>{t('more')}</button>
      {more && <More close={() => setMore(false)} />}
    </header>
  );
}
