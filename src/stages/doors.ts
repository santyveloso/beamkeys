/** How the places of the city connect. A door knows where it leads; you come out of the door that leads back. */
import type { StageId } from '../core/types';

export interface Door {
  to: StageId;
  x: number;
  z: number;
  /** Direction the door faces, degrees: 0 = +z, 90 = +x. */
  n: number;
  /** Half the width of the opening. */
  w?: number;
  /** Drawn by the venue itself instead of the standard exit. */
  own?: boolean;
  /** Outdoors there are no doors: an arch, or a trail between two posts. */
  look?: 'arch' | 'trail';
}
export const DOORS: Record<StageId, Door[]> = {
  street: [
    { to: 'cafe', x: -7.9, z: 14, n: 90, own: true }, { to: 'warehouse', x: -7.9, z: -8, n: 90, own: true }, { to: 'club', x: -7.9, z: -30, n: 90, own: true },
    { to: 'lattice', x: 7.9, z: 4, n: -90, own: true }, { to: 'loops', x: 7.9, z: -16, n: -90, own: true }, { to: 'arena', x: 7.9, z: -36, n: -90, own: true },
    { to: 'monolith', x: 7.9, z: 24, n: -90, own: true },
    { to: 'eightball', x: -7.9, z: 27, n: 90, w: 1.6, own: true },
    { to: 'helix', x: -7.9, z: -43.5, n: 90, w: 1.1, own: true },
    { to: 'wicker', x: 7.9, z: 13.9, n: -90, w: 1, own: true },
    { to: 'paperbark', x: 7.9, z: 18.4, n: -90, w: 1.3, own: true },
    { to: 'festival', x: 0, z: -51.6, n: 0, w: 3.8, own: true },
    { to: 'town', x: 0, z: 33.6, n: 180, w: 1.4, own: true },
  ],
  town: [
    { to: 'street', x: 0, z: 18.6, n: 180, w: 1.5, own: true }, { to: 'festival', x: 0, z: -15.5, n: 0, w: 1.6, own: true },
    { to: 'cafe', x: -14.8, z: -3, n: 90, own: true }, { to: 'loops', x: -15.2, z: 8.1, n: 90, own: true }, { to: 'club', x: 14.9, z: -0.1, n: -90, own: true },
  ],
  cafe: [{ to: 'street', x: -1.6, z: 4.4, n: 180 }, { to: 'cellar', x: 2.4, z: -4.4, n: 0, own: true }],
  cellar: [{ to: 'cafe', x: 0, z: 20.8, n: 180 }, { to: 'well', x: -6.5, z: 3, n: 90, own: true }],
  well: [{ to: 'cellar', x: 0, z: 10.5, n: 180 }],
  eightball: [{ to: 'street', x: 0, z: 61, n: 180, w: 1.6, look: 'arch' }, { to: 'lagoon', x: -18, z: 60, n: 180, w: 1.5, look: 'trail' }],
  helix: [{ to: 'street', x: 0, z: 43.2, n: 180 }, { to: 'bando', x: -39.2, z: 20, n: 90 }],
  wicker: [{ to: 'street', x: 6, z: 58, n: 180, w: 1.5, look: 'trail' }, { to: 'dunes', x: -12, z: 57, n: 155, w: 1.5, look: 'trail' }, { to: 'wave', x: 15.5, z: 55, n: -150, w: 1.4, look: 'trail' }],
  dunes: [{ to: 'wicker', x: -16.6, z: 35.6, n: 146, w: 1.6, own: true }, { to: 'salt', x: 16.6, z: 35.6, n: -146, w: 1.6, own: true }],
  salt: [{ to: 'dunes', x: 0, z: 62.6, n: 180, w: 1.3, look: 'trail' }, { to: 'champagne', x: -30, z: 50, n: 145, w: 1.3, look: 'trail' }],
  wave: [{ to: 'wicker', x: 0, z: 74, n: 180, w: 1.8, look: 'trail' }],
  lagoon: [{ to: 'eightball', x: 66, z: 9, n: -90, w: 1.4, look: 'trail' }],
  champagne: [{ to: 'salt', x: 0, z: 58, n: 180, w: 1.6, look: 'trail' }],
  bando: [{ to: 'helix', x: 0, z: 158, n: 180, w: 1.8, look: 'trail' }],
  paperbark: [{ to: 'street', x: 0, z: 44.6, n: 180, w: 1.5, look: 'trail' }],
  monolith: [{ to: 'street', x: 0, z: 23.8, n: 180, own: true }],
  shards: [{ to: 'warehouse', x: 0, z: 12.6, n: 180 }],
  warehouse: [{ to: 'street', x: 0, z: 23.8, n: 180 }, { to: 'shards', x: -11.7, z: 17, n: 90, own: true }],
  festival: [{ to: 'street', x: 0, z: 64, n: 180, w: 2, look: 'arch' }, { to: 'dam', x: 59.2, z: 24, n: -90, w: 1.8, look: 'trail' }],
  dam: [{ to: 'festival', x: 82.4, z: 5, n: -90, w: 2.2, own: true }],
  arena: [{ to: 'street', x: -18.4, z: 47.6, n: 180 }],
  club: [{ to: 'street', x: 6.4, z: 20.8, n: 180 }],
  loops: [{ to: 'street', x: 0, z: 37.7, n: 180 }],
  lattice: [{ to: 'street', x: 9, z: 27.7, n: 180 }],
};
/** True when you are on the threshold: in front of the opening and less than a step away. */
export function inDoor(d: Door, x: number, z: number): boolean {
  const a = (d.n * Math.PI) / 180, dx = x - d.x, dz = z - d.z, out = dx * Math.sin(a) + dz * Math.cos(a), side = dx * Math.cos(a) - dz * Math.sin(a);
  return Math.abs(side) < (d.w ?? 0.9) && Math.abs(out) < 0.95;
}
/** Where you stand after walking in from `from`, two metres in front of the door, looking away from it. */
export function arrival(at: StageId, from?: StageId): { x: number; z: number; yaw: number } {
  const d = DOORS[at].find((q) => q.to === from) ?? DOORS[at][0], a = (d.n * Math.PI) / 180;
  if (at === 'street' && !from) return { x: 0, z: 27, yaw: 0 };
  return { x: d.x + Math.sin(a) * 2, z: d.z + Math.cos(a) * 2, yaw: a + Math.PI };
}
