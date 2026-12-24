export default async (t) => {
  await t.go('helix'); await t.shot('0-before'); await t.shot('0b-near', { pos: [-6, 6, 15], look: [-3, 12, 0], fov: 45 });
  for (const k of ['KeyC', 'KeyA', 'KeyT', 'KeyG']) await t.tap(k, 0.4);
  t.ok('wrong order does nothing', await t.ev(() => { T.step(2, 1 / 30); return T.show.engine.world.tape.visible; }));
  await t.down('KeyA'); await t.run(0.3); await t.shot('1-clue', { pos: [-6, 6, 15], look: [-3, 12, 0], fov: 45 }); await t.up('KeyA');
  for (const k of ['KeyT', 'KeyC', 'KeyG']) await t.tap(k, 0.4);
  await t.down('KeyY'); await t.run(8, 1 / 30); await t.shot('2'); await t.run(7, 1 / 30); await t.shot('3'); await t.shot('3b-near', { pos: [-14, 5, 16], look: [-10, 12, 0], fov: 60 }); await t.run(8, 1 / 30); await t.shot('4'); await t.run(12, 1 / 12);
  t.ok('two of them', await t.found('helix')); await t.shot('5-after'); await t.shot('6-wide', { pos: [-24, 5.2, 24], look: [1, 11, -1], fov: 68 });
  await t.up('KeyY');
  for (const k of ['KeyA', 'KeyT', 'KeyC', 'KeyG']) await t.tap(k, 0.3);
  await t.run(36, 1 / 12); await t.shot('7-closed'); t.ok('closes again', await t.ev(() => T.s.here.play && T.s.root.children.filter((o) => o.visible).length === 1));
};
