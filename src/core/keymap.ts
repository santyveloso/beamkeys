import { ANIM_BY_ID } from './animations';
import type { KeyMap, Layer } from './types';

export const AMBIENCE_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0'];
/** Playable rows by physical position; the printed letter depends on the user's layout. */
export const KEY_ROWS: string[][] = [
  ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP'],
  ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL'],
  ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM'],
];
export const PLAY_KEYS = KEY_ROWS.flat();
export const DROP_KEY = 'Space';
export const BLACKOUT_KEY = 'Backspace';

export function defaultLayer(anim: string): Layer {
  const a = ANIM_BY_ID.get(anim);
  if (!a) throw new Error(`Unknown animation: ${anim}`);
  return { anim, groups: [], speed: 1, size: 1, color: null, attack: a.attack, release: a.release };
}

const DEFAULTS = [
  ['tornado', 'swirl', 'sweepLeft', 'sweepRight', 'wave', 'fan', 'spiral', 'circle', 'cross', 'breathe'],
  ['strobe', 'randomStrobe', 'chase', 'pulse', 'blinders', 'sparkle', 'oddEven', 'rise', 'hit'],
  ['laserFan', 'laserTunnel', 'flames', 'co2', 'sparks', 'confetti', 'fireworks'],
];

export function defaultKeyMap(): KeyMap {
  const map: KeyMap = {};
  KEY_ROWS.forEach((row, r) => row.forEach((code, i) => (map[code] = { layers: [defaultLayer(DEFAULTS[r][i])] })));
  return map;
}
/** What the space bar plays, on top of a full-rig flash. */
export const DROP_LAYERS: Layer[] = [
  { ...defaultLayer('fan'), speed: 2, size: 1.1 },
  { ...defaultLayer('hit'), release: 1.2 },
  ...['blinders', 'laserFan', 'flames', 'co2', 'confetti', 'sparks'].map(defaultLayer),
];
