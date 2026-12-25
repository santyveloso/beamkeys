import { useEffect, useRef, useState } from 'react';
import type { Atlas } from '../atlas/atlas';
import type { StageId } from '../core/types';
import { STAGE_IDS, VENUES } from '../stages';
import { setUi, useUi } from '../store';
import { useController, useWords } from './context';

/** The world, opened with M: names over the living map. The keys play every stage at once; one click and you are on your way. */
export function WorldMap() {
  const ctl = useController(), { t, lang } = useWords(), ref = useRef<HTMLDialogElement>(null), here = useUi((s) => s.doc.stage.id), [atlas, setAtlas] = useState<Atlas | null>(null), [going, setGoing] = useState(false), spots = useRef(new Map<StageId, HTMLButtonElement>()), leaving = useRef(0), touches = useRef(new Map<number, { x: number; y: number }>()), struck = useRef(new Map<number, string>());
  useEffect(() => {
    let on = true;
    ref.current?.showModal(); ref.current?.focus();
    ctl.openMap().then((a) => {
      if (!on || !a) return;
      a.onLayout = () => { ref.current?.style.setProperty('--near', a.back > 0 ? Math.max(0, 1 - a.back * 6).toFixed(2) : '1'); ref.current?.classList.toggle('far', a.back > 0.15); for (const [id, el] of spots.current) { const l = a.labels[id], w = Math.max(64, l.w * innerWidth * 0.86), h = Math.max(44, (l.y - l.top) * innerHeight); el.style.transform = `translate(${(l.x * innerWidth - w / 2).toFixed(1)}px, ${(l.top * innerHeight).toFixed(1)}px)`; el.style.width = `${w.toFixed(0)}px`; el.style.height = `${h.toFixed(0)}px`; } };
      setAtlas(a);
    }).catch(() => { setUi({ map: false, notice: 'mapFail' }); });
    const down = struck.current; return () => { on = false; clearTimeout(leaving.current); for (const code of down.values()) ctl.release(code); down.clear(); };
  }, [ctl]);
  const close = () => setUi({ map: false }), point = (id: StageId | null) => { if (atlas && !going) atlas.over = id; };
  const go = (id: StageId) => {
    if (!atlas || going) return;
    if (id === here) { close(); return; }
    setGoing(true); atlas.over = id;
    const land = () => { close(); ctl.visit(id); };
    if (atlas.calm) land(); else { atlas.dive(id); leaving.current = window.setTimeout(land, 820); }
  };
  const aim = (e: React.PointerEvent) => { if (atlas) { atlas.pointer.x = (e.clientX / innerWidth) * 2 - 1; atlas.pointer.y = (e.clientY / innerHeight) * 2 - 1; } };
  const apart = () => { const [a, b] = [...touches.current.values()]; return b ? Math.max(40, Math.hypot(a.x - b.x, a.y - b.y)) : 0; };
  const letGo = (id: number) => { const code = struck.current.get(id); if (code) ctl.release(code); struck.current.delete(id); };
  const down = (e: React.PointerEvent) => {
    if (!atlas || going) return;
    if (e.pointerType === 'touch') { touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (touches.current.size > 1) { atlas.grip = false; atlas.pull = true; [...struck.current.keys()].forEach(letGo); return; } }
    aim(e); atlas.grip = true;
    if (!(e.target as Element).closest('.close')) { const code = atlas.strike?.(atlas.pointer.x, atlas.pointer.y); if (code) { struck.current.set(e.pointerId, code); ctl.press(code); } }
  };
  const move = (e: React.PointerEvent) => {
    const f = touches.current.get(e.pointerId);
    // Two fingers do what the wheel does: closing them pulls away from the world, opening them comes back.
    if (f && atlas && touches.current.size > 1) { const was = apart(); f.x = e.clientX; f.y = e.clientY; if (touches.current.size === 2 && !going) atlas.strain += 1.7 * Math.log2(was / apart()); return; }
    if (f) { f.x = e.clientX; f.y = e.clientY; }
    aim(e);
  };
  const up = (e: React.PointerEvent) => { letGo(e.pointerId); touches.current.delete(e.pointerId); if (atlas) { atlas.grip = false; atlas.pull = touches.current.size > 1; } };
  return (
    <dialog ref={ref} tabIndex={-1} className={`map${atlas ? ' ready' : ''}${going ? ' going' : ''}`} aria-label={t('map')} onCancel={(e) => e.preventDefault()} onClose={close}
      onWheel={(e) => { if (atlas && !going) atlas.strain += Math.max(-1, Math.min(1, (e.deltaY * (e.ctrlKey ? 6 : 1)) / 500)); }}
      onPointerDown={down} onPointerUp={up} onPointerCancel={up} onPointerMove={move}>
      {atlas && STAGE_IDS.map((id) => (
        <button key={id} ref={(el) => { if (el) spots.current.set(id, el); else spots.current.delete(id); }} className={`spot${id === here ? ' here' : ''}`} aria-current={id === here ? 'location' : undefined} aria-label={VENUES[id][lang]} tabIndex={0}
          onClick={() => go(id)} onPointerEnter={() => point(id)} onPointerLeave={() => point(null)} onFocus={(e) => { if (e.target.matches(':focus-visible')) point(id); }} onBlur={() => point(null)}>
          <span>{VENUES[id][lang]}{id === here && <small>{t('youAreHere')}</small>}</span>
        </button>
      ))}
      <svg className="map-frame" viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true">
        <path d="M 22 48 L 22 22 L 48 22 M 1392 22 L 1418 22 L 1418 48 M 22 852 L 22 878 L 48 878 M 1392 878 L 1418 878 L 1418 852" fill="none" stroke="rgba(158,200,255,0.38)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </svg>
      <p>{t('mapHint')}</p>
      <button className="close" onClick={close}>{t('close')} <kbd>M</kbd></button>
    </dialog>
  );
}
