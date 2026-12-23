/** Things the editor can add, with sensible defaults. */
import { isFixture, type Item, type ItemKind } from '../core/types';
import { FLOOR } from '../stages/kit';

export const LIBRARY: { kinds: ItemKind[]; title: 'light' | 'effects' | 'stage' }[] = [
  { title: 'light', kinds: ['beam', 'spot', 'wash', 'strobe', 'blinder', 'laser'] },
  { title: 'effects', kinds: ['flame', 'co2', 'spark', 'confetti', 'firework'] },
  { title: 'stage', kinds: ['truss', 'screen', 'deck', 'speaker', 'wall'] },
];
/** Default zone for each kind, matching the groups the stages use. */
export const GROUP: Partial<Record<ItemKind, string>> = { beam: 'beams', spot: 'spots', wash: 'washes', strobe: 'strobes', blinder: 'blinders', laser: 'lasers', flame: 'flames', co2: 'co2', spark: 'sparks', confetti: 'confetti', firework: 'fireworks', truss: 'truss', screen: 'screens', deck: 'deck', speaker: 'pa', wall: 'walls' };

export const HANGS: ItemKind[] = ['beam', 'spot', 'wash', 'strobe', 'blinder', 'laser'];
const SIZE: Partial<Record<ItemKind, Item['s']>> = { truss: [8, 0, 0.5], screen: [4, 2.5, 0.2], deck: [4, 0.6, 3], wall: [5, 3, 0.3], speaker: [1, 2, 1] };

export const newId = (kind: string) => `${kind}-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
export function newItem(kind: ItemKind, p: Item['p'], hung: boolean): Item {
  const it: Item = { id: newId(kind), kind, group: GROUP[kind] ?? kind, p, r: [0, 0, 0], s: SIZE[kind] ?? [1, 1, 1] };
  if (kind === 'beam' || kind === 'spot' || kind === 'wash') { it.r = hung ? [0, 0, 0] : FLOOR; it.aim = hung ? [0, -20] : [0, 45]; }
  else if (isFixture(kind)) it.aim = [0, hung ? -10 : 15];
  if (kind === 'screen') it.content = 'show';
  if (kind === 'speaker') it.content = 'sub';
  if (kind === 'truss') it.content = 'led';
  return it;
}
