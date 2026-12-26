/** Runs in the page: turns words into a place for the camera. Shared by cam.mjs and film.mjs, so a view means the same in both. */
{
  const e = window.lab.show.engine, v = e.venue, c = v.cameras;
  // Facing: 1 looks at the crowd (+z), -1 looks at the stage.
  const PLACES = { dj: { at: [0, c.stage.pos[1] - 1.1, c.stage.pos[2] + 1], f: 1 }, stage: { at: [v.rig.cx, v.rig.cy, v.rig.cz], f: 1 }, crowd: { at: [0, 1.7, c.crowd.pos[2]], f: -1 } };
  const spot = (s) => {
    const q = s.trim().split(/\s+/), p = PLACES[q[0]] ?? { at: q[0].split(',').map(Number), f: 1 }, a = [...p.at]; let fov = null;
    if (a.length !== 3 || a.some(Number.isNaN)) throw new Error(`Where is "${q[0]}"? Use dj, stage, crowd or x,y,z.`);
    for (let i = 1; i < q.length; i += 2) { const n = Number(q[i + 1]), d = { up: [0, n, 0], down: [0, -n, 0], left: [n * p.f, 0, 0], right: [-n * p.f, 0, 0], front: [0, 0, n * p.f], back: [0, 0, -n * p.f] }[q[i]]; if (q[i] === 'fov') fov = n; else if (d && !Number.isNaN(n)) d.forEach((x, k) => (a[k] += x)); else throw new Error(`I do not know "${q[i]} ${q[i + 1]}".`); }
    return { a, fov };
  };
  const land = e.world?.scene?.plan?.ground ?? v.scene?.(e.shared ?? {})?.plan?.ground;
  // Eye of the crowd, low and aslant, close to the rig, high from a corner, and from behind the desk.
  const room = v.room, R = v.rig, eye = c.crowd.pos, top = room ? room.height - 1.2 : Math.max(12, R.top * 1.4), side = room ? room.half - 1.2 : Math.max(14, Math.abs(eye[2] - R.cz) * 0.8);
  const CHECK = { hero: { pos: [...eye], look: [...c.crowd.look], fov: c.crowd.fov ?? 50 }, low: { pos: [-Math.min(side, 9), 0.6, eye[2] * 0.7], look: [R.cx + 2, 1.2, R.cz], fov: 55 }, close: { pos: [R.cx + 1.5, R.cy, R.cz + 3.5], look: [R.cx, R.cy, R.cz], fov: 40 }, high: { pos: [side, top, room ? room.front - 1.5 : eye[2] + 6], look: [0, 1, R.cz * 0.5], fov: 60 }, reverse: { pos: [0, c.stage.pos[1] + 2.2, R.cz - 1.5], look: [0, 1.4, eye[2] + 8], fov: 65 } };
  window.aim = (words) => { if (words.startsWith('check-')) return CHECK[words.slice(6)]; const [f, t] = words.split('>'), from = spot(f), to = spot(t); if (land) from.a[1] = Math.max(from.a[1], land(from.a[0], from.a[2]).h + 0.4); return { pos: from.a, look: to.a, fov: to.fov ?? from.fov ?? 45 }; };
  // The ready-made angles of the films. They exist on every stage; crowd, wide, drone and stage are the game's own cameras.
  const far = eye[2] - R.cz, out = Math.min(side, 0.8 * far);
  window.angle = (n) => (c[n] ? { pos: [...c[n].pos], look: [...c[n].look], fov: c[n].fov ?? 50 }
    : n === 'side' ? { pos: [-out, eye[1] + 1.5, R.cz + far * 0.55], look: [R.cx, R.cy * 0.7, R.cz], fov: 58 }
      : n === 'close' ? { pos: [R.cx + 2, eye[1] + 0.4, R.cz + far * 0.5], look: [R.cx - 1, R.cy * 0.8, R.cz], fov: 68 } : null);
}
