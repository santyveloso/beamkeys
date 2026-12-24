import { lazy, Suspense, useState, useEffect, useRef } from 'react';
import type { Settings } from '../settings';
import { VENUES } from '../stages';
import { setSettings, setUi, useUi } from '../store';
import { useController, useWords } from './context';
import { Segmented } from './TopBar';

const Character = lazy(() => import('./Character'));

function Slider({ label, value, text, min, max, step, onChange }: { label: string; value: number; text: string; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return <label className="set"><span>{label}</span><input type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} onChange={(e) => onChange(Number(e.target.value))} /><output>{text}</output></label>;
}

/** Opened with Escape. The show goes on behind it, so every setting is seen at once. */
export function Menu() {
  const [creating, create] = useState(false);
  const ctl = useController(), { t, lang } = useWords(), ref = useRef<HTMLDialogElement>(null);
  const s = useUi((x) => x.settings), mode = useUi((x) => x.mode), sound = useUi((x) => x.sound), place = useUi((x) => !!VENUES[x.doc.stage.id].place), stage = useUi((x) => x.doc.stage.id);
  useEffect(() => { ref.current?.showModal(); }, []);
  const set = (p: Partial<Settings>) => setSettings(p), pc = (v: number) => `${Math.round(v * 100)}%`, close = () => setUi({ menu: false });
  return (
    <dialog ref={ref} className="menu" aria-labelledby="menu-title" onCancel={(e) => e.preventDefault()} onClose={close}>
      <h2 id="menu-title">{VENUES[stage][lang]}</h2>
      <nav>
        <button className="main" autoFocus onClick={close}>{t('resume')}</button>
        {mode === 'walk' ? !place && <button onClick={() => { close(); ctl.sit(); }}>{t('sitDown')}</button> : <button onClick={() => { close(); ctl.explore(); }}>{t('walk')}</button>}
        <button onClick={() => setUi({ menu: false, map: true })}>{t('map')}</button>
      </nav>
      <button onClick={() => create(true)}>{t('character')}</button>
      {creating && <Suspense fallback={null}><Character close={() => create(false)} /></Suspense>}
      <section>
        <h3>{t('soundTitle')}</h3>
        <label className="set"><span>{t('effectSounds')}</span><input type="checkbox" checked={sound} onChange={(e) => setUi({ sound: e.target.checked, ...(e.target.checked ? {} : { metronome: false }) })} /></label>
        <Slider label={t('volume')} value={s.volume} text={pc(s.volume)} min={0} max={1} step={0.05} onChange={(volume) => { set({ volume }); if (volume > 0 && !sound) setUi({ sound: true }); }} />
      </section>
      <section>
        <h3>{t('picture')}</h3>
        <label className="set"><span>{t('timeOfDay')}</span><select value={s.time} onChange={(e) => set({ time: e.target.value as Settings['time'] })}>{([['auto', 'timeAuto'], ['dawn', 'timeDawn'], ['day', 'timeDay'], ['dusk', 'timeDusk'], ['night', 'timeNight']] as const).map(([v, k]) => <option key={v} value={v}>{t(k)}</option>)}</select></label>
        <div className="set"><span>{t('graphics')}</span><Segmented label={t('graphics')} value={s.graphics} onChange={(graphics) => set({ graphics })} options={[['low', t('low')], ['medium', t('medium')], ['high', t('high')]]} /></div>
        <div className="set"><span>{t('resolution')}</span><Segmented label={t('resolution')} value={s.resolution} onChange={(resolution) => set({ resolution })} options={[['auto', t('auto')], ['720', '720p'], ['1080', '1080p'], ['1440', '1440p'], ['2160', '4K']]} /></div>
        <p className="note">{t(s.resolution === 'auto' ? 'autoNote' : 'fixedNote')}</p>
        <Slider label={t('crowdSize')} value={s.crowd} text={s.crowd === 0 ? t('nobody') : pc(s.crowd)} min={0} max={1.5} step={0.25} onChange={(crowd) => set({ crowd })} />
      </section>
      <section>
        <h3>{t('controls')}</h3>
        <Slider label={t('lookSpeed')} value={s.look} text={pc(s.look)} min={0.3} max={2.5} step={0.1} onChange={(look) => set({ look })} />
      </section>
      <nav className="foot">
        <button onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen(); }}>{t('fullscreen')}</button>
        <button onClick={() => setUi({ lang: lang === 'en' ? 'pt' : 'en' })}>{t('language')}</button>
      </nav>
    </dialog>
  );
}
