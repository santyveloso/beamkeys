import { hash } from './math';
import type { StageId } from './types';

export const slots = [
  'body',
  'skin',
  'face',
  'hair',
  'beard',
  'ink',
  'top',
  'bottom',
  'shoes',
  'hat',
  'eyes',
  'bag',
  'jewel',
  'hand',
  'ears',
  'glitter',
] as const;
export type Slot = typeof slots[number];
export type Look = Record<Slot, string> & { colors: Record<Slot, number> };
export interface Piece {
  id: string;
  name: [string, string];
  colors: number[];
  vibes: string[];
  excludes: string[];
}
const black = 0x26252b, white = 0xedece4, red = 0xc32d38, blue = 0x294fb7, sand = 0xc9af88;
const cloth = [black, white, red, blue, sand, 0x537162, 0x853454, 0xfd852d, 0x7f66bc, 0xc0e03d, 0x18afad, 0x626273];
const hair = [0x261e1b, 0x604031, 0xc79357, 0xe6d7ac, 0x9a9a94, 0x98253b, 0x1c1514, 0x6744ae];
const metal = [0xd6dce0, 0xe1b15a, black];
const piece = (id: string, en: string, pt: string, vibes = 'all', colors = cloth, conflicts = ''): Piece => ({
  id,
  name: [en, pt],
  colors,
  vibes: vibes.split(' '),
  excludes: conflicts ? conflicts.split(' ') : [],
});
const none = piece('none', 'None', 'Sem', 'all', []);
const plain = (id: string, en: string, pt: string) => piece(id, en, pt, 'all', []);
export const parts: Record<Slot, Piece[]> = {
  body: [
    plain('regular', 'Regular', 'Médio'),
    plain('slim', 'Slender', 'Esguio'),
    plain('broad', 'Broad', 'Largo'),
    plain('round', 'Full', 'Corpulento'),
    plain('curve', 'Curvy', 'Curvilíneo'),
  ],
  skin: [
    piece('tone', 'Skin tone', 'Tom de pele', 'all', [
      0x522d23,
      0x75402d,
      0x945439,
      0xaf7051,
      0xc48761,
      0xd89772,
      0xe6af88,
      0xeab697,
      0xf2c9ad,
    ]),
  ],
  face: [
    plain('oval', 'Oval', 'Oval'),
    plain('angular', 'Angular', 'Angular'),
    plain('soft', 'Soft', 'Suave'),
    plain('mature', 'Mature', 'Maduro'),
  ],
  hair: [
    none,
    piece('crop', 'Crop', 'Curto', 'all', hair),
    piece('curls', 'Curls', 'Caracóis', 'all', hair, 'cap bucket'),
    piece('bob', 'Bob', 'Corte reto', 'all', hair),
    piece('bun', 'Bun', 'Coque', 'all', hair, 'cap bucket phones'),
    piece('braids', 'Braids', 'Tranças', 'all', hair),
    piece('waves', 'Long waves', 'Ondulado', 'all', hair),
  ],
  beard: [
    none,
    piece('stubble', 'Stubble', 'Barba curta', 'all', hair),
    piece('full', 'Full beard', 'Barba cheia', 'all', hair),
    piece('moustache', 'Moustache', 'Bigode', 'all', hair),
  ],
  ink: [
    none,
    piece('bands', 'Bands', 'Faixas', 'techno festival', [0x2d2932, 0x33474b]),
    piece('sleeve', 'Orbit sleeve', 'Órbitas', 'techno rave bass', [0x252228, 0x233d47]),
  ],
  top: [
    piece('tee', 'Boxy tee', 'T-shirt larga', 'casual street bass festival'),
    piece('tank', 'Deep tank', 'Cavas fundas', 'festival beach rave'),
    piece('cut', 'Wave print', 'Onda', 'techno bass'),
    piece('racer', 'Racing jacket', 'Casaco racing', 'festival rave hard'),
    piece('jersey', 'Football shirt', 'Camisola de futebol', 'bass street festival'),
    piece('linen', 'Open linen', 'Linho aberto', 'house vip beach desert'),
    piece('mesh', 'Mesh over tank', 'Rede sobre top', 'techno rave'),
    piece('leather', 'Leather harness', 'Arnês de cabedal', 'techno', [black, 0x4d3030, 0x363841], 'sling waterpack'),
    piece('track', 'Track jacket', 'Casaco de treino', 'hard street'),
    piece('vest', 'Safety vest', 'Colete refletor', 'security', [0xd3e526, 0xf9861b]),
    piece('apron', 'Apron', 'Avental', 'bar', [0x664a37, 0x38435a]),
    piece('crew', 'Crew polo', 'Polo técnico', 'light photo security', [black, 0x3f4540]),
  ],
  bottom: [
    piece('jeans', 'Loose denim', 'Ganga larga', 'casual festival street bass', [0x343543, 0x4b617c, 0x75889d, black]),
    piece('shorts', 'Shorts', 'Calções', 'festival beach bass'),
    piece('cargo', 'Cargo', 'Cargo', 'techno desert street bass light photo security'),
    piece('jog', 'Track pants', 'Calças de treino', 'hard rave'),
    piece('linenPants', 'Tailored trousers', 'Calças de pinças', 'house vip bar'),
    piece('wrap', 'Wrap skirt', 'Saia cruzada', 'beach house'),
  ],
  shoes: [
    piece('runner', 'Trainers', 'Ténis', 'all'),
    piece('boots', 'Platform boots', 'Botas grossas', 'techno desert security light', [black, 0x724935]),
    piece('slides', 'Slides', 'Chinelos', 'beach'),
    piece('loafer', 'Loafers', 'Mocassins', 'house vip', [black, 0x80563c]),
  ],
  hat: [
    none,
    piece('cap', 'Backwards cap', 'Boné para trás', 'festival bass casual'),
    piece('bucket', 'Bucket hat', 'Chapéu de pescador', 'bass beach desert'),
    piece('scarf', 'Desert scarf', 'Lenço', 'desert', cloth, 'neckphones chain'),
    piece('lamp', 'Headlamp', 'Lanterna frontal', 'light', [black]),
  ],
  eyes: [
    none,
    piece('speed', 'Wraparound', 'Óculos rápidos', 'festival rave hard'),
    piece('ovalShades', 'Micro shades', 'Óculos pequenos', 'techno house vip', [black, 0x75452e, 0x442d53]),
    piece('specs', 'Glasses', 'Óculos graduados', 'casual street', metal),
    piece('dust', 'Dust goggles', 'Óculos de pó', 'desert'),
  ],
  bag: [
    none,
    piece('sling', 'Crossbody', 'Tiracolo', 'festival bass street'),
    piece('waterpack', 'Hydration pack', 'Mochila de água', 'festival rave desert'),
    piece('camera', 'Camera strap', 'Máquina fotográfica', 'photo', [black], 'sling neckphones'),
  ],
  jewel: [
    none,
    piece('chain', 'Chain', 'Corrente', 'techno street vip house', metal),
    piece('bandsW', 'Wristbands', 'Pulseiras', 'festival rave hard beach'),
    piece('hoops', 'Hoops', 'Argolas', 'house vip rave', metal, 'phones'),
  ],
  hand: [
    none,
    piece('phone', 'Phone', 'Telemóvel', 'all', [black, white]),
    piece('bottle', 'Water', 'Água', 'festival beach hard', [0x82cfdd, 0x8192c3]),
    piece('fan', 'Fan', 'Leque', 'house festival rave beach'),
    piece('flag', 'Flag', 'Bandeira', 'festival hard'),
    piece('radio', 'Radio', 'Rádio', 'light security', [black]),
    piece('shaker', 'Shaker', 'Shaker', 'bar', metal),
  ],
  ears: [
    none,
    piece('plugs', 'Earplugs', 'Tampões', 'techno hard festival security'),
    piece('phones', 'Headphones', 'Auscultadores', 'dj', metal, 'bucket lamp'),
    piece('neckphones', 'Around neck', 'Ao pescoço', 'dj', metal),
  ],
  glitter: [none, piece('gems', 'Face gems', 'Brilhantes', 'rave festival', metal)],
};
// Index reciprocal exclusions once. The crowd can have over ten thousand people.
const bySlot = Object.fromEntries(slots.map((k) => [k, new Map(parts[k].map((p) => [p.id, p]))])) as Record<
  Slot,
  Map<string, Piece>
