/** Shared data model. Everything in a `ShowDoc` is plain JSON so it can be saved, exported and undone. */
export type Vec3 = [number, number, number];
export type RGB = [number, number, number];

export type FixtureKind = 'beam' | 'spot' | 'wash' | 'strobe' | 'blinder' | 'laser';
export type SfxKind = 'flame' | 'co2' | 'spark' | 'confetti' | 'firework';
export type SceneryKind = 'truss' | 'screen' | 'deck' | 'speaker' | 'barrier' | 'booth' | 'leg' | 'wall';
export type ItemKind = FixtureKind | SfxKind | SceneryKind;

export const FIXTURE_KINDS: readonly FixtureKind[] = ['beam', 'spot', 'wash', 'strobe', 'blinder', 'laser'];
export const SFX_KINDS: readonly SfxKind[] = ['flame', 'co2', 'spark', 'confetti', 'firework'];
export const isFixture = (k: ItemKind): k is FixtureKind => (FIXTURE_KINDS as readonly string[]).includes(k);
export const isSfx = (k: ItemKind): k is SfxKind => (SFX_KINDS as readonly string[]).includes(k);

/** One thing on the stage. */
export interface Item {
  id: string;
  kind: ItemKind;
  /** Position in metres. The audience is towards +Z. */
  p: Vec3;
  /** Rotation in degrees, applied Y, then X, then Z. */
  r: Vec3;
  /** Size in metres; its meaning depends on the kind (truss: length, bend in degrees, width). */
  s: Vec3;
  /** Rig zone, used by key bindings to choose which lights take part. */
  group: string;
  /** Resting aim for fixtures: yaw (0 = audience, + = right) and pitch (+ = up), degrees. */
  aim?: [number, number];
  /** Screens only: what this panel shows. */
  content?: string;
  /** Optional fixed colour, sRGB hex. */
  color?: string;
}

export type StageId = 'festival' | 'arena' | 'club' | 'loops' | 'lattice' | 'street' | 'cafe' | 'cellar' | 'warehouse' | 'monolith' | 'well' | 'shards' | 'eightball' | 'paperbark' | 'wicker' | 'helix' | 'dunes' | 'salt' | 'wave' | 'lagoon' | 'bando' | 'dam' | 'champagne' | 'town' | 'works';

export interface Stage {
  id: StageId;
  /** Grows when the built-in layout moves, so a saved copy knows it is behind. */
  rev?: number;
  items: Item[];
}

/** One animation assigned to a key. A key can have several. */
export interface Layer {
  anim: string;
  /** Groups that take part; empty = every light that can do it. */
  groups: string[];
  speed: number;
  size: number;
  /** Fixed colour, or null to follow the current ambience. */
  color: string | null;
  /** Seconds. */
  attack: number;
  release: number;
}

export interface KeyBinding {
  layers: Layer[];
}
export type KeyMap = Record<string, KeyBinding>;

export interface TakeEvent {
  /** Beats from the start of the loop. */
  at: number;
  code: string;
  down: boolean;
}
export interface Take {
  id: string;
  name: string;
  /** Loop length in beats. */
  length: number;
  events: TakeEvent[];
  muted: boolean;
}

export interface ShowDoc {
  version: 1;
  stage: Stage;
  keys: KeyMap;
  takes: Take[];
  bpm: number;
}
