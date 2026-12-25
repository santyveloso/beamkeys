export default async (t) => {
  const cam = { pos: [2.05, 1.42, 3.1], look: [2.75, 0.75, 2.55], fov: 40 }, wide = { pos: [1.8, 1.65, 2.2], look: [2.7, 0.6, 0.3], fov: 62 };
  await t.go('cafe', true); await t.shot('0-before', cam); await t.shot('0b-wide', wide); await t.run(12, 1 / 12); t.ok('still when it is quiet below', !(await t.found('cafe')));
  await t.ev(() => T.ctl.visit('cellar')); await t.wait(600); await t.run(0.3); await t.ev(() => T.ctl.sit()); await t.run(0.2); await t.down('KeyF'); await t.run(0.4); await t.down('KeyY'); await t.run(0.2); await t.ev(() => T.ctl.explore()); await t.run(0.2);
  await t.go('cafe', true); await t.run(4, 1 / 30); await t.shot('1', cam); await t.run(6, 1 / 30); await t.shot('2', cam); await t.run(0.12); await t.shot('3', cam); await t.run(0.12); await t.shot('4', cam); await t.shot('5-wide', wide); await t.shot('6-counter', { pos: [-1.2, 1.7, 0.2], look: [-2.05, 1.15, -0.9], fov: 45 }); await t.shot('7-door', { pos: [1.4, 1.7, 3.6], look: [1.6, 0.9, -4], fov: 74 });
  t.ok('all turn to the door', await t.found('cafe'));
};
