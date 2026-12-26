/** Public catalog of Beamkeys stages, colour ambiences, cameras and default light keys. */

export interface VenueInfo {
  id: string;
  name: string;
  setting: 'indoor' | 'open-air';
  vibe: string;
}

export interface AmbienceInfo {
  index: number;
  id: string;
  name: string;
  colors: string[];
}

export interface KeyEffectInfo {
  code: string;
  key: string;
  row: 'movement' | 'rhythm' | 'effects';
  anim: string;
  aliases: string[];
}

export const CAMERAS = ['crowd', 'wide', 'drone', 'stage'] as const;
export type CameraId = (typeof CAMERAS)[number];

export const TIMES_OF_DAY = ['auto', 'dawn', 'day', 'dusk', 'night'] as const;
export type TimeOfDay = (typeof TIMES_OF_DAY)[number];

export const VENUES: readonly VenueInfo[] = [
  { id: 'festival', name: 'Festival', setting: 'open-air', vibe: 'Large open-air mainstage with full rig, wide trusses and festival field.' },
  { id: 'arena', name: 'Arena', setting: 'indoor', vibe: 'Indoor stadium bowl with overhead trusses and massive vertical beams.' },
  { id: 'club', name: 'Club', setting: 'indoor', vibe: 'Intimate low-ceiling nightclub with tight beams and thick haze.' },
  { id: 'cellar', name: 'Cellar', setting: 'indoor', vibe: 'Underground brick techno cellar built for raw red/acid strobes and lasers.' },
  { id: 'warehouse', name: 'Pier 9', setting: 'indoor', vibe: 'Industrial waterfront warehouse with high steel roof and wide laser corridors.' },
  { id: 'loops', name: 'Slipknot', setting: 'indoor', vibe: 'Twisted sculptural rig with interwoven light loops.' },
  { id: 'lattice', name: 'Hive', setting: 'indoor', vibe: 'Geometric honeycomb structure of lights.' },
  { id: 'monolith', name: 'Pendulum', setting: 'indoor', vibe: 'Massive tilted hanging block suspended on four heavy cables above the crowd.' },
  { id: 'well', name: 'The Well', setting: 'indoor', vibe: 'Deep vertical shaft of light surrounded by the crowd.' },
  { id: 'shards', name: 'Shards', setting: 'indoor', vibe: 'Angular fractured monoliths catching sharp beams.' },
  { id: 'eightball', name: '8 Ball', setting: 'indoor', vibe: 'Simulated cloth canopy on winches driven directly by your light keys.' },
  { id: 'paperbark', name: 'Paperbark', setting: 'open-air', vibe: 'Organic layered stage with warm architectural uplighting.' },
  { id: 'wicker', name: 'Wicker', setting: 'open-air', vibe: 'Woven basket dome in desert light with floating dust motes.' },
  { id: 'helix', name: 'Helix', setting: 'open-air', vibe: 'Spiral tower rig rising into the night sky.' },
  { id: 'dunes', name: 'Dunes', setting: 'indoor', vibe: 'Enclosed desert hall with sculpted sand geometry.' },
  { id: 'salt', name: 'Salt Lake', setting: 'open-air', vibe: 'Mirror-flat open salt plain reflecting every beam.' },
  { id: 'champagne', name: 'Champagne Pool', setting: 'open-air', vibe: 'Geothermal spring beside the sea with scanned trees, rock and surf.' },
  { id: 'wave', name: 'The Wave', setting: 'open-air', vibe: 'Striped sandstone canyon bowl with mirror and amber glass sculpture.' },
  { id: 'lagoon', name: 'Pink Lagoon', setting: 'open-air', vibe: 'Floating cloud of LED tubes over a pink salt lagoon.' },
  { id: 'bando', name: 'Murmuration', setting: 'open-air', vibe: 'Black beach where 9,000 metal birds flock in response to the show.' },
  { id: 'dam', name: 'The Dam', setting: 'open-air', vibe: '180-metre working hydroelectric dam with 12 waterfalls and custom fireworks.' },
];

export const AMBIENCES: readonly AmbienceInfo[] = [
  { index: 0, id: 'ice', name: 'Ice', colors: ['#dff4ff', '#7fd4ff', '#2f8bff'] },
  { index: 1, id: 'fire', name: 'Fire', colors: ['#ff8a2a', '#ff3b0a', '#ffc46b'] },
  { index: 2, id: 'neon', name: 'Neon', colors: ['#ff2fa8', '#22d6ff', '#7a3cff'] },
  { index: 3, id: 'gold', name: 'Gold', colors: ['#ffd9a0', '#ffb347', '#fff1d8'] },
  { index: 4, id: 'rainbow', name: 'Rainbow', colors: ['#ff2a2a', '#ffb01f', '#3dff52', '#1fc8ff', '#5a3bff', '#ff35c8'] },
  { index: 5, id: 'ocean', name: 'Ocean', colors: ['#0fd6c0', '#1277ff', '#5fffe0'] },
  { index: 6, id: 'acid', name: 'Acid', colors: ['#5cff2a', '#d8ff3a', '#12d66a'] },
  { index: 7, id: 'red', name: 'Red', colors: ['#ff1420', '#ff3a30', '#b8000f'] },
  { index: 8, id: 'violet', name: 'Violet', colors: ['#8d3cff', '#d06bff', '#3a2bff'] },
  { index: 9, id: 'white', name: 'White', colors: ['#ffffff', '#ffe9cf', '#dfe9ff'] },
];

