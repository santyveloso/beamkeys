/** Test bench without UI: scripts drive it to take screenshots, videos and timings. Not part of the build. */
import { defaultKeyMap } from './core/keymap';
import type { StageId } from './core/types';
import { Show } from './show';
import { loadPeople } from './render/model';
import { loadScans } from './render/scans';
import { loadPlants } from './render/plants';
import { PIECES } from './render/world';
import { VENUES, type CameraId } from './stages';
import { StageKit } from './stages/kit';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const q = new URLSearchParams(location.search), id = (q.get('stage') ?? 'festival') as StageId;
const W = Number(q.get('w') ?? 1920), H = Number(q.get('h') ?? 1080);
canvas.width = W; canvas.height = H;
/** Twelve projectors on one truss and nothing else: the smallest scene that has to look right. */
function slice() {
  const k = new StageKit(), t = k.truss('ribs', [-9, 11, -4], [9, 11, -4], { bend: 30, width: 0.6, led: true });
  k.add('deck', 'deck', [0, 1.1, -6], { s: [22, 2.2, 9] });
  k.add('booth', 'booth', [0, 2.2, -7]);
  k.hang('beam', 'ribs', t, 12, (p) => [p.x * 2, -8]);
  k.mirror((s) => { k.add('strobe', 'strobes', [s * 4, 10.2, -4]); k.add('laser', 'lasers', [s * 7, 2.5, -8], { aim: [0, 22] }); });
  return { id: 'festival' as const, items: k.items };
}
PIECES.apart = q.has('apart');
const show = new Show(canvas, { version: 1, stage: q.has('slice') ? slice() : VENUES[id].build(), keys: defaultKeyMap(), takes: [], bpm: 126 });
show.engine.setSize(W, H, 1, 1e9);
show.engine.rig.cut((q.get('cam') ?? 'crowd') as CameraId);
const api = {
  show,
  /** Advances the show with a fixed step, like a renderer, so results never depend on machine speed. */
  run(seconds: number, dt = 1 / 60) { for (let t = 0; t < seconds - 1e-6; t += dt) show.frame(dt); },
  /**
   * The same, for time that only has to pass. Everything moves in the same steps, but only one frame in eight is drawn,
   * which is enough for the exposure to follow. The last four are always drawn: the four lamp shadows take turns.
   */
  skip(seconds: number, dt = 1 / 60) {
    let n = 0; for (let t = 0; t < seconds - 1e-6; t += dt) n++;
    for (let i = 0; i < n; i++) { show.engine.unseen = i < n - 4 && i % 8 !== 0; show.frame(dt); }
    show.engine.unseen = false;
  },
  keys(down: string[], up: string[] = []) { up.forEach((c) => show.up(c)); down.forEach((c) => show.down(c)); },
  cam(c: CameraId) { show.engine.rig.cut(c); },
  /** Opens the map of the world. */
  async map(over: StageId | null = null) { const { Atlas } = await import('./atlas/atlas'); show.atlas = await Atlas.load(() => show.doc); show.atlas.open(id, show.ambience); show.atlas.over = over; show.engine.resetView(); },
  finish() { const gl = show.engine.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); },
};
// People arrive after the stage; pictures and timings always wait for them.
void Promise.all([loadPeople(), loadPlants(), loadScans()]).finally(() => { (window as unknown as { lab: typeof api }).lab = api; });
