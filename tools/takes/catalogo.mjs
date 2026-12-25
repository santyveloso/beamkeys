/** Every shot of the library once, two beats each, for the contact sheet: node tools/film/film.mjs catalogo --sheet */
import teaser from './teaser.mjs'; import { kit, rhythm } from '../film/shots.mjs';
const s = kit(rhythm({ pattern: [1, 0, 0.6, 0, 0.8, 0, 0.5, 0] })), names = ['bokeh', 'rack', 'eye', 'hands', 'slider', 'opens', 'shuts', 'kaleido', 'wide', 'wakes', 'above', 'sinks', 'descends', 'under', 'crosses', 'swings', 'slams'];
const alone = ['wide', 'descends'];
/** One long ramp for the spotlight: on for the shots of the person alone. */
const solo = names.flatMap((n, i) => { const v = alone.includes(n) ? 0.8 : 0; return [[i * 2, v], [i * 2 + 1.99, v]]; });
export default { ...teaser, beats: names.length * 2, out: undefined, palette: [[0, 0]], hits: [], faders: { ...teaser.faders, solo }, shots: names.map((name, i) => ({ ...s[name](i * 2, 2), name })) };
