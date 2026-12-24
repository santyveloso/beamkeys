export default async (t) => {
  await t.go('festival'); await t.hour(23); await t.ev(() => { T.s.memory.set('whale', 1); T.s.memory.set('flock', 1); }); await t.map(); await t.run(12, 1 / 30); await t.shot('1'); await t.run(10, 1 / 30); await t.shot('2'); await t.run(8, 1 / 30); await t.shot('3'); await t.run(10, 1 / 30); await t.shot('4'); await t.run(10, 1 / 30); await t.shot('5'); await t.run(45, 1 / 20); await t.shot('6-after'); t.ok('once', await t.ev(() => !T.s.memory.get('whale', 0) && !T.s.memory.get('flock', 0)));
};
