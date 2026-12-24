export default async (t) => {
  await t.go('warehouse'); await t.shot('a-pier', { pos: [-1.6, 5, 12], look: [0, 6, 8], fov: 60 });
  await t.go('shards'); await t.shot('0-before');
  t.ok('nothing at normal speed', await t.ev(() => { T.step(12, 1 / 30); return !T.s.memory.has('shards'); }));
  await t.down('KeyT'); await t.run(1);
  for (let i = 0; i < 4; i++) await t.tap('ArrowLeft');
  t.ok('slowest speed', await t.ev(() => T.show.speed === 0.25));
  await t.run(9.5); for (const [n, s] of [['1', 10], ['2', 5], ['3', 3], ['4', 3], ['5', 2]]) { await t.run(s, 1 / 30); await t.shot(n); }
  await t.shot('6-wide', { pos: [-14, 6, 18], look: [0, 10, -3], fov: 60 });
  await t.run(4); t.ok('it is whole', await t.found('shards')); await t.shot('7-whole'); await t.shot('8-close', { pos: [-1, 10.4, 4], look: [0, 11.5, -3], fov: 45 });
  await t.tap('ArrowRight'); await t.tap('ArrowRight'); await t.run(0.8); await t.shot('9-out'); await t.run(7, 1 / 30); await t.shot('A-after');
  t.ok('as it was', await t.ev(() => T.show.engine.world.parts.get('shards').solid.visible));
  await t.up('KeyT');
  await t.go('warehouse'); await t.down('KeyT'); await t.run(1); await t.shot('b-pier', { pos: [-1.6, 5, 12], look: [0, 6, 8], fov: 60 }); await t.shot('c-pier'); await t.up('KeyT');
};
