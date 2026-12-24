import { useCallback, useEffect, useRef, useState } from 'react';
import { ANIM_BY_ID } from '../core/animations';
import { AMBIENCE_KEYS, BLACKOUT_KEY, DROP_KEY, KEY_ROWS } from '../core/keymap';
import { AMBIENCES } from '../core/palettes';
import { setTakes, setUi, swapKeys, useUi } from '../store';
import { useController, useWords } from './context';

const letterOf = (code: string) => code.replace('Key', '').replace('Digit', '');

/** The letters printed on this computer's keyboard, whatever its layout. */
function useLetters() {
  const ctl = useController(), [letters, set] = useState<Record<string, string>>({});
  useEffect(() => {
    const kb = (navigator as unknown as { keyboard?: { getLayoutMap(): Promise<Map<string, string>> } }).keyboard;
    kb?.getLayoutMap().then((m) => { const o: Record<string, string> = {}; m.forEach((v, k) => { if (k.startsWith('Key')) o[k] = v.toUpperCase(); }); set((p) => ({ ...o, ...p })); }).catch(() => undefined);
    // Browsers without a layout API teach us one key at a time.
    ctl.onLetter = (code, l) => set((p) => (p[code] === l ? p : { ...p, [code]: l }));
    return () => { ctl.onLetter = null; };
  }, [ctl]);
  return letters;
}

function Key({ code, cap, label, wide }: { code: string; cap: string; label: string; wide?: boolean }) {
  const ctl = useController(), editing = useUi((s) => s.mode === 'edit'), chosen = useUi((s) => s.mode === 'edit' && s.editKey === code), drag = useRef<{ x: number; y: number; on: boolean } | null>(null);
  const ref = useCallback((el: HTMLButtonElement | null) => { if (el) ctl.keyEls.set(code, el); else ctl.keyEls.delete(code); }, [ctl, code]);
  const playable = KEY_ROWS.some((r) => r.includes(code));
  return (
    <button ref={ref} data-code={code} className={`key${wide ? ' wide' : ''}${chosen ? ' chosen' : ''}`} aria-label={`${cap}: ${label}`} tabIndex={-1}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, on: false };
        if (editing && playable) setUi({ editKey: code });
        ctl.press(code, e.shiftKey);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || !editing || !playable) return;
        if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) { d.on = true; ctl.release(code); }
        if (d.on) { const z = (e.currentTarget as { currentCSSZoom?: number }).currentCSSZoom ?? 1; e.currentTarget.style.translate = `${(e.clientX - d.x) / z}px ${(e.clientY - d.y) / z}px`; }
        e.currentTarget.classList.toggle('dragging', d.on);
      }}
      onPointerUp={(e) => {
        const d = drag.current, el = e.currentTarget;
        drag.current = null;
        el.style.translate = '';
        el.classList.remove('dragging');
        ctl.release(code);
        if (!d?.on) return;
        const to = document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest<HTMLElement>('.key')?.dataset.code).find((c) => c && c !== code);
        if (to) { swapKeys(code, to); setUi({ editKey: to }); }
      }}
      onPointerCancel={(e) => { drag.current = null; e.currentTarget.style.translate = ''; ctl.release(code); }}>
      <b>{cap}</b><span>{label}</span>
    </button>
  );
}

function Loops() {
  const ctl = useController(), { t } = useWords(), takes = useUi((s) => s.doc.takes), recording = useUi((s) => s.recording);
  return (
    <div className="loops">
      <button className={`rec${recording ? ' on' : ''}`} onClick={() => ctl.toggleRecord()} title={`${t(recording ? 'stopRec' : 'record')} (Enter)`}><i />{t(recording ? 'stopRec' : 'record')}</button>
      {takes.map((k) => (
        <span key={k.id} className={`loop${k.muted ? ' muted' : ''}`} ref={(el) => { if (el) ctl.loopEls.set(k.id, el); else ctl.loopEls.delete(k.id); }}>
          <button onClick={() => setTakes(`mute ${k.id} ${!k.muted}`, (l) => l.map((x) => (x.id === k.id ? { ...x, muted: !x.muted } : x)))} aria-pressed={!k.muted} title={t(k.muted ? 'unmute' : 'mute')}>{t('loop')} {k.name}</button>
          <button className="x" onClick={() => setTakes(`remove ${k.id}`, (l) => l.filter((x) => x.id !== k.id))} aria-label={`${t('remove')} ${t('loop')} ${k.name}`}>×</button>
        </span>
      ))}
    </div>
  );
}

export function Keyboard() {
  const ctl = useController(), { t, lang } = useWords(), letters = useLetters();
  const keys = useUi((s) => s.doc.keys), ambience = useUi((s) => s.ambience), speed = useUi((s) => s.speed), intensity = useUi((s) => s.intensity), mode = useUi((s) => s.mode);
  const label = (code: string) => { const l = keys[code]?.layers ?? []; return l.length ? ANIM_BY_ID.get(l[0].anim)![lang] + (l.length > 1 ? ` +${l.length - 1}` : '') : '–'; };
  return (
    <section className="deck" aria-label="Keyboard">
      {mode === 'play' && <Loops />}
      <div className="row digits"><i className="rowname">{t('ambiences')}</i>
        {AMBIENCE_KEYS.map((code, i) => (
          <button key={code} className={`amb${ambience === i ? ' on' : ''}`} tabIndex={-1} aria-pressed={ambience === i} onPointerDown={() => ctl.press(code)} style={{ '--g': `linear-gradient(90deg, ${AMBIENCES[i].colors.slice(0, 6).join(', ')})` } as React.CSSProperties}>
            <b>{letterOf(code)}</b><span>{AMBIENCES[i][lang]}</span>
          </button>
        ))}
        {mode === 'play' && <Key code={BLACKOUT_KEY} cap="⌫" label={t('blackout')} />}
      </div>
      {KEY_ROWS.map((row, r) => <div key={r} className={`row r${r}`}><i className="rowname">{t((['movement', 'light', 'effects'] as const)[r])}</i>{row.map((c) => <Key key={c} code={c} cap={letters[c] ?? letterOf(c)} label={label(c)} />)}</div>)}
      {mode === 'play' && (
        <div className="row last">
          <span className="hold">{t('hold')}<br />{t('shiftHint')}</span>
          <Key code={DROP_KEY} cap={t('drop')} label="" wide />
          <div className="dials">
            <span><kbd>←</kbd><kbd>→</kbd>{t('speed')} <b>{speed}×</b></span>
            <span><kbd>↓</kbd><kbd>↑</kbd>{t('intensity')} <b>{Math.round(intensity * 100)}%</b></span>
          </div>
        </div>
      )}
    </section>
  );
}
