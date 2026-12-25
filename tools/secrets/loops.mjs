export default async (t) => {
  const cam = { pos: [-6, 9, 30], look: [0, 9, 0], fov: 74 }, st = () => t.ev(() => [T.show.engine.world.lensPos.slice(0, 3)].map((a) => [...a])[0]);
  await t.go('loops'); await t.shot('0-before', cam); await t.down('KeyT'); await t.run(6, 1 / 20); await t.up('KeyT'); await t.run(1); t.ok('one key changes nothing', !(await t.found('loops')));
  await t.down('KeyT', 'KeyW', 'KeyP'); await t.run(3.2, 1 / 30); await t.shot('1-tight', cam); await t.run(2.6, 1 / 30); await t.shot('2-tight', cam); const a = await st(); await t.up('KeyT', 'KeyW', 'KeyP');
  await t.run(2.5, 1 / 30); await t.shot('3-free', cam); await t.run(2, 1 / 30); await t.shot('4-free', cam); await t.run(2.5, 1 / 30); await t.shot('5-free', cam); await t.run(6, 1 / 30); await t.shot('6-line', cam); await t.shot('7-line'); const b = await st(); t.ok('it came undone', await t.found('loops')); t.ok('the lamps went with it', Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 3);
  await t.shot('7b-side', { pos: [-30, 3, 8], look: [10, 9, -1], fov: 60 }); await t.tap('Space'); await t.run(1.6, 1 / 30); await t.shot('8-drop', cam); await t.run(6, 1 / 30); await t.shot('9-after', cam); const c = await st(); await t.run(1, 1 / 30); const d = await st(); t.ok('tied again', Math.hypot(d[0] - c[0], d[1] - c[1]) < 1.5 && Math.abs(c[1] - b[1]) + Math.abs(c[2] - b[2]) > 0.5);
};