export const KEY_EFFECTS: readonly KeyEffectInfo[] = [
  // Row 1: Movement (Q-P)
  { code: 'KeyQ', key: 'Q', row: 'movement', anim: 'tornado', aliases: ['tornado', 'spin'] },
  { code: 'KeyW', key: 'W', row: 'movement', anim: 'swirl', aliases: ['swirl'] },
  { code: 'KeyE', key: 'E', row: 'movement', anim: 'sweepLeft', aliases: ['sweepleft', 'sweep_left', 'sweep-left'] },
  { code: 'KeyR', key: 'R', row: 'movement', anim: 'sweepRight', aliases: ['sweepright', 'sweep_right', 'sweep-right'] },
  { code: 'KeyT', key: 'T', row: 'movement', anim: 'wave', aliases: ['wave'] },
  { code: 'KeyY', key: 'Y', row: 'movement', anim: 'fan', aliases: ['fan'] },
  { code: 'KeyU', key: 'U', row: 'movement', anim: 'spiral', aliases: ['spiral'] },
  { code: 'KeyI', key: 'I', row: 'movement', anim: 'circle', aliases: ['circle'] },
  { code: 'KeyO', key: 'O', row: 'movement', anim: 'cross', aliases: ['cross'] },
  { code: 'KeyP', key: 'P', row: 'movement', anim: 'breathe', aliases: ['breathe', 'breath'] },
  // Row 2: Light & Rhythm (A-L)
  { code: 'KeyA', key: 'A', row: 'rhythm', anim: 'strobe', aliases: ['strobe'] },
  { code: 'KeyS', key: 'S', row: 'rhythm', anim: 'randomStrobe', aliases: ['randomstrobe', 'random_strobe', 'random-strobe'] },
  { code: 'KeyD', key: 'D', row: 'rhythm', anim: 'chase', aliases: ['chase'] },
  { code: 'KeyF', key: 'F', row: 'rhythm', anim: 'pulse', aliases: ['pulse'] },
  { code: 'KeyG', key: 'G', row: 'rhythm', anim: 'blinders', aliases: ['blinders', 'blinder'] },
  { code: 'KeyH', key: 'H', row: 'rhythm', anim: 'sparkle', aliases: ['sparkle', 'twinkle'] },
  { code: 'KeyJ', key: 'J', row: 'rhythm', anim: 'oddEven', aliases: ['oddeven', 'odd_even', 'odd-even', 'alternate'] },
  { code: 'KeyK', key: 'K', row: 'rhythm', anim: 'rise', aliases: ['rise', 'buildup', 'build'] },
  { code: 'KeyL', key: 'L', row: 'rhythm', anim: 'hit', aliases: ['hit', 'punch'] },
  // Row 3: Effects (Z-M)
  { code: 'KeyZ', key: 'Z', row: 'effects', anim: 'laserFan', aliases: ['laserfan', 'laser_fan', 'laser-fan', 'lasers', 'laser'] },
  { code: 'KeyX', key: 'X', row: 'effects', anim: 'laserTunnel', aliases: ['lasertunnel', 'laser_tunnel', 'laser-tunnel', 'tunnel'] },
  { code: 'KeyC', key: 'C', row: 'effects', anim: 'flames', aliases: ['flames', 'flame', 'fire', 'pyro'] },
  { code: 'KeyV', key: 'V', row: 'effects', anim: 'co2', aliases: ['co2', 'cryo', 'smoke', 'jets'] },
  { code: 'KeyB', key: 'B', row: 'effects', anim: 'sparks', aliases: ['sparks', 'spark'] },
  { code: 'KeyN', key: 'N', row: 'effects', anim: 'confetti', aliases: ['confetti'] },
  { code: 'KeyM', key: 'M', row: 'effects', anim: 'fireworks', aliases: ['fireworks', 'firework'] },
];

const VENUE_BY_ID = new Map(VENUES.map((v) => [v.id, v]));
const VENUE_BY_NAME = new Map(VENUES.map((v) => [v.name.toLowerCase(), v]));

export function resolveVenue(input: string): VenueInfo | null {
  const clean = input.trim().toLowerCase();
  return VENUE_BY_ID.get(clean) ?? VENUE_BY_NAME.get(clean) ?? null;
}

export function resolveAmbience(input: string | number): AmbienceInfo | null {
  if (typeof input === 'number') {
    if (Number.isInteger(input) && input >= 0 && input < AMBIENCES.length) return AMBIENCES[input];
    return null;
  }
  const clean = input.trim().toLowerCase();
  const asNum = Number(clean);
  if (clean !== '' && Number.isInteger(asNum) && asNum >= 0 && asNum < AMBIENCES.length) return AMBIENCES[asNum];
  return AMBIENCES.find((a) => a.id === clean || a.name.toLowerCase() === clean) ?? null;
}

export function resolveKey(input: string): KeyEffectInfo | null {
  const clean = input.trim();
  const lower = clean.toLowerCase();
  for (const k of KEY_EFFECTS) {
    if (k.code.toLowerCase() === lower || k.key.toLowerCase() === lower || k.anim.toLowerCase() === lower || k.aliases.includes(lower)) {
      return k;
    }
  }
  return null;
}
