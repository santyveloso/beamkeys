export default async (t) => {
  await t.go('wave'); await t.shot('0-before');
  await t.ev(() => { T.ctl.toggleRecord(); });
  for (const [k, s] of [['KeyA', 0.4], ['KeyF', 0.5], ['KeyY', 0.6], ['KeyH', 0.4], ['KeyP', 0.8], ['KeyO', 0.3], ['KeyD', 0.7]]) { await t.tap(k, s); await t.run(0.25); }
  await t.ev(() => { T.ctl.toggleRecord(); }); t.ok('there is a recording', await t.ev(() => T.show.doc.takes.length === 1));
  await t.ev(() => { T.show.playing = false; T.show.allUp(); }); await t.run(3, 1 / 20);
  await t.down('KeyI'); await t.run(9, 1 / 12); t.ok('nothing at normal speed', !(await t.found('wave')));
  for (let i = 0; i < 2; i++) await t.tap('ArrowLeft'); await t.run(4, 1 / 30); await t.shot('1');
  await t.run(4, 1 / 30); t.ok('it catches', await t.found('wave')); await t.shot('2'); await t.run(4, 1 / 30); await t.shot('3'); await t.run(5, 1 / 30); await t.shot('4');
  await t.shot('5-wall', { pos: [-4, 5, 6], look: [-12, 9, -30], fov: 60 }); await t.shot('5b', { pos: [4, 5, 6], look: [12, 9, -30], fov: 60 }); await t.run(6, 1 / 30); await t.shot('6');
  await t.up('KeyI'); await t.run(4, 1 / 20); await t.shot('7-after');
  t.ok('silent again', await t.ev(() => T.show.engine.shared.uNeedle.value.y === 0 && !T.show.voices.voices.some((v) => v.source === 'loop:groove')));
};
