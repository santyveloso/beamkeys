export default async (t) => {
  await t.go('well'); await t.shot('0-before');
  const cam = { pos: [6, 9, 6], look: [-1, 22, -2], fov: 92 }, tap = async (gaps) => { for (const g of gaps) { await t.tap('KeyF', 0.2); await t.run(g); } };
  for (const g of [1, 1]) { await t.tap('KeyF', 0.2); await t.run(g); } await t.run(9, 1 / 15); t.ok('nothing with the lights on', !(await t.found('well')));
  await t.down('Backspace'); await t.run(0.4); await tap([0.3, 0.3, 0.7]); await t.shot('1-up', cam); await tap([0.2]);
  await t.run(4, 1 / 30); t.ok('not yet', !(await t.found('well'))); await t.run(1.6, 1 / 30); t.ok('it answers', await t.found('well')); await t.run(0.4); await t.shot('2-top', { pos: [3, 3, 5], look: [0, 40, -1], fov: 70 }); await t.run(1); await t.shot('3-down', cam); await t.run(1.4); await t.shot('4-floor');
  await t.run(3, 1 / 30);
  for (let i = 0; i < 5; i++) {
    // Play back exactly what came down.
    const n = await t.ev(() => { const s = T.s.here.phrase(); return s; }); let now = 0;
    for (const q of n) { if (q.at - now > 0.02) await t.run(q.at - now); await t.down('KeyF'); await t.run(Math.min(0.12, q.long)); await t.up('KeyF'); now = Math.max(q.at, now) + 0.12; }
    await t.run(2.4 + CLIMBS, 1 / 30); if (i === 2) await t.shot('5-harder', cam); if (i < 4) await t.run((await t.ev(() => T.s.here.phrase().at(-1).at)) + 0.8, 1 / 30);
  }
  t.ok('to the end', await t.ev(() => T.s.here.state() === 'end')); await t.run(1); await t.shot('6-end', cam); await t.shot('7-end'); await t.up('Backspace'); await t.run(1); await t.shot('8-after');
  t.ok('over with the lights', await t.ev(() => T.s.here.state() === 'listen'));
};
const CLIMBS = 2;
