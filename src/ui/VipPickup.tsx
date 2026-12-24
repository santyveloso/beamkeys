import { useState, type CSSProperties } from 'react';
import { Vector3 } from 'three';
import { useController, useWords } from './context';
import './vip.css';

export function VipPickup() {
  const { t } = useWords(), { engine } = useController().show;
  // Freeze the counter's screen position at pickup, even if the player keeps walking.
  const [origin] = useState(() => {
    const p = engine.venue.pass && new Vector3(...engine.venue.pass).project(engine.rig.camera);
    const visible = p && Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) <= 1;
    return { '--vx': visible ? p.x * 50 + 'vw' : '0px', '--vy': visible ? -p.y * 50 + 'vh' : '35vh' } as CSSProperties;
  });
  return (
    <div className="vip-pickup" role="status" style={origin}>
      <div className="vip-shower" aria-hidden="true">
        {Array.from({ length: 42 }, (_, i) => <i key={i} style={{
          '--angle': i * 137.5 + 'deg', '--reach': 25 + i * 19 % 23 + 'vmin', animationDelay: 160 + i * 37 % 220 + 'ms',
        } as CSSProperties} />)}
      </div>
      <div className="vip-badge" aria-hidden="true">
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
        <span />
      </div>
      <p>{t('gotPass')}</p>
    </div>
  );
}
