/** Original stage hardware, modelled in code. Units are metres. No real product or brand is copied. */
import * as THREE from 'three';
import { FINISH as F, ModelBuilder } from './builder';

/** Distance from the mounting point to the tilt axis, and from there to the front lens. */
export const HEAD_DROP = 0.52;
export const LENS_AHEAD = 0.36;

/** Fixture base with clamps. Hangs below its origin (local -Y). */
export function headBase() {
  const m = new ModelBuilder();
  m.box(0.42, 0.13, 0.34, F.black, [0, -0.12, 0]).box(0.34, 0.03, 0.28, F.plastic, [0, -0.2, 0]);
  for (const x of [-0.13, 0.13]) {
    m.add(new THREE.TorusGeometry(0.036, 0.013, 6, 12), F.steel, [x, 0.0, 0], [0, Math.PI / 2, 0]).box(0.035, 0.06, 0.05, F.steel, [x, -0.05, 0]);
    m.box(0.02, 0.035, 0.2, F.rubber, [x * 1.72, -0.12, 0]);
  }
  for (let i = 0; i < 6; i++) m.box(0.16, 0.006, 0.006, F.rubber, [0, -0.085 - i * 0.013, 0.172], undefined, 0);
  m.box(0.09, 0.035, 0.005, { c: [0.01, 0.05, 0.08], rough: 0.2, metal: 0 }, [-0.13, -0.12, 0.173], undefined, 0);
  // Power cable looping back up to the truss.
  const loop = new THREE.CatmullRomCurve3([[0.12, -0.13, -0.17], [0.2, -0.2, -0.26], [0.3, -0.08, -0.22], [0.34, 0.06, -0.05]].map((p) => new THREE.Vector3(...(p as [number, number, number]))));
  return m.add(new THREE.TubeGeometry(loop, 10, 0.009, 5), F.rubber).build();
}

/** The U-shaped yoke; pans around local Y. */
export function headYoke() {
  const m = new ModelBuilder();
  m.add(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 16), F.steel, [0, -0.235, 0]).box(0.5, 0.075, 0.2, F.black, [0, -0.29, 0], undefined, 0.02);
  for (const s of [-1, 1]) {
    m.box(0.065, 0.36, 0.2, F.black, [s * 0.225, -0.46, 0], undefined, 0.02);
    m.add(new THREE.CylinderGeometry(0.075, 0.085, 0.02, 14), F.darkAlu, [s * 0.262, -HEAD_DROP, 0], [0, 0, Math.PI / 2]);
    for (let i = 0; i < 4; i++) m.box(0.004, 0.008, 0.12, F.rubber, [s * 0.259, -0.35 - i * 0.02, 0], undefined, 0);
  }
  return m.build();
}

/** Tilting head. The lens looks along local +Z; the origin is on the tilt axis. */
export function headBody(wash: boolean) {
  const m = new ModelBuilder(), r = wash ? 0.185 : 0.14, z = LENS_AHEAD;
  m.lathe([[0.001, -0.24], [0.09, -0.235], [0.135, -0.18], [0.155, -0.05], [r + 0.006, 0.12], [r + 0.012, z - 0.06]], F.black);
  m.lathe([[r + 0.012, z - 0.06], [r + 0.03, z - 0.055], [r + 0.03, z - 0.004], [r + 0.012, z + 0.004], [r - 0.002, z - 0.004], [r - 0.008, z - 0.05]], F.darkAlu, 28);
  for (let i = 0; i < 9; i++) m.lathe([[0.15, -0.16 + i * 0.022], [0.164, -0.157 + i * 0.022], [0.15, -0.151 + i * 0.022]], F.plastic, 16);
  for (const s of [-1, 1]) m.add(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 12), F.steel, [s * 0.17, 0, 0], [0, 0, Math.PI / 2]);
  if (wash) {
    // A cluster of 19 small lenses.
    m.add(new THREE.CircleGeometry(r - 0.004, 28), F.plastic, [0, 0, z - 0.035]);
    const cell = (x: number, y: number) => m.add(new THREE.SphereGeometry(0.031, 10, 5, 0, Math.PI * 2, 0, 1.2), F.glass, [x, y, z - 0.045], [Math.PI / 2, 0, 0]);
    cell(0, 0);
    for (let i = 0; i < 6; i++) cell(Math.cos((i * Math.PI) / 3) * 0.07, Math.sin((i * Math.PI) / 3) * 0.07);
    for (let i = 0; i < 12; i++) cell(Math.cos((i * Math.PI) / 6 + 0.26) * 0.137, Math.sin((i * Math.PI) / 6 + 0.26) * 0.137);
  } else m.add(new THREE.SphereGeometry(0.36, 24, 5, 0, Math.PI * 2, 0, Math.asin((r - 0.008) / 0.36)), F.glass, [0, 0, z - 0.39], [Math.PI / 2, 0, 0]);
  return m.build();
}

