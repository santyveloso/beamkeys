import { useState, type CSSProperties } from 'react';
import { Vector3 } from 'three';
import { useController, useWords } from './context';
import { setUi } from '../store';
import { HOLES } from '../secrets/board';
import { VipCard } from './VipCard';

export function VipPickup() {
  const { t } = useWords(), { engine, secrets } = useController().show;
  // Freeze the counter's screen position at pickup.
  const [origin] = useState(() => {
    const p = engine.venue.pass && new Vector3(...engine.venue.pass).project(engine.rig.camera);
    const visible = p && Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) <= 1;
    return { '--vx': visible ? p.x * 50 + 'vw' : '0px', '--vy': visible ? -p.y * 50 + 'vh' : '35vh' } as CSSProperties;
  });
  return <VipCard t={t} holes={HOLES.filter((o) => secrets?.memory.has(o.id))} origin={origin} close={() => setUi({ notice: null })} />;
}
