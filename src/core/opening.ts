/** The silent 20-second show that plays when the app opens. Times in seconds. */
import type { CameraId } from '../stages';
export interface Cue { at: number; down?: string[]; up?: string[]; ambience?: number; camera?: CameraId }
export const OPENING_LENGTH = 20;
export const OPENING: Cue[] = [
  { at: 0, ambience: 0, camera: 'wide', down: ['KeyP'] },
  { at: 2.4, up: ['KeyP'], down: ['KeyT'] },
  { at: 4.2, camera: 'crowd', up: ['KeyT'], down: ['KeyQ'] },
  { at: 7.8, down: ['KeyD'] },
  { at: 8.6, ambience: 2, camera: 'stage', up: ['KeyQ', 'KeyD'], down: ['KeyI', 'KeyZ'] },
  { at: 11.4, camera: 'drone', up: ['KeyI', 'KeyZ'], down: ['KeyW', 'KeyH'] },
  { at: 13.7, up: ['KeyW', 'KeyH'], down: ['KeyK'] },
  { at: 15, ambience: 1, camera: 'crowd', up: ['KeyK'], down: ['Space'] },
  { at: 17.6, up: ['Space'], down: ['KeyY'] },
  { at: 20, ambience: 0, up: ['KeyY'] },
];
