import { useEffect, useRef } from 'react';
import type { Settings } from '../settings';
import { VENUES } from '../stages';
import { setSettings, setUi, useUi } from '../store';
import { useController, useWords } from './context';

const TICKS = 12;

function OpticalSlider({ label, value, text, min, max, step, onChange }: { label: string; value: number; text: string; min: number; max: number; step: number; onChange: (v: number) => void }) {
  const ratio = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const lit = Math.round(ratio * TICKS);
  return (
    <label className="set">
      <span className="set-label">{label}</span>
      <span className="slit">
        <span className="slit-ticks" aria-hidden="true">
          {Array.from({ length: TICKS }, (_, i) => <i key={i} className={i < lit ? 'on' : undefined} />)}
        </span>
        <input type="range" min={min} max={max} step={step} value={value} aria-label={label} aria-valuetext={text} onChange={(e) => onChange(Number(e.target.value))} />
      </span>
      <output>{text}</output>
    </label>
  );
}

function OpticalChoice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="set">
      <span className="set-label">{label}</span>
      <div className="opt-line" role="group" aria-label={label}>
        {options.map(([v, text]) => (
          <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>
        ))}
      </div>
    </div>
  );
}

const TIME_ORBIT: readonly [Settings['time'], 'timeOrbitAuto' | 'timeOrbitDawn' | 'timeDay' | 'timeOrbitDusk' | 'timeNight'][] = [
  ['auto', 'timeOrbitAuto'],
  ['dawn', 'timeOrbitDawn'],
  ['day', 'timeDay'],
  ['dusk', 'timeOrbitDusk'],
  ['night', 'timeNight'],
];

/** Opened with Escape. The show goes on behind it, so every setting is seen at once. */
export function Menu() {
  const ctl = useController(), { t, lang } = useWords(), ref = useRef<HTMLDialogElement>(null);
  const s = useUi((x) => x.settings), mode = useUi((x) => x.mode), sound = useUi((x) => x.sound), bpm = useUi((x) => x.doc.bpm), place = useUi((x) => !!VENUES[x.doc.stage.id].place), stage = useUi((x) => x.doc.stage.id);
  useEffect(() => { ref.current?.showModal(); }, []);
  const set = (p: Partial<Settings>) => setSettings(p), pc = (v: number) => `${Math.round(v * 100)}%`, close = () => setUi({ menu: false });
  return (
    <dialog ref={ref} className="menu" aria-labelledby="menu-title" onCancel={(e) => e.preventDefault()} onClose={close}>
      <svg className="menu-rays" viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="prism-ray" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#9ec8ff" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#9ec8ff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1="395" y1="0" x2="290" y2="900" stroke="rgba(158,200,255,0.22)" strokeWidth="1" />
        <line x1="395" y1="0" x2="820" y2="900" stroke="url(#prism-ray)" strokeWidth="1" />
        <polygon points="395,0 412,0 308,900 290,900" fill="rgba(158,200,255,0.035)" />
      </svg>

      <div className="menu-grid">
        <div className="menu-col-main">
          <div className="menu-kicker">01 // BEAMKEYS</div>
          <h2 id="menu-title">{VENUES[stage][lang]}</h2>
          <div className="menu-meta">{bpm} BPM</div>

          <nav className="menu-actions" aria-label="Menu">
            <button type="button" className="prism-act main" data-key="ESC" autoFocus onClick={close}>{t('resume')}</button>
            {mode === 'walk'
              ? !place && <button type="button" className="prism-act" data-key="E" onClick={() => { close(); ctl.sit(); }}>{t('sitDown')}</button>
              : <button type="button" className="prism-act" data-key="TAB" onClick={() => { close(); ctl.explore(); }}>{t('walk')}</button>}
            <button type="button" className="prism-act" data-key="M" onClick={() => setUi({ menu: false, map: true })}>{t('map')}</button>
          </nav>

          <nav className="menu-foot">
            <button type="button" onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen(); }}>{t('fullscreen')}</button>
            <button type="button" onClick={() => setUi({ lang: lang === 'en' ? 'pt' : 'en' })}>{t('language')}</button>
          </nav>
        </div>

        <div className="menu-col-opts">
          <section className="menu-sec">
            <h3><span>01 /</span> {t('timeOfDay')}</h3>
            <div className="set orbit-set" role="group" aria-label={t('timeOfDay')}>
              <span className="sr-only">{t('timeOfDay')}</span>
              <svg className="orbit-arc" viewBox="0 0 360 36" preserveAspectRatio="none" aria-hidden="true">
                <path d="M 18 30 Q 180 2 342 30" fill="none" stroke="rgba(158,200,255,0.34)" strokeWidth="1" strokeDasharray="2 4" />
              </svg>
              <div className="orbit-pts">
                {TIME_ORBIT.map(([v, k]) => (
                  <button key={v} type="button" className="orbit-pt" data-time-opt={v} aria-pressed={s.time === v} onClick={() => set({ time: v })}>
                    <i aria-hidden="true" />
                    <span>{t(k)}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="menu-sec">
            <h3><span>02 /</span> {t('picture')}</h3>
            <OpticalChoice label={t('graphics')} value={s.graphics} onChange={(graphics) => set({ graphics })} options={[['low', t('low')], ['medium', t('medium')], ['high', t('high')]]} />
            <OpticalChoice label={t('resolution')} value={s.resolution} onChange={(resolution) => set({ resolution })} options={[['auto', t('auto')], ['720', '720p'], ['1080', '1080p'], ['1440', '1440p'], ['2160', '4K']]} />
            <OpticalSlider label={t('crowdSize')} value={s.crowd} text={s.crowd === 0 ? t('nobody') : pc(s.crowd)} min={0} max={1.5} step={0.25} onChange={(crowd) => set({ crowd })} />
          </section>

          <section className="menu-sec">
            <h3><span>03 /</span> {t('soundTitle')} &amp; {t('controls')}</h3>
            <div className="set">
              <span className="set-label">{t('effectSounds')}</span>
              <div className="opt-line" role="group" aria-label={t('effectSounds')}>
                <button type="button" aria-pressed={!sound} onClick={() => setUi({ sound: false, metronome: false })}>{t('off')}</button>
                <button type="button" aria-pressed={sound} onClick={() => setUi({ sound: true })}>{t('on')}</button>
              </div>
            </div>
            <OpticalSlider label={t('volume')} value={s.volume} text={pc(s.volume)} min={0} max={1} step={0.05} onChange={(volume) => { set({ volume }); if (volume > 0 && !sound) setUi({ sound: true }); }} />
            <OpticalSlider label={t('lookSpeed')} value={s.look} text={pc(s.look)} min={0.3} max={2.5} step={0.1} onChange={(look) => set({ look })} />
          </section>
        </div>
      </div>
    </dialog>
  );
}
