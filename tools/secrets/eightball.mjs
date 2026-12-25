export default async (t) => {
  const cam = { pos: [-22, 6, 52], look: [2, 12, 14], fov: 74 }; await t.go('eightball'); await t.run(1); await t.tap('Space'); await t.run(2); t.ok('an ordinary Drop is only a Drop', !(await t.found('eightball')));
  await t.ev(() => T.ctl.sit()); await t.run(3, 1 / 30); await t.shot('0-before'); await t.shot('0b-ball', { pos: [0, 5, 40], look: [0.6, 9.4, 49], fov: 50 });
  const ask = async (n) => { await t.tap('Space'); const a = await t.ev(() => T.s.memory.get('asked', '')); await t.run(2.85, 1 / 30); await t.shot(`${n}-a`); await t.shot(`${n}-a2`, cam); await t.run(1.6, 1 / 30); await t.shot(`${n}-b`); await t.shot(`${n}-b2`, cam); await t.run(12, 1 / 20); return a; };
  const one = await ask('1'); t.ok('it answers', await t.found('eightball'), ''); await t.tap('Space'); t.ok('the same question, the same answer', (await t.ev(() => T.s.memory.get('asked', ''))) === one); await t.run(14, 1 / 15); const all = new Set([one]);
  for (const k of ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP']) { if (all.size > 2) break; await t.down(k); await t.run(0.2); const next = await t.ev(async (c) => { const m = await import('/src/secrets/eightball.ts'), n = new Date(); return m.answer(c, `${n.getFullYear()}-${n.getMonth()}-${n.getDate()}`); }, [k]); if (!all.has(next)) { all.add(next); await ask(String(all.size)); } await t.up(k); await t.run(0.3); }
  t.ok('three kinds of answer', all.size === 3);
};
