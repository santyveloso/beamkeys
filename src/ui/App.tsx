import { useCallback, useEffect, useRef, useState } from 'react';
import { Controller } from '../controller';
import { tr } from '../i18n';
import { connectMcpBridge } from '../mcpBridge';
import { exportFile } from '../persist';
import { setUi, startAutosave, useUi } from '../store';
import { VENUES } from '../stages';
import { DOORS } from '../stages/doors';
import { AppContext } from './context';
import { Keyboard } from './Keyboard';
import { Menu } from './Menu';
import { KeyPanel } from './KeyPanel';
import { StagePanel } from './StagePanel';
import { VipPickup } from './VipPickup';
import { WorldMap } from './WorldMap';
import { Segmented, TopBar } from './TopBar';
import { POSES } from '../core/flown';

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null), [ctl, setCtl] = useState<Controller | null>(null), [broken, setBroken] = useState(false);
  const { mode, intro, tab, lang, keyboard, notice, opening, mixHint, fade, nearDesk, near, menu, map, flown, layersOff } = useUi(), layers = useUi((s) => VENUES[s.doc.stage.id].layers), place = useUi((s) => !!VENUES[s.doc.stage.id].place), toys = useUi((s) => !!VENUES[s.doc.stage.id].toys), hung = useUi((s) => !!VENUES[s.doc.stage.id].hung), t = tr(lang);
  useEffect(() => {
    let c: Controller;
    try { c = new Controller(canvas.current!); } catch (e) { console.error(e); setBroken(true); return; }
    setCtl(c);
    // Hook for tools/e2e.mjs; only present when the address ends in ?test.
    if (location.search === '?test') (window as unknown as Record<string, unknown>).beamkeysTest = { ctl: c, doors: DOORS, store: useUi.getState, exportFile, select: (id: string) => setUi({ selection: [id] }) };
    const offMcp = connectMcpBridge(c);
    return () => { offMcp?.(); c.dispose(); };
  }, []);
  useEffect(() => startAutosave(() => setUi({ notice: 'saveFail' })), []);
  useEffect(() => { document.documentElement.lang = lang === 'pt' ? 'pt-PT' : 'en'; }, [lang]);
  useEffect(() => { if (!notice || notice === 'gotPass') return; const id = setTimeout(() => setUi({ notice: null }), 5000); return () => clearTimeout(id); }, [notice]);
  // Buttons give the keyboard back to the show after a mouse click. An open window keeps it: Enter must reach its safe answer.
  const unfocus = useCallback((e: React.PointerEvent) => { if (!(e.target instanceof Element) || e.target.closest('input[type=number],input[type=text],select')) return; requestAnimationFrame(() => { const a = document.activeElement; if (a instanceof HTMLElement && a.matches('button, input[type=range], input[type=checkbox]') && !a.closest('dialog')) a.blur(); }); }, []);

  return (
    <div className={`app ${mode} tab-${tab}${map ? ' mapped' : ''}${menu ? ' menu-open' : ''}${intro !== 'done' ? ' intro-active' : ''}`} onPointerUp={unfocus}>
      <canvas ref={canvas} aria-label="Concert stage" />
      {broken && <p className="broken" role="alert">{t('noWebgl')}</p>}
      {ctl && (
        <AppContext.Provider value={ctl}>
          {intro !== 'done' && (
            <div className={`intro-overlay${intro === 'dive' ? ' fading' : ''}`}>
              <p className="intro-kicker">{t('introPlace')}</p>
              <h2 className="intro-title">BEAMKEYS</h2>
              <button type="button" className="intro-btn main" onClick={() => ctl.enterWorld()}>
                {t('enterWorld')} <kbd>ENTER</kbd>
              </button>
            </div>
          )}
          <TopBar />
          {mode === 'play' && layers && <div className="flown" role="group" aria-label={t('layers')}><span>{t('layers')}</span>{layers.map((l) => { const on = !layersOff.includes(l.id); return <button key={l.id} className="layer" aria-pressed={on} onClick={(e) => { setUi({ layersOff: on ? [...layersOff, l.id] : layersOff.filter((x) => x !== l.id) }); e.currentTarget.blur(); }}>{l[lang]}</button>; })}</div>}
          {mode === 'play' && hung && <div className="flown"><span>{t('cables')}</span><Segmented label={t('cables')} value={flown} onChange={(f) => setUi({ flown: f })} options={POSES.map((p) => [p, t(`hang_${p}`)])} /></div>}
          {mode === 'edit' && <aside className="panel">
            <div className="tabs" role="tablist">
              {(['keys', 'stage'] as const).map((x) => <button key={x} role="tab" aria-selected={tab === x} onClick={() => setUi({ tab: x })}>{t(x === 'keys' ? 'keysTab' : 'stageTab')}</button>)}
            </div>
            {tab === 'keys' ? <KeyPanel /> : <StagePanel />}
          </aside>}
          {mode === 'walk' && notice !== 'gotPass' && <><p className={`hint walk${nearDesk || near ? ' near' : ''}`}>{near === 'pass' ? <><kbd>E</kbd> {t('takePass')}</> : near === 'rope' ? <>{t('needPass')}{nearDesk && <> <kbd>E</kbd> {t('sitDown')}</>}</> : near === 'high' ? t('offer_high') : near ? <><kbd>E</kbd> {t(`offer_${near}`)}</> : nearDesk ? <><kbd>E</kbd> {t('sitDown')}</> : t(toys ? 'walkHintToys' : place ? 'walkHint' : 'walkHintDesk')}</p><i className="aim" /></>}
          {menu && <Menu />}
          {map && <WorldMap />}
          <div className={`fade${fade ? ' on' : ''}`} />
          {(opening || mixHint) && <p className="hint">{t(opening ? 'opening' : 'mix')}</p>}
          {(mode === 'play' ? keyboard : mode === 'edit' && tab === 'keys') && <Keyboard />}
          {notice === 'gotPass' ? <VipPickup /> : notice && <p className="notice" role="status">{notice === 'saved' ? t('saved') : t(notice as 'badFile')}</p>}
        </AppContext.Provider>
      )}
    </div>
  );
}