/** Strobe: a wide bright bar between two colour panels. Faces +Z. */
export function strobe() {
  const m = new ModelBuilder().box(0.86, 0.34, 0.16, F.black, [0, 0, -0.04]);
  m.box(0.78, 0.055, 0.02, { ...F.glass, emit: 1.6 }, [0, 0, 0.045], undefined, 0);
  for (const y of [-0.095, 0.095]) for (let i = 0; i < 12; i++) m.box(0.052, 0.085, 0.01, { ...F.glass, emit: 0.55 }, [-0.36 + i * 0.0655, y, 0.045], undefined, 0);
  return m.add(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 8), F.steel, [0, 0.2, -0.06]).build();
}
/** Eight-lamp blinder. Faces +Z. */
export function blinder() {
  const m = new ModelBuilder().box(0.5, 0.98, 0.12, F.black, [0, 0, -0.06]);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++) {
    const at: [number, number, number] = [-0.115 + x * 0.23, -0.345 + y * 0.23, 0];
    m.lathe([[0.03, -0.035], [0.075, 0.0], [0.102, 0.03]], { c: 0.6, rough: 0.2, metal: 1, emit: 0.18 }, 14, at);
    m.add(new THREE.CircleGeometry(0.045, 12), { ...F.glass, emit: 1 }, [at[0], at[1], -0.012]);
  }
  return m.build();
}
export function laserBox() {
  const m = new ModelBuilder().box(0.4, 0.2, 0.5, F.black, [0, 0, -0.18]).box(0.13, 0.08, 0.02, F.plastic, [0, 0.01, 0.075]);
  m.add(new THREE.CircleGeometry(0.022, 12), F.glass, [0, 0.01, 0.087]);
  for (let i = 0; i < 8; i++) m.box(0.41, 0.006, 0.02, F.rubber, [0, 0.06, -0.38 + i * 0.045], undefined, 0);
  return m.build();
}
/** Ground machines share a road-case look with a nozzle that points up. */
export function sfxMachine(kind: 'flame' | 'co2' | 'spark' | 'confetti' | 'firework') {
  const m = new ModelBuilder();
  if (kind === 'co2') m.box(0.3, 0.16, 0.3, F.black, [0, 0.08, 0]).tube([0, 0.16, 0], [0, 0.42, 0], 0.035, F.steel, 10).tube([0, 0.42, 0], [0, 0.6, 0], 0.055, F.darkAlu, 10);
  else if (kind === 'spark') m.box(0.26, 0.34, 0.26, F.black, [0, 0.17, 0]).tube([0, 0.34, 0], [0, 0.4, 0], 0.045, F.steel, 10);
  else if (kind === 'confetti') m.box(0.5, 0.4, 0.6, F.black, [0, 0.2, 0]).tube([0, 0.4, 0], [0, 0.95, 0.15], 0.11, F.darkAlu, 12);
  else if (kind === 'firework') { m.box(0.7, 0.25, 0.7, F.wood, [0, 0.12, 0]); for (const x of [-0.2, 0, 0.2]) for (const z of [-0.2, 0, 0.2]) m.tube([x, 0.2, z], [x, 0.75, z], 0.055, F.rubber, 8); }
  else m.box(0.46, 0.3, 0.46, F.black, [0, 0.15, 0]).tube([0, 0.3, 0], [0, 0.44, 0], 0.08, F.steel, 12).box(0.5, 0.03, 0.5, F.darkAlu, [0, 0.015, 0]);
  return m.build();
}

