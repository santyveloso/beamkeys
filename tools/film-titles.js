// Everything drawn over the picture: the keys being held, soft cuts and the two lines of text.
const FONT = '"Archivo Variable", "Helvetica Neue", sans-serif';
window.paint = (g, W, H, z, s, i, n, fps, bpm) => {
  const b = ((i / fps) * bpm) / 60, ease = (a, c) => { const u = Math.min(1, Math.max(0, (b - a) / (c - a))); return u * u * (3 - 2 * u); };
  // The place we are leaving stays for a moment, only where it was bright.
  const tail = window.tail?.[i];
  if (tail) { g.globalCompositeOperation = 'lighten'; g.globalAlpha = 1 - (i + 1) / (window.tail.length + 1); g.drawImage(tail, 0, 0, W, H); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
  // A wash of coloured light on the cut.
  if (s.wash) { const a = Math.max(0, 1 - b / s.wash[1]) ** 2; if (a > 0.01) { g.globalCompositeOperation = 'screen'; g.globalAlpha = a; g.fillStyle = s.wash[0]; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; } }
  if (s.fadeOut) { const a = Math.max(0, (b - (s.beats - s.fadeOut)) / s.fadeOut); g.globalAlpha = a; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  if (s.black) { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); }
  // Keys: only the ones this shot plays, bright while held.
  if (!s.end) {
    const list = [...new Set(s.keys.filter((k) => k[2] !== 'DARK').map((k) => k[2]))]; let x = W - 40 * z; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const k of list.reverse()) {
      const cw = (k === 'SPACE' ? 118 : 38) * z, y = H - 74 * z; x -= cw; let on = 0;
      for (const [d, u, c] of s.keys) if (c === k && b >= d) on = Math.max(on, b < u ? 1 : 1 - (b - u) * 2.5);
      g.globalAlpha = 0.3 + 0.7 * Math.max(0, on); g.beginPath(); g.roundRect(x, y, cw, 38 * z, 8 * z); g.lineWidth = 1.4 * z; g.strokeStyle = '#fff'; g.stroke();
      if (on > 0) { g.globalAlpha = on; g.fillStyle = '#fff'; g.fill(); }
      g.globalAlpha = 0.3 + 0.7 * Math.max(0, on); g.fillStyle = on > 0.5 ? '#000' : '#fff'; g.font = `600 ${16 * z}px ${FONT}`; g.fillText(k, x + cw / 2, y + 20 * z); x -= 8 * z;
    }
    g.globalAlpha = 1;
  }
  if (s.end) {
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.globalAlpha = ease(0.5, 2); g.font = `700 ${64 * z}px ${FONT}`; g.letterSpacing = `${18 * z}px`; g.fillText('BEAMKEYS', W / 2 + 9 * z, H / 2 - 8 * z);
    g.globalAlpha = 0.7 * ease(2, 3.5); g.font = `500 ${18 * z}px ${FONT}`; g.letterSpacing = `${1 * z}px`; g.fillText('A light show you play on your keyboard', W / 2, H / 2 + 52 * z); g.letterSpacing = '0px'; g.globalAlpha = 1;
    const out = ease(s.beats - 1.5, s.beats); if (out) { g.globalAlpha = out; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  }
};
