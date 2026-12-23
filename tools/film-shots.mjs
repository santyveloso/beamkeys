// The demo film, shot by shot. Times are in beats; keys are [down, up, key], and a negative time means "already held when the shot starts".
// pos and look are paths the camera follows, fov and roll go from the first value to the second, `over` dissolves into the next shot.
export const BPM = 126;
export const SHOTS = [
  // Black. One key, one light.
  { stage: 'monolith', beats: 8, amb: 9, ease: 'out', keys: [[-4, 1, 'DARK'], [1, 2.6, 'L'], [3, 8, 'T']], pos: [[-9, 2.7, 17], [-3, 2.9, 11.5]], look: [[1, 7, -4], [0.5, 9, -3]], fov: [50, 58], roll: [-5, 0] },
  { stage: 'monolith', beats: 4, amb: 9, keys: [[-1, 4, 'T'], [0, 4, 'P']], pos: [[15, 4, 5], [11, 9, 12]], look: [[0, 10, -2]], fov: [48, 40], roll: [7, 2], over: 14 },
  // Dusk: round things. A lantern becomes a ball, a ball becomes a mirror ball.
  { stage: 'wicker', beats: 8, amb: 1, keys: [[0, 5, 'U'], [2, 5, 'C']], pos: [[-14, 2.9, 36], [-4, 4.6, 29], [0.2, 9.84, 20.35]], look: [[2, 7, 0], [0, 9, 4], [0.2, 9.84, 18]], fov: [48, 44], over: 3 },
  { stage: 'eightball', beats: 8, amb: 4, keys: [[-2, 7, 'T'], [4, 8, 'R']], pos: [[-12.4, 8.6, 6.2], [-7, 5.4, 17], [0, 3.6, 34]], look: [[-12.4, 8.6, -1.8], [-3, 10, 0], [0, 10.5, 2]], fov: [44, 64] },
  { stage: 'eightball', beats: 7, amb: 4, keys: [[-2, 7, 'T'], [1, 4.5, 'Z']], pos: [[17, 3.2, 40], [7, 3.8, 25], [2.9, 9, 6.2]], look: [[6, 14, 18], [2, 12, 6], [2.9, 10.7, -1.8]], fov: [76, 44], roll: [10, 0], over: 3 },
  { stage: 'warehouse', beats: 7, amb: 8, ease: 'in', keys: [[-1, 7, 'I'], [4, 7, 'E']], pos: [[0, 4.9, 3.4], [3.4, 3.6, 8], [7.5, 2.9, 15]], look: [[0, 5.9, -1], [0, 5, -2], [-1, 4, -4]], fov: [44, 60], over: 10 },
  { stage: 'paperbark', beats: 6, amb: 2, keys: [[0, 2.5, 'P'], [2.5, 6, 'H']], pos: [[7, 2.8, 30], [2, 3, 22], [-3, 3.2, 14]], look: [[0, 6, 10], [0, 9, 10], [0, 11.5, 7]], fov: [60, 82], roll: [-8, 10] },
  // Night: down the street, through a door, into the cellar.
  { stage: 'street', beats: 5, amb: 2, ease: 'in', keys: [[0, 5, 'D']], pos: [[2.5, 1.2, 26], [-0.5, 1.4, 18.5], [-7.5, 1.35, 14]], look: [[-3, 3, -10], [-6.5, 2.2, 10], [-9.5, 1.3, 14]], fov: [52, 40] },
  { stage: 'cellar', beats: 5, amb: 7, ease: 'out', wash: ['#ffd9a0', 0.9], keys: [[-1, 5, 'D'], [2, 5, 'X']], pos: [[0, 2.3, 8.6], [0, 2.4, 3.4]], look: [[0, 1.9, -8]], fov: [60, 74], roll: [0, 6] },
  { stage: 'club', beats: 4, amb: 6, keys: [[-1, 4, 'X'], [2, 4, 'D']], pos: [[-5, 2.35, 15.5], [3, 2.4, 13.5]], look: [[1, 2.5, -3], [-1, 2.5, -3]], fov: [54] },
  // Curves in the dark.
  { stage: 'helix', beats: 8, amb: 0, ease: 'line', keys: [[-2, 8, 'D'], [5, 8, 'E']], pos: [[-29, 9, 13], [-16, 5, 19], [2, 5.5, 20], [15, 9, 17]], look: [[-10, 11.5, 0], [-4, 11.5, 0], [3, 11.5, 0], [5, 11.9, 0]], fov: [52, 60], roll: [-10, 8], over: 10 },
  { stage: 'loops', beats: 5, amb: 5, keys: [[-1, 5, 'P'], [2, 5, 'I']], pos: [[17, 4, 24], [4, 3.4, 25], [-8, 5, 23]], look: [[4, 11, 0], [0, 11, 0], [-2, 11, 0]], fov: [56, 64], roll: [12, -8] },
  // Straight up, turning.
  { stage: 'well', beats: 8, amb: 1, ease: 'in', keys: [[0, 8, 'K'], [3, 8, 'Q']], pos: [[0.8, 5, 1], [0, 15, 0]], look: [[0, 40, -1], [0, 50, 0]], up: [0, 0, -1], fov: [72, 52], roll: [0, 150] },
  // Faster.
  { stage: 'lattice', beats: 2, amb: 3, ease: 'line', keys: [[-1, 2, 'T']], pos: [[-6, 3.4, 18], [-4, 3.2, 15]], look: [[2, 5, 0]], fov: [62] },
  { stage: 'arena', beats: 2, amb: 2, ease: 'line', keys: [[-1, 2, 'Y']], pos: [[12, 4.2, 32], [8, 4, 30]], look: [[0, 9, -3]], fov: [50], roll: [-6, -3] },
  { stage: 'helix', beats: 2, amb: 7, ease: 'line', keys: [[-1, 2, 'K']], pos: [[-27, 8, 8], [-26, 7, 11]], look: [[-8, 11.5, 0]], fov: [56], roll: [10, 6] },
  { stage: 'arena', beats: 2, amb: 8, ease: 'line', keys: [[-1, 2, 'K'], [-1, 2, 'O']], pos: [[-9, 5, 28], [-6, 4.4, 24]], look: [[0, 10, -3]], fov: [54], roll: [8, 4] },
  { stage: 'lattice', beats: 1, amb: 7, ease: 'line', keys: [[-1, 1, 'O']], pos: [[5, 3.4, 16], [4, 3.4, 15]], look: [[-2, 5, 0]], fov: [58] },
  { stage: 'monolith', beats: 1, amb: 7, ease: 'line', keys: [[-1, 1, 'W']], pos: [[-4, 3, 14], [-3, 3, 13]], look: [[0, 9, -3]], fov: [56] },
  // Nothing. Then everything.
  { stage: 'festival', beats: 5, amb: 1, ease: 'line', black: true, keys: [[-4, 99, 'DARK'], [4, 99, 'SPACE']], pos: [[0, 3, 22]], look: [[0, 9, -4]], fov: [50] },
  { stage: 'festival', beats: 10, amb: 1, ease: 'out', keys: [[0, 2.4, 'SPACE'], [0, 6, 'Y'], [0.2, 10, 'B'], [2, 6, 'D'], [5.5, 10, 'Q'], [5.5, 10, 'Z']], pos: [[0, 3.6, 17], [2, 6, 30], [5, 13, 52]], look: [[0, 12, -4], [0, 11, -4], [0, 10, -2]], fov: [72, 46] },
  { stage: 'festival', beats: 10, amb: 2, ease: 'line', keys: [[-2, 9, 'T'], [-3, 9, 'M'], [1, 9, 'N']], pos: [[30, 5, 40], [16, 9, 54], [0, 14, 64]], look: [[0, 14, -2], [0, 17, -2], [0, 19, -2]], fov: [50, 54], roll: [-5, 0], fadeOut: 2 },
  { stage: 'festival', beats: 9, amb: 0, end: true, black: true, keys: [[-4, 99, 'DARK']], pos: [[0, 3, 22]], look: [[0, 9, -4]], fov: [50] },
];
