export default async (t) => {
  const cam = { pos: [0, 5, 40], look: [0, 12, -5], fov: 60 }, tip = () => t.ev(() => { const L = T.show.engine.world.loose; let y = 0; for (const h of L.heads) y += Math.abs(h.head.pos.x) + h.head.pos.y; return y / L.heads.length; }), far = async (n) => { let a = 1e9, b = -1e9; for (let i = 0; i < n; i++) { await t.run(0.7, 1 / 20); const y = await tip(); a = Math.min(a, y); b = Math.max(b, y); } return b - a; };
  await t.go('festival'); await t.down('KeyP'); t.ok('at full speed nothing breathes', (await far(8)) < 0.001); await t.shot('0-before', cam); await t.up('KeyP');
  for (let i = 0; i < 6; i++) await t.tap('ArrowLeft'); await t.down('KeyP'); await t.run(16, 1 / 20); const d = await far(16); t.ok('slowly it does', d > 0.4 && (await t.found('festival')), d.toFixed(2)); await t.run(14, 1 / 20); for (let i = 0, a = 1e9, b = -1; i < 14; i++) { const y = await tip(); if (y < a) { a = y; await t.shot('1-out', cam); } if (y > b) { b = y; await t.shot('2-in', cam); } await t.run(0.65, 1 / 20); } await t.shot('2-crowd');
  await t.up('KeyP'); await t.run(34, 1 / 20); await t.shot('3-after', cam); t.ok('and then it rests', (await far(4)) < 0.4);
};
