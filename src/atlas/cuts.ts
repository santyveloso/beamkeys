/** Which part of every venue stands on the map, in its own metres. Rooms lose their roof and front wall, like an architect's model. */
import type { StageId } from '../core/types';
export interface Cut { /** x0, y0, z0, x1, y1, z1 */ box: [number, number, number, number, number, number]; /** Clay is simplified to this grid. */ cell?: number; shell?: number; /** Thickness of LED lines. */ line?: number; /** Spacing of people. */ sparse?: number }
export const CUTS: Record<StageId, Cut> = {
  festival: { box: [-30, 0.02, -16, 30, 30, 26] }, arena: { box: [-42.3, 0.02, -20.3, 42.3, 21, 52], sparse: 2.4 }, club: { box: [-9.7, 0.02, -7.2, 9.7, 4.1, 14] },
  loops: { box: [-34.3, 0.02, -28.3, 34.3, 22, 26], sparse: 2 }, lattice: { box: [-13.3, 0.02, -10.3, 13.3, 9.3, 17] }, street: { box: [-24, 0.02, -60, 24, 30, 34] }, town: { box: [-24.5, 0.02, -23.5, 24.5, 22, 23.5] }, cafe: { box: [-4.3, 0.02, -4.8, 4.3, 3.1, 4.2], line: 0.05 },
  cellar: { box: [-9, 0.02, -15, 9, 3.4, 13] }, warehouse: { box: [-13, 0.02, -15, 13, 6.4, 15] }, monolith: { box: [-21, 0.02, -24.3, 21, 23, 17] }, well: { box: [-13, 0.02, -13, 13, 30, 6] }, shards: { box: [-26, -4, -26, 26, 40, 18], line: 0.2 },
  eightball: { box: [-34, 0.02, -16, 34, 30, 34], sparse: 1.8 }, paperbark: { box: [-34, 0.02, -20, 34, 26, 34], sparse: 1.8 }, wicker: { box: [-23, 0.02, -13, 26, 30, 28], sparse: 1.6, shell: 0.22 }, helix: { box: [-32, 0.02, -28, 32, 32, 26], sparse: 2 },
  champagne: { box: [-29, -0.4, -31, 29, 30, 34], sparse: 1.8 },
  wave: { box: [-44, 0.02, -46, 44, 38, 46], sparse: 1.9 },
  lagoon: { box: [-32, -1.2, -14, 32, 32, 31], sparse: 1.8 },
  bando: { box: [-104, 0.02, -114, 104, 124, 40], sparse: 5, line: 0.5 },
  dam: { box: [-112, 0.02, -204, 112, 190, 70], sparse: 5, line: 0.6 },
  works: { box: [-18.3, 0.02, -10.3, 18.3, 12, 40], sparse: 2 },
  dunes: { box: [-27, 0.02, -19, 27, 14, 30], cell: 0.7, sparse: 1.8 }, salt: { box: [-26, 0.02, -18, 26, 16, 30] },
};
