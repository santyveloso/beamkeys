export default async (t) => {
  await t.go('salt'); await t.tap('KeyQ', 0.7); await t.tap('KeyY', 0.8); await t.tap('KeyO', 0.6); await t.down('KeyT'); await t.run(1.5, 1 / 30); await t.shot('0-before');
  await t.down('Backspace'); await t.run(1); await t.shot('1-dark');
  t.ok('only the glass goes on', await t.ev(() => T.show.engine.mirrorShow === 1 && T.show.mixer.gate > 0));
  await t.hour(23.5); await t.run(0.5); await t.shot('1b-night'); await t.run(1); 
  await t.up('KeyT'); await t.up('Backspace'); await t.tap('Escape'); await t.run(2); await t.tap('KeyE'); t.ok('on foot', await t.ev(() => T.ctl.walker.active));
  await t.run(0.5); await t.stand(11, 3, 0); await t.run(0.2); await t.shot('2-foot'); 
  await t.down('KeyW'); await t.run(1.6); await t.shot('3-near'); await t.run(1.25); await t.shot('4-close');
  for (let i = 0; i < 40 && !(await t.found('salt')); i++) await t.run(0.05); await t.shot('5-through');
  t.ok('through', await t.found('salt')); await t.run(1.5); await t.up('KeyW'); await t.shot('6-inside');
  const x = await t.ev(() => T.ctl.walker.x); await t.down('KeyD'); await t.run(1); await t.up('KeyD'); t.ok('right is left', (await t.ev(() => T.ctl.walker.x)) > x + 1);
  await t.ev(() => { T.ctl.walker.yaw += Math.PI; }); await t.run(0.3); await t.shot('7-back');
  await t.ev(() => T.ctl.sit()); await t.run(0.3); await t.up('KeyT'); await t.down('KeyQ'); await t.run(0.5); await t.shot('8-desk');
  t.ok('the first key is the last', await t.ev(() => T.show.voices.voices.some((v) => v.code === 'KeyP' && !v.releasing) && !T.show.voices.voices.some((v) => v.code === 'KeyQ' && !v.releasing)));
  await t.up('KeyQ'); await t.ev(() => T.ctl.explore()); await t.run(0.2); await t.stand(11, -6, 0); await t.down('KeyW'); await t.run(2.5); await t.up('KeyW');
  t.ok('back the same way', await t.ev(() => !T.ctl.walker.mirrored && T.show.engine.mirrorShow === 0)); await t.shot('9-after');
};
