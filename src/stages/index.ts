import type * as THREE from 'three';
import type { RigInfo } from '../core/animations';
import type { Stage, StageId } from '../core/types';
import type { CrowdZone } from '../render/crowd';
import type { Stroll } from '../explore/folk';
import type { Obstacle } from '../explore/walk';
import type { Toys } from '../explore/toys';
import type { FabricPlan } from '../render/fabric';
import type { ModelBuilder } from '../render/builder';
import { arena } from './arena';
import { bando } from './bando';
import { cafe } from './cafe';
import { cellar } from './cellar';
import { club } from './club';
import { dam } from './dam';
import { dunes } from './dunes';
import { eightball } from './eightball';
import { festival } from './festival';
import { helix } from './helix';
import { lagoon } from './lagoon';
import { lattice } from './lattice';
import { loops } from './loops';
import { monolith } from './monolith';
import { paperbark } from './paperbark';
import { salt } from './salt';
import { champagne } from './champagne';
import { shards } from './shards';
import type { Uniforms } from '../render/lit';
import type { Mesh } from 'three';
import type { VenueScene } from '../render/springs';
import { street } from './street';
import { town } from './town';
import { warehouse } from './warehouse';
import { wave } from './wave';
import { well } from './well';
import { wicker } from './wicker';
import { works } from './works';

export type CameraId = 'crowd' | 'wide' | 'drone' | 'stage';
export interface CameraShot { pos: [number, number, number]; look: [number, number, number]; fov: number; /** Metres this shot rolls forward and back, slowly and dead straight, instead of swaying. */ dolly?: number }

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
  /** Glowing balloon with a label on it, facing the audience. */
  ball(p: V3, r: number, color: string, label: string, gain: number): void;
  /** Woven basket lantern with a bulb inside. */
  lantern(p: V3, r: number, gain: number): void;
  /** Tools for a piece that may come loose from the rest one day. It costs one more draw call, so only where it is needed. */
  part(name: string): Pick<Decor, 'b' | 'line' | 'glow'>;
  /** Light source that falls on everything around it. */
  lamp(p: V3, color: V3, radius: number): void;
}

/** A landscape, and what in it moves and throws a shadow in the sun. */
export type MovingScene = VenueScene & { movers?: Mesh[] };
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
  ground: 'field' | 'floor' | 'street' | 'void';
  sky?: 'night' | 'dusk' | 'late' | 'rose' | 'coast' | 'desert' | 'day' | 'storm';
  /** Shallow water instead of a wet floor. */
  lake?: boolean;
  /** Nothing here mirrors the show, so no reflection is drawn. */
  dry?: boolean;
  /** A standing mirror that faces the audience, and the depth at which it stands. */
  mirrorWall?: { z: number; build(): THREE.BufferGeometry };
  /** How far you can see, metres, in places bigger than a festival field. */
  far?: number;
  /** Sea air: how much the light of the sky fills the distance. The sky itself stays clear. */
  air?: number;
  /** Evening light that reaches the ground: less under a roof of cloth or between cliffs. */
  skyLight?: V3;
  /** The same at night, where the usual dark is too dark. */
  nightLight?: V3;
  /** Where the stairs to the stage must end, when they are a bridge. */
  foot?: number;
  /** Landscape that draws itself instead of the standard floor. */
  scene?(shared: Uniforms): MovingScene;
  /** Colour of the field. */
  soil?: V3;
  /** LED tubes between two points; `t` is the place in the running light. */
  tubes?: { a: V3; b: V3; t: number; gain: number }[];
  /** Groups whose pieces stay apart, so they can move. */
  loose?: string[];
  /** A body that hangs from motors and can be tilted: which groups go with it, where its cables hold and leave the ceiling, and lines on its faces, each with its radius. */
  hung?: { at: V3; groups: string[]; hooks: { on: V3; top: V3 }[]; lines?(): [V3, V3, number?][] };
  /** Parts of the show that can be switched off one by one: the groups of each. */
  layers?: { id: string; en: string; pt: string; groups: string[] }[];
  /** Cloth ribbons on winches. */
  fabric?: FabricPlan;
  /** Indoor shell, metres: half width, height, back z, front z. */
  room: { half: number; height: number; back: number; front: number; style: 'arena' | 'club' | 'hall' | 'plain' | 'vault'; wall?: V3; wallRough?: number; brick?: boolean; open?: boolean } | null;
  /** Real bounced light and contact shadows; the number is how strongly the walls give light back. */
  bounce?: number;
  /** Contact shadows alone, for places under the open sky: how dark they get, 0 to 1. */
  contact?: number;
  /** How high the sun climbs here, 1 as everywhere. A lower one throws longer shadows while the light is still that of full day. */
  sunHigh?: number;
  /** How the camera sees the place: glare in the lens (1 = usual), extra contrast 0 to 1, and strength of the colours. */
  grade?: V3;
  /** A clear night: the moon, and all the stars. */
  stars?: boolean;
  /** Worn concrete floor instead of clean slabs. */
  aged?: boolean;
  /** Floor material roughness/relief code when not `aged` (e.g. 6.35 clean concrete, 5.4 stage deck, 3.65 timber, 8.38 wet asphalt, 11.24 ice). */
  floorRough?: number;
  haze: number;
  /** Dry ground under the crowd: how much dust hangs in the sun, per metre. */
  dust?: number;
  fog: number;
  bounds: [number, number, number, number];
  /** A place to walk through, without a light desk. */
  place?: boolean;
  /** Where people can walk, if not the whole room. */
  walk?: [number, number, number, number];
  /** Things that throw you about. With them, Space jumps and the letters you do not walk with play the lights on foot. */
  toys?: Toys;
  /** Where the VIP pass lies. */
  pass?: V3;
  /** Furniture that stops people but not light. */
  solid?: Obstacle[];
  decor?(d: Decor): void;
  /** Carved walls, with `aGlow` light baked in, and the two colours that light has when the venue opens. */
  sculpture?(): THREE.BufferGeometry;
  glow?: [V3, V3];
  /** People who walk about. */
  stroll?: Stroll;
  /** Places inside the crowd zones where nobody stands. */
  outside?(x: number, z: number): boolean;
  build(): Stage;
}
export const VENUES: Record<StageId, Venue> = { festival, arena, club, loops, lattice, street, cafe, cellar, warehouse, monolith, well, shards, eightball, paperbark, wicker, helix, dunes, salt, champagne, wave, lagoon, bando, dam, town, works };
/** The colours each venue opens with, as numbers in AMBIENCES. The number keys still change them. */
export const HOUSE: Record<StageId, number> = { festival: 0, arena: 2, club: 6, loops: 5, lattice: 3, cellar: 7, warehouse: 8, monolith: 9, well: 1, shards: 5, eightball: 4, paperbark: 1, wicker: 1, helix: 0, dunes: 1, salt: 3, champagne: 9, wave: 3, lagoon: 9, bando: 1, dam: 1, street: 2, cafe: 3, town: 2, works: 7 };
export const STAGE_IDS: StageId[] = ['festival', 'arena', 'club', 'loops', 'lattice', 'cellar', 'warehouse', 'monolith', 'well', 'shards', 'eightball', 'paperbark', 'wicker', 'helix', 'dunes', 'salt', 'champagne', 'wave', 'lagoon', 'bando', 'dam', 'street', 'cafe'];
/** Places with nothing hidden in them yet: the pass keeps no hole for these. */
export const BARE: StageId[] = ['dam'];
/** Built, but not yet part of the world: you can walk there, the map and the hidden things do not know it. */
export const TRIAL: StageId[] = ['town', 'works'];
