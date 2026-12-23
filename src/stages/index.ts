import type { RigInfo } from '../core/animations';
import type { Stage, StageId } from '../core/types';
import type { CrowdZone } from '../render/crowd';
import { arena } from './arena';
import { club } from './club';
import { festival } from './festival';
import { lattice } from './lattice';
import { loops } from './loops';

export type CameraId = 'crowd' | 'wide' | 'drone' | 'stage';
export interface CameraShot { pos: [number, number, number]; look: [number, number, number]; fov: number }

/** Everything about a venue that the user does not edit. */
export interface Venue {
  id: StageId;
  en: string;
  pt: string;
  rig: RigInfo;
  crowd: CrowdZone[];
  cameras: Record<CameraId, CameraShot>;
  /** Height of the reflective floor, and which area is reflective (x0, z0, x1, z1). */
  mirror: { y: number; rect: [number, number, number, number]; wet: number };
  ground: 'field' | 'floor';
  /** Indoor shell, metres: half width, height, back z, front z. */
  room: { half: number; height: number; back: number; front: number; style: 'arena' | 'club' | 'hall' } | null;
  haze: number;
  fog: number;
  bounds: [number, number, number, number];
  build(): Stage;
}
export const VENUES: Record<StageId, Venue> = { festival, arena, club, loops, lattice };
export const STAGE_IDS: StageId[] = ['festival', 'arena', 'club', 'loops', 'lattice'];
