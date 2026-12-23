import type { RigInfo } from '../core/animations';
import type { Stage, StageId } from '../core/types';
import type { CrowdZone } from '../render/crowd';
import type { Obstacle } from '../explore/walk';
import type { FabricPlan } from '../render/fabric';
import type { ModelBuilder } from '../render/builder';
import { arena } from './arena';
import { cafe } from './cafe';
import { cellar } from './cellar';
import { club } from './club';
import { festival } from './festival';
import { lattice } from './lattice';
import { loops } from './loops';
import { monolith } from './monolith';
import { shards } from './shards';
import { street } from './street';
import { tide } from './tide';
import { warehouse } from './warehouse';
import { well } from './well';

export type CameraId = 'crowd' | 'wide' | 'drone' | 'stage';
export interface CameraShot { pos: [number, number, number]; look: [number, number, number]; fov: number }

type V3 = [number, number, number];
/** Tools a venue uses to furnish itself. */
export interface Decor {
  b: ModelBuilder;
  /** Box that shines by itself: centre, size, turn around Y in degrees, linear colour, turn around X in radians. */
  glow(p: V3, size: V3, ry: number, color: V3, rx?: number): void;
  /** Thin line of light between two points. */
  line(a: V3, b: V3, width: number, color: V3): void;
  /** Neon lettering facing `ry` degrees (0 = +z). */
  sign(text: string, p: V3, ry: number, w: number, h: number, color: string, gain: number): void;
  /** Light source that falls on everything around it. */
  lamp(p: V3, color: V3, radius: number): void;
}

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
  ground: 'field' | 'floor' | 'street' | 'void' | 'water';
  sky?: 'night' | 'dusk';
  /** Cloth ribbons on winches. */
  fabric?: FabricPlan;
  /** Indoor shell, metres: half width, height, back z, front z. */
  room: { half: number; height: number; back: number; front: number; style: 'arena' | 'club' | 'hall' | 'plain' | 'vault'; wall?: V3; brick?: boolean; open?: boolean } | null;
  haze: number;
  fog: number;
  bounds: [number, number, number, number];
  /** A place to walk through, without a light desk. */
  place?: boolean;
  /** Where people can walk, if not the whole room. */
  walk?: [number, number, number, number];
  /** Furniture that stops people but not light. */
  solid?: Obstacle[];
  decor?(d: Decor): void;
  build(): Stage;
}
export const VENUES: Record<StageId, Venue> = { festival, arena, club, loops, lattice, street, cafe, cellar, warehouse, monolith, well, shards, tide };
export const STAGE_IDS: StageId[] = ['festival', 'arena', 'club', 'loops', 'lattice', 'cellar', 'warehouse', 'monolith', 'well', 'shards', 'tide', 'street', 'cafe'];
