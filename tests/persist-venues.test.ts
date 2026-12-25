import { expect, it } from 'vitest';
import { newDoc, parseDoc } from '../src/persist';
import { STAGE_IDS } from '../src/stages';

it('gives every venue back exactly as it was saved', () => {
  for (const id of STAGE_IDS) { const doc = JSON.parse(JSON.stringify(newDoc(id))); expect(parseDoc(doc), id).toEqual(doc); }
});
