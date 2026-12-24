export default async (t) => {
  const cam = { pos: [-9, 4, 40], look: [0, 15, 0], fov: 76 }, up = () => t.ev(() => { const m = T.show.engine.world.baskets, a = m.instanceMatrix.array; let y = 0; for (let i = 0; i < m.count; i++) y += Math.abs(a[i * 16 + 14]); return y / m.count; });
  await t.go('wicker'); await t.shot('0-before', cam); await t.down('Backspace'); await t.run(6, 1 / 12); const a = await up(); await t.up('Backspace'); await t.run(3, 1 / 20); t.ok('a short dark is only a dark', Math.abs((await up()) - a) < 0.01);
  await t.down('Backspace'); await t.run(17, 1 / 20); await t.shot('1', cam); await t.run(6, 1 / 20); await t.shot('2', cam); await t.shot('2b'); await t.run(7, 1 / 20); await t.shot('3', cam); await t.run(7, 1 / 20); await t.shot('4', cam); await t.shot('4b'); await t.run(16, 1 / 20); await t.shot('5-gone', cam); t.ok('they leave', await t.found('wicker'));
  await t.up('Backspace'); await t.run(38, 1 / 20); await t.shot('6-back', cam); await t.run(30, 1 / 20); await t.shot('7-home', cam); t.ok('and come home', Math.abs((await up()) - a) < 0.01);
};
