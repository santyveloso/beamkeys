// @ts-nocheck: a tool written in plain JavaScript, tested as it is.
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mayGo, queue } from '../tools/turn.mjs';

const t = (file: string, alone = false, tool = file) => ({ file, at: 0, pid: 1, alone, tool });
describe('the queue for heavy jobs', () => {
  it('lets two suites in and keeps the third waiting', () => {
    const q = [t('a'), t('b'), t('c')]; expect(q.map((x) => mayGo(q, x.file))).toEqual([true, true, false]);
  });
  it('never runs the same suite twice at once, because of its port', () => {
    const q = [t('a', false, 'walk'), t('b', false, 'walk')]; expect(q.map((x) => mayGo(q, x.file))).toEqual([true, false]);
  });
  it('gives a measurement the computer to itself', () => {
    const q = [t('a'), t('m', true), t('b')]; expect(q.map((x) => mayGo(q, x.file))).toEqual([true, false, false]);
    expect(mayGo(q.slice(1), 'm')).toBe(true); expect(mayGo(q.slice(1), 'b')).toBe(false);
  });
  it('forgets programs that died and tickets nobody can still be using', () => {
    const dir = (process.env.BEAMKEYS_QUEUE = mkdtempSync(join(tmpdir(), 'queue-'))), now = String(Date.now()).padStart(15, '0');
    const put = (at: string, pid: number) => writeFileSync(join(dir, `${at}.${pid}.suite.x.ticket`), '');
    put(now, process.pid); put(now, 2 ** 30); put('000000000000001', process.pid);
    expect(queue().map((x: { pid: number }) => x.pid)).toEqual([process.pid]); expect(readdirSync(dir)).toHaveLength(1);
    delete process.env.BEAMKEYS_QUEUE;
  });
});
