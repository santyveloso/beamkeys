export default async (t) => {
  const cam = { pos: [-3, 3.2, 34], look: [0, 10.5, -1], fov: 52 };
  await t.go('arena', true); await t.shot('0-before', cam); await t.stand(4, 30, 0, 0.2); await t.run(4, 1 / 12); t.ok('nothing from the floor', !(await t.found('arena')));
  const gaze = (x, z) => t.ev((x, z) => { const w = T.ctl.walker; Object.assign(w, { x, z, vx: 0, vz: 0 }); T.step(0.2, 1 / 60); const p = T.show.engine.rig.camera.position; w.yaw = Math.atan2(p.x - 0, p.z + 0.4); w.pitch = Math.atan2(12.9 - p.y, Math.hypot(p.x, p.z + 0.4)); }, x, z);
  await gaze(-6, 24); await t.run(3.5, 1 / 30); await t.shot('1-clue'); await t.run(3, 1 / 30); t.ok('it looks back', await t.found('arena'));
  await t.stand(-8, 26, 0, 0.2); await t.run(3, 1 / 30); await t.shot('2', cam); await t.run(5, 1 / 30); await t.shot('3', cam); await t.shot('4-foot'); await gaze(14, 22); await t.run(4, 1 / 30); await t.shot('5-follows'); 
  await t.ev(() => T.ctl.sit()); await t.run(1); await t.down('KeyT'); await t.run(4, 1 / 30); await t.shot('5b-play'); await t.up('KeyT'); await t.down('Backspace'); await t.run(0.4); await t.shot('6-lid'); await t.run(0.25); await t.shot('6b-lid'); await t.run(2, 1 / 30); await t.shot('7-dark'); await t.up('Backspace'); await t.tap('Space'); await t.run(8, 1 / 20); await t.shot('8-after', cam);
};
