/** Root mean square speed in m/s. Opposite movements must not cancel out.
 * A new rig or a jump into the editor starts with no inferred motion. */
export class CableSpeed {
  private rig?: Float64Array;
  private previous = new Float64Array(0);

  measure(lengths: Float64Array | undefined, dt: number) {
    if (!lengths || lengths !== this.rig || dt <= 0) {
      this.rig = lengths;
      if (lengths) this.previous = lengths.slice();
      return 0;
    }
    let sum = 0;
    for (let i = 0; i < lengths.length; i++) {
      const delta = lengths[i] - this.previous[i];
      sum += delta * delta;
      this.previous[i] = lengths[i];
    }
    return lengths.length ? Math.sqrt(sum / lengths.length) / dt : 0;
  }
}

/** The heavy block winds at 0.5 m/s at most and drifts near 0.1 by itself.
 * Ignore the last settling and leave headroom for the stage effects. */
export function motorLevel(speed: number) {
  const moving = Math.max(0, speed - 0.02);
  return 0.72 * moving / (moving + 0.3);
}
