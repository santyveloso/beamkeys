# Case study: Beamkeys

**A 3D concert light show played on a computer keyboard, in the browser.**

![Films of the venues](docs/beamkeys.gif)

## The problem

Lighting desks are deep and slow to learn. An earlier version of this project was a stage editor full of panels. It already lit surfaces with its own light grid, but it still looked like an old game, and you had to click through menus to make a show. The goal of the rewrite was an instrument. Any key has to look good alone, any six have to look good together, and it has to feel like a film of a real festival at 60 frames per second in 2560×1440 on a laptop.

| Before | After |
|---|---|
| ![Old version](comparacoes/antigo.jpg) | ![New version](comparacoes/final-drop.jpg) |

## Challenge 1: a hundred beams of smoke, without noise

Volumetric light is normally ray-marched: walk along each pixel's ray and add up samples. A moving head's beam is only about two degrees wide, so samples miss it and the beam flickers.

**What I did.** A ray crosses a cone between two points that a quadratic gives exactly. Light falls off with the square of the distance, and that integral has a closed form: `length / (z₁ · z₂)`. So each beam costs one short formula, three reads of its cross-section, and one to three reads of drifting smoke ([`beams.ts`](src/render/beams.ts)). Beams render at half resolution and are cut by the scene's depth.

**Result.** No sampling noise, and a prototype with 128 beams took 6.8 ms per frame at 2560×1440 on an M5.

## Challenge 2: every lamp lights the room

The earlier version sorted lights into a flat 32×32 grid. Here up to 254 lights reach the stage, the trusses, the smoke, the cloth and thousands of people. Testing every light at every pixel is far too slow.

**What I did.** All lights live in one small texture. Each frame the CPU sorts them into a 48×48 grid with 8 height slabs, using the beam's real radius inside each slab, so a pixel reads only the lights that can reach it ([`lightField.ts`](src/render/lightField.ts)). The crowd reads a map of light from above instead. I then removed extra passes, moved laser haze to half resolution and tightened the grid.

**Result** of that last step, measured by alternating the versions before and after it in the same browser and waiting for the GPU after every frame:

| Venue | Before | After | Gain |
|---|---|---|---|
| Festival | 24.7 ms | 19.7 ms | 20% |
| Arena | 30.0 ms | 24.2 ms | 19% |
| Club | 16.7 ms | 12.4 ms | 26% |

These times are for comparing versions. They are longer than on-screen frame times because the test waits for the GPU. The cost was antialiasing with 2 samples instead of 4, visible on thin truss lines at 2× zoom.

## Challenge 3: cloth you can play

Two venues hang real stage fabric over the crowd: twenty 45-metre ribbons in one, two hundred strips in a ring in the other. The first attempt bent the cloth with a formula in the shader. It looked like painted plastic floating in the air, and it was thrown away.

**What I did.** The cloth is now simulated. Points are joined by threads, gravity pulls them, and gusts travel across the field. Cloth feels only the wind that hits it square on. Winches hold the top edge, and movement keys change the swell that the winches follow ([`cloth.ts`](src/core/cloth.ts), [`winch.ts`](src/core/winch.ts)). The simulation is coarse. The vertex shader rounds it with a cubic curve and adds the pleats ([`fabric.ts`](src/render/fabric.ts)). Ribbons are translucent, so they are sorted from back to front, but only when their order changes.

**Result.** 9,618 simulated points take a median of 1.6 ms of CPU per step on the M5. Tests check that the cloth never lets go of its pins, never stretches past a limit in a storm at 30 steps per second, and hangs still without wind.

## Safety and trust

- **Flashes.** The limiter watches the total light on screen, not single keys, so two harmless keys cannot add up to an unsafe one. It allows three flashes in any second, the figure used by WCAG 2.3.1 ([`strobe.ts`](src/core/strobe.ts)). This is not a medical certification.
- **Sound.** The browser tests count audio contexts and fail if one exists before the user asks for sound.
- **Files.** Imported shows are checked and repaired field by field.

## Results

These are the numbers of version 0.3, the first public one. [Updates](CHANGELOG.md) lists what came after.

- 70 to 119 FPS on average across the 14 playable venues, at 2560×1440 with six keys held, on a fanless M5 laptop. A steady 120 was not reached, and 60 without drops is only shown for 15-second runs, not long sessions.

- 14 playable venues, each with its own colours, plus a street and a café to walk through.
- 63 unit tests and four browser test scripts.

## What I would do next

- Give the people more faces. They were simple figures in 0.3 and got real bodies and clothes in 0.7, but share two faces.
- Performance was measured on one machine only.
- Shards and some LED lines still shimmer at a distance.

Built with AI coding tools: Claude Code wrote most of the code under my direction, and Gemini produced concept images, art direction and critiques.
