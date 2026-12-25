export default async (t) => {
  const cam = { pos: [2.5, 2, 21], look: [-4, 4.5, 12], fov: 66 };
  await t.go('street', true); await t.shot('0-before', cam); await t.shot('0b-near', { pos: [-1.5, 1.7, 17.4], look: [-3, 0, 15.4], fov: 55 });
  await t.ev(() => T.ctl.visit('well')); await t.wait(600); await t.run(0.3); await t.ev(() => T.ctl.sit()); await t.run(0.2);
  await t.down('KeyY'); await t.run(0.5); await t.ev(() => T.ctl.explore()); await t.run(0.3);
  await t.go('street', true); await t.run(4, 1 / 30); await t.shot('1', cam); await t.run(3, 1 / 30); await t.shot('2', cam); await t.shot('3-far', { pos: [0, 1.9, 27], look: [-1, 4, 0], fov: 62 });
  await t.stand(-1, 18, 0.7, 0.3); await t.run(1); await t.shot('4-foot'); await t.hour(23.5); await t.run(1); await t.shot('5-night', cam); t.ok('comes up through the cover', await t.found('street'));
  await t.ev(() => T.ctl.visit('well')); await t.wait(600); await t.run(0.3); await t.go('street', true); await t.run(1); await t.shot('6-after', cam);
  t.ok('silent when you left it silent', await t.ev(() => !T.s.here.pose));
};