>;
const forbidden = new Map<string, Set<string>>();
for (const p of Object.values(parts).flat()) {
  for (const id of p.excludes) {
    if (!forbidden.has(id)) forbidden.set(id, new Set());
    if (!forbidden.has(p.id)) forbidden.set(p.id, new Set());
    forbidden.get(id)!.add(p.id);
    forbidden.get(p.id)!.add(id);
  }
}
export function item(l: Look, k: Slot) {
  return bySlot[k].get(l[k])!;
}
export function compatible(l: Look, k: Slot, p: Piece) {
  const block = forbidden.get(p.id);
  return !block || !slots.some((other) => other !== k && block.has(l[other]));
}
export function change(l: Look, k: Slot, p: Piece) {
  if (!compatible(l, k, p)) return l;
  return { ...l, [k]: p.id, colors: { ...l.colors, [k]: p.colors.includes(l.colors[k]) ? l.colors[k] : p.colors[0] ?? 0 } };
}
function makeBase(): Look {
  return {
    ...Object.fromEntries(slots.map((k) => [k, parts[k][0].id])),
    colors: Object.fromEntries(slots.map((k) => [k, parts[k][0].colors[0] ?? 0])),
  } as Look;
}
const initial = makeBase();
function base(): Look {
  return { ...initial, colors: { ...initial.colors } };
}
const venues: Partial<Record<StageId, string>> = {
  club: 'techno techno house',
  cellar: 'techno bass',
  warehouse: 'techno hard bass',
  monolith: 'techno hard',
  lagoon: 'beach beach house',
  champagne: 'house vip beach',
  wave: 'beach house',
  dunes: 'desert desert festival',
  street: 'street casual',
  cafe: 'casual street',
  arena: 'hard festival',
  salt: 'house rave',
  eightball: 'bass street',
  helix: 'rave techno',
};
export const styles = [
  'festival',
  'techno',
  'casual',
  'house',
  'rave',
  'hard',
  'bass',
  'street',
  'beach',
  'vip',
  'desert',
  'security',
  'light',
  'bar',
  'photo',
];
export function vibeAt(stage: StageId, n: number) {
  const local = (venues[stage] ?? 'festival rave house').split(' ');
  return hash(n, 31) < .72
    ? local[Math.floor(hash(n, 32) * local.length)]
    : ['casual', 'street', 'festival', 'bass'][Math.floor(hash(n, 33) * 4)];
}
const optional: Partial<Record<Slot, number>> = {
  hair: .93,
  beard: .24,
  ink: .25,
  eyes: .36,
  hat: .23,
  bag: .29,
  jewel: .61,
  hand: .13,
  ears: .16,
  glitter: .12,
};
export function outfit(n: number, vibe: string, dj = false): Look {
  const crew = ['photo', 'light', 'security', 'bar'].includes(vibe);
  const l = base(), full = crew || hash(n, 34) < .64;
  slots.forEach((k, i) => {
    const pick = (j: number) => hash(n, 50 + i * 6 + j);
    const required = dj && k === 'ears' || vibe === 'photo' && k === 'bag' || vibe === 'light' && k === 'hat' ||
      vibe === 'security' && k === 'hand' || vibe === 'bar' && k === 'hand';
    if (!required && pick(0) >= (optional[k] ?? 1)) return;
    if (crew && !required && ['hat', 'bag', 'hand', 'eyes', 'glitter'].includes(k)) return;
    const style = dj && k === 'ears' ? 'dj' : full || k === 'top' ? vibe : 'casual';
    const choices = parts[k].filter((p) =>
      p !== none && (p.vibes.includes(style) || p.vibes.includes('all')) && compatible(l, k, p)
    );
    const pool = choices.filter((p) => p.vibes.includes(style));
    const list = pool.length ? pool : choices;
    const p = list[Math.floor(pick(1) * list.length)];
    if (!p) return;
    l[k] = p.id;
    if (style !== 'techno' && p.colors === cloth && !['rave', 'beach'].includes(style) && pick(4) < (k === 'top' ? .63 : .88)) {
      l.colors[k] = pick(5) < .55 ? black : pick(5) < .76 ? white : pick(5) < .91 ? sand : cloth[11];
      return;
    }
    const dark = style === 'techno' && !['body', 'skin', 'face', 'hair', 'beard'].includes(k);
    const count = k === 'hair' || k === 'beard' ? (pick(3) < .8 ? 5 : p.colors.length) : p.colors.length;
    l.colors[k] = dark && p.colors.includes(black) ? black : p.colors[Math.floor(pick(2) * count)] ?? 0;
  });
  if (l.face === 'mature' && hash(n, 149) < .65 && l.hair !== 'none') l.colors.hair = hair[4];
  return l;
}
function preset(ids: Partial<Record<Slot, string>>, colors: Partial<Record<Slot, number>>) {
  let l = base();
  for (const k of slots) if (ids[k]) l = change(l, k, parts[k].find((p) => p.id === ids[k])!);
  Object.assign(l.colors, colors);
  return l;
}
export const presets = [
  preset({ body: 'slim', hair: 'bob', top: 'racer', eyes: 'ovalShades', ears: 'neckphones', jewel: 'bandsW' }, {
    skin: 0xe6af88,
    hair: 0x98253b,
    top: red,
    bottom: 0x4b617c,
    shoes: red,
    jewel: blue,
  }),
  preset({
    face: 'angular',
    hair: 'crop',
    beard: 'stubble',
    ink: 'sleeve',
    top: 'cut',
    bottom: 'cargo',
    eyes: 'ovalShades',
    jewel: 'chain',
    ears: 'neckphones',
  }, { skin: 0xc48761, ears: black }),
  preset({ body: 'curve', face: 'soft', hair: 'bun', eyes: 'specs', bottom: 'cargo', ears: 'neckphones' }, {
    skin: 0x945439,
    top: 0x853454,
    bottom: sand,
    shoes: white,
    ears: black,
  }),
];

export const wardrobeKey = 'beamkeys.wardrobe.v1';
export interface Wardrobe {
  active: Look;
  saved: Look[];
}
export function validLook(l: unknown): l is Look {
  if (!l || typeof l !== 'object') return false;
  const a = l as Look;
  return !!a.colors && slots.every((k) => !!item(a, k)) && slots.every((k) => {
    const p = item(a, k);
    return compatible(a, k, p) && (p.colors.length ? p.colors.includes(a.colors[k]) : a.colors[k] === 0);
  });
}
export function loadWardrobe(storage?: Pick<Storage, 'getItem'>): Wardrobe {
  try {
    const data = JSON.parse((storage ?? localStorage).getItem(wardrobeKey) ?? 'null');
    if (validLook(data?.active) && Array.isArray(data.saved)) return { active: data.active, saved: data.saved.filter(validLook) };
  } catch { /* Storage may be disabled. */ }
  return { active: presets[0], saved: [] };
}
export function saveWardrobe(data: Wardrobe, storage?: Pick<Storage, 'setItem'>) {
  try {
    (storage ?? localStorage).setItem(wardrobeKey, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