/** One metre of four-chord truss along local X, `w` metres square. */
export function trussSegment(w: number, finish = F.alu) {
  const m = new ModelBuilder(), h = w / 2, r = Math.min(0.03, w * 0.05), b = r * 0.55;
  for (const y of [-h, h]) for (const z of [-h, h]) m.tube([-0.5, y, z], [0.5, y, z], r, finish, 7);
  for (const s of [-h, h]) {
    m.tube([-0.5, -h, s], [0, h, s], b, finish, 5).tube([0, h, s], [0.5, -h, s], b, finish, 5);
    m.tube([-0.5, s, h], [0, s, -h], b, finish, 5).tube([0, s, -h], [0.5, s, h], b, finish, 5);
    m.tube([-0.5, -h, s], [-0.5, h, s], b, finish, 5).tube([-0.5, s, -h], [-0.5, s, h], b, finish, 5);
  }
  return m.build();
}
/** One line-array cabinet: 1.3 m wide, 0.36 m tall, faces +Z. */
export function lineArrayCabinet() {
  const m = new ModelBuilder().box(1.3, 0.345, 0.55, F.black, [0, 0, -0.28], undefined, 0.02).box(1.2, 0.29, 0.02, F.grille, [0, 0, 0.005], undefined, 0);
  m.box(0.16, 0.3, 0.05, F.plastic, [0, 0, 0.02]);
  for (const s of [-1, 1]) m.box(0.02, 0.36, 0.3, F.steel, [s * 0.655, 0, -0.25], undefined, 0).add(new THREE.RingGeometry(0.1, 0.13, 20), F.rubber, [s * 0.34, 0, 0.018]);
  return m.build();
}
export function subCabinet() {
  const m = new ModelBuilder().box(1.2, 0.62, 0.9, F.black, [0, 0.31, -0.45], undefined, 0.02).box(1.1, 0.52, 0.02, F.grille, [0, 0.31, 0.005], undefined, 0);
  for (const s of [-1, 1]) m.add(new THREE.RingGeometry(0.17, 0.2, 24), F.rubber, [s * 0.28, 0.31, 0.02]);
  return m.build();
}
/** One metre of crowd barrier. */
export function barrier() {
  const m = new ModelBuilder().box(1, 0.04, 0.9, F.darkAlu, [0, 0.02, 0.2]).box(1, 0.06, 0.06, F.alu, [0, 1.18, 0]);
  for (let i = 0; i < 9; i++) m.tube([-0.48 + i * 0.12, 0.05, 0], [-0.48 + i * 0.12, 1.16, 0], 0.011, F.alu, 5);
  for (const x of [-0.49, 0.49]) m.tube([x, 0.02, -0.02], [x, 1.18, 0], 0.024, F.alu, 6).tube([x, 1.0, 0], [x, 0.04, -0.8], 0.02, F.alu, 6);
  return m.build();
}
/** Unit cube with bevels for decks, walls and screen housings. Scaled per instance. */
export const panel = (f: { c: number | [number, number, number]; rough: number; metal: number; emit?: number }) => new ModelBuilder().add(new THREE.BoxGeometry(1, 1, 1), f).build();

/** DJ booth: table, players and mixer with lit buttons. Origin on the deck, front towards +Z. */
export function booth() {
  const m = new ModelBuilder().box(4.6, 0.08, 1.05, F.black, [0, 1.02, 0]).box(4.4, 0.95, 0.06, F.plastic, [0, 0.5, 0.42]);
  for (const x of [-2.1, 2.1]) m.box(0.08, 1, 0.8, F.black, [x, 0.5, 0]);
  for (const x of [-0.95, -0.42, 0.42, 0.95]) {
    m.box(0.36, 0.1, 0.44, F.plastic, [x, 1.11, -0.05]).add(new THREE.CylinderGeometry(0.13, 0.13, 0.025, 24), F.darkAlu, [x, 1.17, 0]);
    m.box(0.18, 0.012, 0.09, { c: 0.02, rough: 0.3, metal: 0, emit: 0.4 }, [x, 1.165, -0.2], undefined, 0);
  }
  m.box(0.34, 0.11, 0.44, F.plastic, [0, 1.115, -0.05]);
  for (let i = 0; i < 12; i++) m.box(0.018, 0.02, 0.018, { c: 0.05, rough: 0.4, metal: 0, emit: 0.7 }, [-0.12 + (i % 4) * 0.08, 1.18, -0.18 + Math.floor(i / 4) * 0.1], undefined, 0);
  for (const x of [-1.9, 1.9]) m.box(0.5, 0.42, 0.45, F.black, [x, 1.27, -0.1], [0, x > 0 ? 0.5 : -0.5, 0]).add(new THREE.RingGeometry(0.1, 0.16, 20), F.grille, [x, 1.27, -0.34], [0, Math.PI, 0]);
  return m.build();
}
