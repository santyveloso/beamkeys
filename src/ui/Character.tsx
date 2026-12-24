import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { character } from '../render/character';
import {
  change,
  compatible,
  item,
  loadWardrobe,
  type Look,
  outfit,
  parts,
  presets,
  saveWardrobe,
  type Slot,
  styles,
  type Wardrobe,
} from '../core/wardrobe';
import { useController, useWords } from './context';
import './Character.css';

function Preview({ look }: { look: Look }) {
  const { t } = useWords();
  const canvas = useRef<HTMLCanvasElement>(null), angle = useRef(.25);
  const [spinning, spin] = useState(false), [zoom, setZoom] = useState(false), [desk, atDesk] = useState(false);
  const model = useRef<THREE.Mesh | null>(null);
  const settings = useRef({ spinning, zoom });
  settings.current = { spinning, zoom };
  useEffect(() => {
    const el = canvas.current!, scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .05, 12);
    const renderer = new THREE.WebGLRenderer({ canvas: el, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .71 });
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    model.current = mesh;
    scene.add(mesh, new THREE.HemisphereLight(0xfffaff, 0xb7a6bf, 1.34));
    const key = new THREE.DirectionalLight(0xffeddb, 2.1), rim = new THREE.DirectionalLight(0xb7ceff, 3);
    key.position.set(-2, 3, 3);
    rim.position.set(1, 2, -2);
    scene.add(key, rim);
    let frame = 0, last = 0, dirty = true;
    const obs = new ResizeObserver(() => {
      renderer.setSize(el.clientWidth, el.clientHeight, false);
      dirty = true;
    });
    obs.observe(el);
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const opts = settings.current;
      if (opts.spinning) angle.current += Math.min(.05, (now - last) / 1000) * .78;
      last = now;
      const ratio = el.clientWidth / Math.max(1, el.clientHeight);
      const h = Math.max(opts.zoom ? .45 : 1.04, .42 / ratio);
      if (!dirty && mesh.rotation.y === angle.current && cam.top === h && mesh.geometry === previous) return;
      dirty = false;
      previous = mesh.geometry;
      mesh.rotation.y = angle.current;
      cam.top = h;
      cam.bottom = -h;
      cam.right = h * ratio;
      cam.left = -cam.right;
      cam.position.set(0, opts.zoom ? 1.46 : .92, 4);
      cam.updateProjectionMatrix();
      renderer.render(scene, cam);
    };
    let previous: THREE.BufferGeometry | undefined;
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      obs.disconnect();
      mesh.geometry.dispose();
      mat.dispose();
      renderer.dispose();
      model.current = null;
    };
  }, []);
  useEffect(() => {
    const m = model.current!;
    m.geometry.dispose();
    m.geometry = character(look, desk ? 'dj' : 'idle');
  }, [look, desk]);
  const controls = [[t('rotateDJ'), spinning, spin], [t('zoomDJ'), zoom, setZoom], [t('onDeck'), desk, atDesk]] as const;
  return (
    <div className='dj-view'>
      <canvas
        ref={canvas}
        aria-label={t('character')}
        onPointerDown={(e) => {
          spin(false);
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) angle.current += e.movementX * .015;
        }}
      />
      <div>
        {controls.map(([label, value, set]) => <button key={label} aria-pressed={value} onClick={() => set(!value)}>{label}
        </button>)}
      </div>
    </div>
  );
}
const groups: Record<'appearance' | 'outfit' | 'accessories', Slot[]> = {
  appearance: ['body', 'skin', 'face', 'hair', 'beard', 'ink'],
  outfit: ['top', 'bottom', 'shoes', 'hat', 'eyes'],
  accessories: ['ears', 'bag', 'jewel', 'hand', 'glitter'],
};
export default function Character({ close }: { close: () => void }) {
  const ctl = useController(), { t, lang } = useWords(), dialog = useRef<HTMLDialogElement>(null);
  const [wardrobe, setWardrobe] = useState(() => loadWardrobe()), [look, setLook] = useState(wardrobe.active);
  const [tab, select] = useState<keyof typeof groups>('appearance'), [error, fail] = useState(false);
  const names = ['Festival', 'Techno', t('resident')], idx = lang === 'pt' ? 1 : 0;
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const commit = (next: Wardrobe) => {
    const ok = saveWardrobe(next);
    fail(!ok);
    if (ok) setWardrobe(next);
    return ok;
  };
  return (
    <dialog
      className='dj-editor'
      ref={dialog}
      aria-labelledby='dj-title'
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <h2 id='dj-title'>{t('character')}</h2>
        <button onClick={close} aria-label={t('close')}>×</button>
      </header>
      <div className='dj-work'>
        <Preview look={look} />
        <div className='dj-options'>
          <div className='dj-choices'>
            {presets.map((p, i) => <button key={i} onClick={() => setLook(p)}>{names[i]}</button>)}
            <button onClick={() => setLook(outfit(Math.floor(Math.random() * 1e7), styles[Math.floor(Math.random() * 11)], true))}>
              {t('randomLook')}
            </button>
          </div>
          <div className='dj-tabs'>
            {(Object.keys(groups) as (keyof typeof groups)[]).map((k) => (
              <button
                key={k}
                aria-pressed={k === tab}
                onClick={() => select(k)}
              >
                {t(k)}
              </button>
            ))}
          </div>
          {groups[tab].map((k) => (
            <div key={k} className='dj-field'>
              <label>
                {t(k)}
                <select
                  value={look[k]}
                  disabled={parts[k].length === 1}
                  onChange={(e) => setLook(change(look, k, parts[k].find((p) => p.id === e.target.value)!))}
                >
                  {parts[k].map((p) => (
                    <option key={p.id} value={p.id} disabled={!compatible(look, k, p)}>
                      {p.name[idx]}
                      {compatible(look, k, p) ? '' : ' · ' + t('incompatible')}
                    </option>
                  ))}
                </select>
              </label>
              <div className='dj-swatches'>
                {item(look, k).colors.map((c) => {
                  const hex = '#' + c.toString(16).padStart(6, '0');
                  return (
                    <button
                      key={c}
                      aria-label={t(k) + ' ' + hex}
                      style={{ background: hex }}
                      aria-pressed={look.colors[k] === c}
                      onClick={() => setLook({ ...look, colors: { ...look.colors, [k]: c } })}
                    />
                  );
                })}
              </div>
            </div>
          ))}
          {wardrobe.saved.length > 0 && <h3>{t('savedLooks')}</h3>}
          {wardrobe.saved.map((p, i) => (
            <div className='dj-saved' key={i}>
              <button onClick={() => setLook(p)}>
                <i style={{ background: '#' + p.colors.top.toString(16).padStart(6, '0') }} />
                {i + 1} · {item(p, 'top').name[idx]} / {item(p, 'bottom').name[idx]}
              </button>
              <button
                aria-label={t('remove') + ' ' + (i + 1)}
                onClick={() => commit({ ...wardrobe, saved: wardrobe.saved.filter((_, j) => i !== j) })}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      </div>
      <footer>
        {error && <span role='alert'>{t('lookStorage')}</span>}
        <button onClick={() => commit({ ...wardrobe, saved: [look, ...wardrobe.saved] })}>
          {t('saveLook')} · {wardrobe.saved.length}
        </button>
        <button
          className='main'
          onClick={() => {
            if (commit({ ...wardrobe, active: look })) {
              ctl.show.engine.world.wear(look);
              close();
            }
          }}
        >
          {t('wear')}
        </button>
      </footer>
    </dialog>
  );
}
