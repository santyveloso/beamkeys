export default async (t) => {
  const cam = { pos: [0, 5, 21], look: [0, 12.5, -2], fov: 60 }; await t.go('monolith'); await t.shot('0-before'); await t.down('Backspace'); await t.run(2, 1 / 12); t.ok('a short dark shows nothing', !(await t.found('monolith'))); await t.run(4.5, 1 / 30); await t.shot('1'); await t.run(5, 1 / 30); await t.shot('2'); await t.shot('2b', cam); t.ok('it sees', await t.found('monolith')); await t.run(1); await t.shot('2c', cam);
  await t.ev(() => { T.show.engine.flown = 'low'; }); await t.run(40, 1 / 12); await t.shot('3-sky', cam); await t.shot('4-sky'); await t.hour(4); await t.run(1); await t.shot('5-later', cam); await t.up('Backspace'); await t.run(1.5, 1 / 30); await t.shot('6-after');
};
