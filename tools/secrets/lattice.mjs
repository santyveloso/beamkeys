export default async (t) => {
  await t.go('lattice'); await t.shot('0-before'); await t.run(40, 1 / 10); await t.tap('KeyT'); await t.run(40, 1 / 10); t.ok('any key starts the wait again', await t.ev(() => T.s.root.children[0].visible === false));
  await t.run(22, 1 / 10); const cam = { pos: [-1, 2.7, 17.5], look: [0.4, 6, 7], fov: 86 }; for (const [n, s] of [['1', 5], ['2', 1.2], ['3', 1], ['4', 1.2], ['5', 1.6]]) { await t.run(s, 1 / 30); await t.shot(n, cam); } await t.shot('6-crowd');
  await t.run(14, 1 / 20); t.ok('it dances', await t.found('lattice')); await t.down('KeyY'); await t.run(2, 1 / 30); await t.shot('7-after'); t.ok('stops when you play', await t.ev(() => T.s.root.children[0].visible === false));
};
