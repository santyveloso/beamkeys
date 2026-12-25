/** The words of the teaser as white shapes on black, one picture each: node tools/title.mjs <folder>. tools/title.py lights them with the film. The name is cast like concrete: thick stems, hairline gaps, cut corners. */
import { launch } from './browser.mjs'; import { mkdirSync, writeFileSync } from 'node:fs';
const dir = process.argv[2]; mkdirSync(dir, { recursive: true });
const S = 87, C = 17, K = 63, T = 86, H = 596, W = 2 * S + C, B = 366;
const G = {
  P: [W, [[0, 0], [W - K, 0], [W, K], [W, B - K], [W - K, B], [S, B], [S, H], [0, H]], [[S, T], [S + C, T], [S + C, B - T], [S, B - T]]],
  E: [146, [[0, 0], [146, 0], [146, T], [S, T], [S, 255], [134, 255], [134, 341], [S, 341], [S, H - T], [146, H - T], [146, H], [0, H]]],
  N: [W, [[0, 0], [W - K, 0], [W, K], [W, H], [S + C, H], [S + C, T], [S, T], [S, H], [0, H]]],
  D: [W, [[0, 0], [W - K, 0], [W, K], [W, H - K], [W - K, H], [0, H]], [[S, T], [S + C, T], [S + C, H - T], [S, H - T]]],
  U: [W, [[0, 0], [S, 0], [S, H - T], [S + C, H - T], [S + C, 0], [W, 0], [W, H - K], [W - K, H], [K, H], [0, H - K]]],
  L: [122, [[0, 0], [S, 0], [S, H - T], [122, H - T], [122, H], [0, H]]],
  M: [399, [[0, 0], [191 - K, 0], [191, K], [191, H - T], [208, H - T], [208, K], [208 + K, 0], [399, 0], [399, H], [312, H], [312, T], [295, T], [295, H - K], [295 - K, H], [104 + K, H], [104, H - K], [104, T], [S, T], [S, H], [0, H]]],
};
const cast = (text, h, y, gap) => { const k = h / H; let x = 0; const parts = [...text].map((c) => { const [w, ...rings] = G[c], d = rings.map((r) => 'M' + r.map(([a, b]) => `${(x + a) * k} ${b * k}`).join('L') + 'z').join(''); x += w + gap; return d; }), wide = (x - gap) * k; return `<path transform="translate(${960 - wide / 2} ${y - h / 2})" fill="#fff" fill-rule="evenodd" d="${parts.join('')}"/>`; };
const small = (t, y) => `<text x="${960 + 27 * 0.21}" y="${y}" text-anchor="middle" font-family="Helvetica Neue" font-weight="700" font-size="27" letter-spacing="${27 * 0.42}" fill="#fff">${t}</text>`;
const b = await launch(['--hide-scrollbars']);
try {
  const p = await b.newPage(); await p.setViewport({ width: 1920, height: 804 });
  for (const [name, s] of [['intro', small('INTRODUCING', 716)], ['drop', cast('PENDULUM', 620, 402, C)], ['name', cast('PENDULUM', 138, 98, 470)], ['now', small('AVAILABLE NOW', 652)]]) { await p.setContent(`<body style="margin:0;background:#000"><svg width="1920" height="804" style="display:block">${s}</svg>`); writeFileSync(`${dir}/${name}.png`, await p.screenshot()); }
} finally { await b.close(); }
