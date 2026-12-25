export default async (t) => {
  await t.go('club'); const heard = () => t.ev(() => T.show.voices.voices.filter((v) => v.source === 'nobody').map((v) => v.code));
  for (let r = 0; r < 4; r++) for (const [k, s] of [['KeyQ', 0.7], ['KeyD', 0.4], ['KeyT', 0.8], ['KeyD', 0.4]]) { await t.tap(k, s); await t.run(0.2); } await t.tap('KeyR', 0.05); await t.run(0.05); await t.tap('KeyT', 0.7); await t.run(1);
  await t.run(140, 1 / 12); t.ok('quiet at first', (await heard()).length === 0); await t.run(150, 1 / 12); await t.shot('0-waiting'); t.ok('still alone', !(await t.found('nobody'))); await t.run(14, 1 / 30); t.ok('after five minutes', await t.found('nobody'));
  const seen = new Set(), slip = []; for (let i = 0; i < 500; i++) { await t.run(0.1, 1 / 20); for (const c of await heard()) seen.add(c); if ((await heard()).includes('KeyR')) slip.push(i); if (i === 40) await t.page.screenshot({ path: '.tmp/segredos/nobody-1.jpg', quality: 90, type: 'jpeg' }); } t.ok('your keys', seen.has('KeyQ') && seen.has('KeyD') && seen.has('KeyT'), [...seen].join(' ')); t.ok('with your slip', slip.length > 0); await t.page.screenshot({ path: '.tmp/segredos/nobody-2.jpg', quality: 90, type: 'jpeg' });
  await t.tap('KeyP', 0.5); await t.run(4, 1 / 30); t.ok('it leaves the rest to you', (await heard()).length === 0);
};
