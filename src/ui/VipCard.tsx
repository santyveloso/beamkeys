import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Word } from '../i18n';
import './vip.css';

type Props = { t: (key: Word) => string; origin: CSSProperties; close: () => void; holes?: { x: number; y: number }[] };

export function VipCard({ t, origin, close, holes = [] }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; start: number } | null>(null);
  const [pose, setPose] = useState({ turn: 0, tilt: 0, moving: false });
  const flip = (direction: number) => setPose(p => ({
    turn: Math.round(p.turn / 180) * 180 + direction * 180, tilt: 0, moving: false,
  }));
  useEffect(() => { dialog.current?.showModal(); }, []);

  return (
    <dialog ref={dialog} className="vip-pickup" style={origin} aria-labelledby="vip-title" aria-describedby="vip-help"
      onCancel={e => { e.preventDefault(); close(); }}
      onKeyDown={e => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          if (!e.repeat) flip(e.key === 'ArrowLeft' ? -1 : 1);
        }
      }}>
      <div className="vip-shower" aria-hidden="true">
        {Array.from({ length: 42 }, (_, i) => <i key={i} style={{
          '--angle': i * 137.5 + 'deg', '--reach': 25 + i * 19 % 23 + 'vmin', animationDelay: 160 + i * 37 % 220 + 'ms',
        } as CSSProperties} />)}
      </div>
      <div className="vip-stage" aria-hidden="true"
        onPointerDown={e => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, start: pose.turn };
        }}
        onPointerMove={e => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          const turn = d.start + (e.clientX - d.x) * 220 / e.currentTarget.clientWidth;
          setPose({ turn, tilt: Math.max(-28, Math.min(28, (d.y - e.clientY) / 3)), moving: true });
        }}
        onLostPointerCapture={e => {
          if (drag.current?.id !== e.pointerId) return;
          drag.current = null;
          setPose(p => ({ turn: Math.round(p.turn / 180) * 180, tilt: 0, moving: false }));
        }}>
        <div className="vip-badge">
          <div className="vip-turn" style={{ transform: `rotateX(${pose.tilt}deg) rotateY(${pose.turn}deg)`, transition: pose.moving ? 'none' : undefined }}>
            <div className="vip-face">
              <Front t={t} /><Holes at={holes} />
              <span />
            </div>
            <div className="vip-face vip-back"><Back t={t} /><Holes at={holes} back /></div>
          </div>
        </div>
      </div>
      <p id="vip-title">{t('gotPass')}</p>
      <p id="vip-help">{t('vipRotate')}</p>
      <div className="vip-actions">
        <button onClick={() => flip(1)}>{t('vipFlip')}</button>
        <button onClick={close}>{t('resume')}</button>
      </div>
    </dialog>
  );
}

function Holes({ at, back }: { at: { x: number; y: number }[]; back?: boolean }) {
  return at.length ? <svg className="vip-holes" viewBox="-120 -175 240 350">{at.map((o) => <circle key={`${o.x},${o.y}`} cx={back ? -o.x : o.x} cy={-o.y} r="3.6" fill="#050507" stroke="#fff4b8" strokeWidth=".5"/>)}</svg> : null;
}

function Front({ t }: Pick<Props, 't'>) {
  return (
    <svg viewBox="0 0 240 350">
      <defs>
        <linearGradient id="vip-foil" x2="95%" y2="65%">
          <stop stopColor="#ad6520"/><stop offset=".23" stopColor="#ffe99c"/><stop offset=".43" stopColor="#e9a23c"/>
          <stop offset=".71" stopColor="#fff4b8"/><stop offset="1" stopColor="#d08928"/>
        </linearGradient>
        <clipPath id="vip-cut"><path d="M16 0 H224 Q240 0 240 16 V267 a9 9 0 0 0 0 18 V334 Q240 350 224 350 H16 Q0 350 0 334 V285 a9 9 0 0 0 0-18 V16 Q0 0 16 0"/></clipPath>
      </defs>
      <g clipPath="url(#vip-cut)" fill="#14110f">
        <rect width="240" height="350" fill="url(#vip-foil)"/>
        <g stroke="currentColor" fill="none" strokeWidth=".7" opacity=".48">
          {Array.from({ length: 36 }, (_, i) => <ellipse key={i} cx="120" cy="111" rx="158" ry="38" transform={`rotate(${i * 5} 120 111)`}/>)}
        </g>
        <path d="M0 0H240V55H0ZM0 151H240V268H0Z"/>
        <rect x="3" y="3" width="234" height="344" rx="14" fill="none" stroke="url(#vip-foil)" strokeWidth="3"/>
        <rect x="93" y="11" width="54" height="7" rx="3.5" stroke="#887450" fill="#030302"/>
        <g textAnchor="middle" fill="url(#vip-foil)" fontWeight="850">
          <text x="120" y="44" fontSize="21" letterSpacing="-1">Beamkeys</text>
          <text x="117" y="231" fontSize="103" fontWeight="950" letterSpacing="-6">VIP</text>
          <text x="122" y="254" fontSize="11" letterSpacing="3">{t('vipAccess')}</text>
        </g>
        <path d="M120 59 Q124 98 157 76 Q132 104 174 104 Q132 109 155 134 Q123 111 120 148 Q117 111 85 134 Q108 109 66 104 Q108 103 83 76 Q116 98 120 59"/>
        <path d="M12 276H228" stroke="currentColor" strokeDasharray="4 4"/>
        {Array.from({ length: 51 }, (_, i) => <rect key={i} x={19 + i * 4} y="291" width={1 + i * 7 % 11 % 3} height="29"/>)}
        <text x="120" y="337" textAnchor="middle" fontSize="10" fontWeight="750" letterSpacing="3">BK · 000 001</text>
      </g>
    </svg>
  );
}

function Back({ t }: Pick<Props, 't'>) {
  return (
    <svg viewBox="0 0 240 350">
      <g clipPath="url(#vip-cut)">
        <rect width="240" height="350" fill="#14110f"/>
        <rect x="3" y="3" width="234" height="344" rx="14" fill="none" stroke="url(#vip-foil)" strokeWidth="4"/>
        <rect x="93" y="11" width="54" height="7" rx="3.5" stroke="#887450" fill="#030302"/>
        <g fill="url(#vip-foil)" textAnchor="middle">
          <text x="120" y="54" fontSize="12" fontWeight="800" letterSpacing="3">BEAMKEYS</text>
          <path d="M142 77 A46 46 0 1 0 165 136 A38 38 0 0 1 142 77"/>
          <path d="M144 89 Q145 109 163 110 Q145 111 144 131 Q142 111 125 110 Q142 109 144 89"/>
          <text x="120" y="218" fontSize="13" fontWeight="650">{t('vipBack')}</text>
        </g>
        <g stroke="url(#vip-foil)" fill="none">
          {Array.from({ length: 19 }, (_, i) => <path key={i} d={`M0 ${225+i*4} Q120 ${343-i*6} 240 ${225+i*4}`}/>)}
        </g>
        <rect y="304" width="240" height="46" fill="url(#vip-foil)"/>
        <text x="120" y="330" textAnchor="middle" fontSize="11" fontWeight="750" letterSpacing="3">BK · 000 001</text>
      </g>
    </svg>
  );
}
