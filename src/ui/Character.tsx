import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { character } from '../render/character';
import { breathe, loadPeople } from '../render/model';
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

/** Where to look while a piece is being chosen: height of the centre, half the height of the view. */
const FRAMES: Partial<Record<Slot, [number, number]>> = Object.fromEntries([
  ...['skin', 'face', 'hair', 'beard', 'hat', 'eyes', 'ears', 'glitter'].map((k) => [k, [1.6, .27]]),
  ...['top', 'ink', 'bag', 'jewel', 'hand'].map((k) => [k, [1.25, .52]]),
  ['bottom', [.62, .66]],
  ['shoes', [.2, .3]],
]);
const WHOLE: [number, number] = [.93, 1.02];

/** Skin, cloth, leather and metal each answer the light in their own way, as they do on stage. */
function material() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec3 aSurface; varying vec3 vSurf; void main() { vSurf = aSurface;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 vSurf; void main() {')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vSurf.x, 0.08, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;');
  };
  return m;
}
function room(renderer: THREE.WebGLRenderer) {
  const s = new THREE.Scene(), box = (x: number, y: number, z: number, w: number, h: number, color: number, power: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  s.background = new THREE.Color(0x39424f);
  box(-3, 3, 3, 3, 3, 0xfff1e2, 7); box(4, 1, 1, 1.4, 4, 0xaecbff, 5); box(-1, 2, -4, 4, 1.2, 0xdde6ff, 6);
  const maker = new THREE.PMREMGenerator(renderer), map = maker.fromScene(s, .03).texture;
  maker.dispose(); s.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); o.material.dispose(); } });
  return map;
}
function Preview({ look, slot }: { look: Look; slot: Slot | null }) {
  const { t } = useWords();
  const canvas = useRef<HTMLCanvasElement>(null), angle = useRef(.3);
  const [spinning, spin] = useState(false), [zoom, setZoom] = useState(false), [desk, atDesk] = useState(false);
  const model = useRef<THREE.Mesh | null>(null), [ready, arrive] = useState(false);
  useEffect(() => { void loadPeople().then(() => arrive(true)); }, []);
  const settings = useRef({ spinning, zoom, slot, desk });
  settings.current = { spinning, zoom, slot, desk };
  useEffect(() => {
    const el = canvas.current!, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 1, .1, 20);
    const renderer = new THREE.WebGLRenderer({ canvas: el, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    const mat = material(), mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    model.current = mesh;
    mesh.castShadow = mesh.receiveShadow = true;
    scene.environment = room(renderer);
    scene.environmentIntensity = .55;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial({ opacity: .42 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    const key = new THREE.DirectionalLight(0xffeddb, 2.3), rim = new THREE.DirectionalLight(0xb7ceff, 2.6);
    key.position.set(-1.7, 3.2, 2.6);
    rim.position.set(1.6, 2.2, -2.2);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 5;
    key.shadow.bias = -.0004;
    key.shadow.normalBias = .012;
    Object.assign(key.shadow.camera, { left: -1.2, right: 1.2, top: 2.1, bottom: -.4, near: .5, far: 8 });
    scene.add(mesh, floor, key, rim);
    let frame = 0, last = 0;
    const view = [...WHOLE], obs = new ResizeObserver(() => renderer.setSize(el.clientWidth, el.clientHeight, false));
    obs.observe(el);
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const opts = settings.current, dt = Math.min(.05, (now - last) / 1000), ratio = el.clientWidth / Math.max(1, el.clientHeight);
      last = now;
      if (opts.spinning) angle.current += dt * .78;
      const [y, h] = opts.zoom ? FRAMES.face! : opts.slot && FRAMES[opts.slot] || WHOLE, ease = 1 - Math.exp(-dt * 6);
      view[0] += (y - view[0]) * ease;
      view[1] += (Math.max(h, h * .5 / ratio) - view[1]) * ease;
      mesh.rotation.y = angle.current;
      if (mesh.geometry.userData.figure) breathe(mesh.geometry, opts.desk ? 'dj' : 'idle', now / 1000);
      const d = view[1] / Math.tan(cam.fov * Math.PI / 360);
      cam.aspect = ratio;
      cam.position.set(0, view[0] + d * .05, d);
      cam.lookAt(0, view[0], 0);
      cam.updateProjectionMatrix();
      renderer.render(scene, cam);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      obs.disconnect();
      mesh.geometry.dispose();
      floor.geometry.dispose();
      floor.material.dispose();
      scene.environment?.dispose();
      key.dispose();
      mat.dispose();
      renderer.dispose();
      model.current = null;
    };
  }, []);
  useEffect(() => {
    const m = model.current!;
    m.geometry.dispose();
    m.geometry = character(look, desk ? 'dj' : 'idle');
  }, [look, desk, ready]);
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
  const [tab, select] = useState<keyof typeof groups>('appearance'), [slot, focus] = useState<Slot | null>(null), [error, fail] = useState(false);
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
        <Preview look={look} slot={slot} />
        <div className='dj-options'>
          <div className='dj-choices'>
            {presets.map((p, i) => <button key={i} onClick={() => {
                setLook(p);
                focus(null);
              }}>{names[i]}</button>)}
            <button onClick={() => setLook(outfit(Math.floor(Math.random() * 1e7), styles[Math.floor(Math.random() * 11)], true))}>
              {t('randomLook')}
            </button>
          </div>
          <div className='dj-tabs'>
            {(Object.keys(groups) as (keyof typeof groups)[]).map((k) => (
              <button
                key={k}
                aria-pressed={k === tab}
                onClick={() => {
                  select(k);
                  focus(null);
                }}
              >
                {t(k)}
              </button>
            ))}
          </div>
          {groups[tab].map((k) => (
            <div key={k} className='dj-field' role='group' aria-label={t(k)} onPointerDown={() => focus(k)} onFocus={() => focus(k)}>
              <h3>{t(k)}</h3>
              {parts[k].length > 1 && (
                <div className='dj-pieces'>
                  {parts[k].map((p) => (
                    <button
                      key={p.id}
                      aria-pressed={look[k] === p.id}
                      disabled={!compatible(look, k, p)}
                      title={compatible(look, k, p) ? undefined : t('incompatible')}
                      onClick={() => setLook(change(look, k, p))}
                    >
                      {p.name[idx]}
                    </button>
                  ))}
                </div>
              )}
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
