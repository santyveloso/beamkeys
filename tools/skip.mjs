// Lets a test pass over seconds of the game without sitting through them.
/** Plays the next `ms` of the game at once: the app's own frame, 1/60 s at a time, so walking, doors and the clock do what they always do. Nothing is drawn meanwhile. Page timers, CSS and sound stay in real time. */
export const skip = (page, ms) => page.evaluate((frames) => {
  const { ctl } = window.beamkeysTest, gl = WebGL2RenderingContext.prototype, kept = {};
  for (const n of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) { kept[n] = gl[n]; gl[n] = () => {}; }
  let t = ctl.last || performance.now();
  try { for (let i = 0; i < frames; i++) { cancelAnimationFrame(ctl.raf); ctl.frame((t += 1000 / 60)); } }
  finally { Object.assign(gl, kept); ctl.last = 0; } // the next real frame starts a new count
}, Math.round((ms * 60) / 1000));
/** Waits for a journey to end: the place has changed, the fade is over and the new stage is loaded. */
export const arrived = (page, id) => page.waitForFunction((id) => { const { ctl, store } = window.beamkeysTest; return store().doc.stage.id === id && ctl.show.engine.venue.id === id && !ctl.travelling && !store().fade && !store().map; }, { timeout: 15000 }, id);
