// One queue for the whole computer. Several agents work here at once, each in its own copy, and the graphics chip is one.
// A suite takes one of two places, but never next to the same suite, which would want the same port; a measurement takes the whole computer, because next to anything else its numbers mean nothing.
import { mkdirSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { cpus, loadavg } from 'node:os';
import { basename, join } from 'node:path';

export const PLACES = 2;
/** Not os.tmpdir(): agents may be given one each, and then nobody would see the others. */
const dir = () => process.env.BEAMKEYS_QUEUE ?? `/tmp/beamkeys-queue-${process.getuid?.() ?? 0}`;
/** Nothing here takes an hour; an older ticket belongs to a program that died and whose number went to another one. */
const OLD = 3600e3;
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const drop = (f) => { try { unlinkSync(join(dir(), f)); } catch { /* somebody else tidied it */ } };

/** Everyone in the queue, first come first. A ticket is named time.pid.kind.tool; those of programs that died are thrown away. */
export function queue() {
  return readdirSync(dir()).filter((f) => f.endsWith('.ticket')).sort().map((file) => { const [at, pid, kind, tool] = file.split('.'); return { file, at: +at, pid: +pid, alone: kind === 'alone', tool }; })
    .filter((t) => (alive(t.pid) && Date.now() - t.at < OLD) || (drop(t.file), false));
}
/** A place is yours when nobody ahead needs the computer to themselves or the same port, and there is room. */
export function mayGo(list, file) {
  const i = list.findIndex((t) => t.file === file), ahead = list.slice(0, i);
  return i >= 0 && (list[i].alone ? i === 0 : i < PLACES && !ahead.some((t) => t.alone || t.tool === list[i].tool));
}

let mine = null;
/** Waits for a turn and keeps it until the program ends. BEAMKEYS_NOW=1 skips the queue. */
export async function turn(alone = false, say = console.error) {
  if (process.env.BEAMKEYS_NOW || mine) return;
  try { mkdirSync(dir(), { recursive: true }); } catch { say('no queue here: starting at once'); return; }
  mine = `${String(Date.now()).padStart(15, '0')}.${process.pid}.${alone ? 'alone' : 'suite'}.${basename(process.argv[1] ?? 'node', '.mjs').replace(/\W/g, '_')}.ticket`;
  // Written aside and renamed, so nobody reads half a ticket.
  writeFileSync(join(dir(), `${mine}.new`), ''); renameSync(join(dir(), `${mine}.new`), join(dir(), mine));
  const file = mine; process.once('exit', () => drop(file));
  for (const [s, n] of [['SIGINT', 130], ['SIGTERM', 143]]) process.once(s, () => process.exit(n));
  for (let told = 0; ; await new Promise((r) => setTimeout(r, 500))) {
    const list = queue(); if (mayGo(list, mine)) break;
    if (Date.now() - told > 30000) { told = Date.now(); say(`waiting for a turn: ${list.findIndex((t) => t.file === mine)} ahead (${list.filter((t) => t.file !== mine).map((t) => t.pid).join(', ')})`); }
  }
  if (!alone) return;
  // Other programs do not queue. Give them a moment to calm down, then measure anyway and say so.
  const busy = () => loadavg()[0] > cpus().length * 0.6;
  for (let i = 0; i < 30 && busy(); i++) await new Promise((r) => setTimeout(r, 1000));
  if (busy()) say(`the computer is busy with something else (load ${loadavg()[0].toFixed(1)}): do not trust these numbers`);
}
