export default async (t) => {
  await t.go('club'); await t.ev(() => T.ctl.explore()); await t.run(0.2); await t.stand(-5, 7, -1.57); await t.down('KeyW'); await t.run(1.5); await t.up('KeyW'); t.ok('nothing without them', !(await t.found('club')));
  await t.ev(() => T.ctl.sit()); for (let i = 0; i < 3; i++) await t.tap('ArrowLeft'); await t.down('KeyZ'); await t.run(1); await t.shot('0-before'); await t.ev(() => T.ctl.explore()); await t.run(0.3);
  await t.stand(-5.5, 6, -1.57); await t.run(0.3); await t.shot('1-foot'); await t.down('KeyD'); await t.up('KeyD'); await t.down('KeyW');
  const cam = { pos: [0, 3.9, 15], look: [0, 1.6, 2], fov: 66 }; await t.run(0.7); await t.shot('2-cut', cam); await t.run(0.5); await t.shot('3-ring', cam); await t.run(0.4); await t.shot('4', cam); await t.run(0.8); await t.shot('5-foot'); await t.up('KeyW');
  t.ok('a tune when you cross them', await t.found('club')); await t.run(4, 1 / 20); await t.shot('6-after', cam);
};
