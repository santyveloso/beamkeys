import { useEffect, useRef, useState } from 'react';
import picture from '../assets/map.webp';
import type { StageId } from '../core/types';
import { STAGE_IDS, VENUES } from '../stages';
import { setUi, useUi } from '../store';
import { useController, useWords } from './context';

/** Where each place is painted: centre and size, in pixels of the 1344 × 756 original. */
const SPOTS: Record<StageId, [number, number, number, number]> = {
  street: [672, 385, 30, 320], festival: [672, 102, 150, 112], club: [564, 292, 104, 92], warehouse: [538, 390, 104, 100], cafe: [567, 484, 92, 92], arena: [786, 280, 112, 96], loops: [813, 367, 108, 76], lattice: [797, 447, 112, 88], monolith: [781, 535, 106, 88],
  helix: [287, 160, 90, 112], shards: [361, 343, 118, 106], eightball: [211, 514, 122, 104], cellar: [460, 573, 96, 98], well: [353, 657, 92, 104], paperbark: [1092, 305, 190, 142], wicker: [1060, 514, 128, 116], dunes: [912, 672, 140, 96], salt: [639, 676, 226, 116], champagne: [1210, 672, 150, 110],
};

/** The world, opened with M. One click and you are on your way. */
export function WorldMap() {
  const ctl = useController(), { t, lang } = useWords(), ref = useRef<HTMLDialogElement>(null), here = useUi((s) => s.doc.stage.id), [over, setOver] = useState<StageId | null>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const close = () => setUi({ map: false }), go = (id: StageId) => { close(); if (id !== here) ctl.visit(id); }, name = over ?? here;
  return (
    <dialog ref={ref} className="map" aria-label={t('map')} onCancel={(e) => e.preventDefault()} onClose={close} onClick={(e) => { if (e.target === ref.current) close(); }}>
      <div className="sheet">
        <img src={picture} alt="" draggable={false} />
        {STAGE_IDS.map((id) => {
          const [x, y, w, h] = SPOTS[id];
          return (
            <button key={id} className={id === here ? 'here' : ''} autoFocus={id === here} aria-label={VENUES[id][lang]} aria-current={id === here ? 'location' : undefined} style={{ left: `${(x / 13.44).toFixed(2)}%`, top: `${(y / 7.56).toFixed(2)}%`, width: `${(w / 13.44).toFixed(2)}%`, height: `${(h / 7.56).toFixed(2)}%` }}
              onClick={() => go(id)} onPointerEnter={() => setOver(id)} onPointerLeave={() => setOver(null)} onFocus={() => setOver(id)} onBlur={() => setOver(null)}>
              {/* A loop of the brush around the place. */}
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M62 3C30 -1 3 15 3 47c0 33 21 50 50 50 30 0 45-20 44-51C96 17 74 2 43 6" vectorEffect="non-scaling-stroke" /></svg>
              {id === here && <i className="arrow" />}
            </button>
          );
        })}
        <p><b>{VENUES[name][lang]}</b> {t(name === here ? 'youAreHere' : 'clickToGo')}</p>
        <button className="close" onClick={close}>{t('close')} <kbd>M</kbd></button>
      </div>
    </dialog>
  );
}
