# Working on Beamkeys

Guide for coding agents (Codex, Antigravity/Gemini, Claude). `CLAUDE.md` and `GEMINI.md` are links to this file: edit only `AGENTS.md`.

**What it is:** a 3D concert light show played on the computer keyboard, in the browser. 22 stages, a city and a café to walk through, a live 3D map, an editor, and a day and night cycle. TypeScript, three.js on WebGL2 with hand-written GLSL, React for the interface only. No backend.

**Start here**
1. If `PLANO.md` exists, read it first (local file, not in git, in Portuguese): current state, what is next, and the owner's rules. In a worktree it is only in the main folder: `../../PLANO.md`.
2. `git status` and `git worktree list`, to see whether someone else is working.
3. Find the file to change in the table below. Do not read the whole project: `world.ts`, `engine.ts` and `lit.ts` are long, so search inside them.

## Commands

| | |
|---|---|
| `npm run dev` | development server |
| `npm run check` | types and unit tests, about 20 s. Run after every change |
| `npm run e2e` | all seven browser suites, two at a time, several minutes. Run before merging, in the background: each suite prints its line as it ends, so there is nothing to poll |
| `npm run e2e -- menu world` | only some of them: `main`, `menu`, `more`, `walk`, `world`, `venues`, `town` |
| `node tools/shots.mjs .tmp/a- '[{"stage":"wicker","cam":"wide","keys":["KeyQ"],"t":2,"hour":18.4,"name":"dusk"}]' 1280 720` | screenshot to `.tmp/a-dusk.png` |
| `node tools/cam.mjs wicker` | five pictures that show the faults of any stage; `champagne trees,water` for named views (`tools/views.json`), `"x,y,z > x,y,z"` for anywhere |
| `node tools/film.mjs festival crowd --keys C --secs 3` | video of any stage, angle and keys, 60 FPS, to `.tmp/` with a contact sheet next to it. `--slow 4`, `--zoom 2`, `--sound`, `--before main` (before and after, side by side). `node tools/film.mjs list` shows saved takes; the guide is [`docs/CAMERA.md`](docs/CAMERA.md): read it before your first video, not for other work |
| `node tools/perf.mjs wicker 1920 1080` | milliseconds per frame of a heavy scene |
| `node tools/bake-map.mjs wicker` | rebuild that stage's miniature on the map |

Screenshot options: `stage`, `cam` (`crowd`, `wide`, `drone`, `stage`), `keys`, `t` seconds, `hour` 0–24, `map: true`, or a free camera with `pos`, `look`, `fov`. **Look at the picture before saying that something visual works.** Time before a picture passes with `lab.skip`, which moves everything but draws one frame in eight; use `lab.run` when every frame matters, as in films and measurements.

All test tools use an invisible, muted Chrome (`tools/browser.mjs`). Suites that only check behaviour start it with `{ light: true }`; their pictures in `.tmp/s` are small and plain, so judge looks with `shots.mjs`. Never open a visible window or play sound in a test.

## Where things are

| To change | Go to |
|---|---|
| What a key does, movements, rhythm | `src/core/animations.ts`, `voices.ts`, `mixer.ts` |
| The Works: whole pictures of light, one per key, and the travel between them | `src/stages/works.looks.ts` (the pictures), `src/core/looks.ts` (the travel) |
| A stage: rig, props, crowd, camera limits | `src/stages/<id>.ts`; shared pieces in `kit.ts`, `grounds.ts`, `vip.ts` |
| Stage list, opening colours, `Venue` type | `src/stages/index.ts` |
| Doors between places | `src/stages/doors.ts` |
| Hour of the day, length of the night | `src/core/daytime.ts`: `PACE` is how long each part lasts (`DAY_SECONDS` is their sum), `phaseOf` is how light each hour is; how it lights a place: `daylight()` in `src/render/engine.ts` |
| Skies | `SKY_GLSL` in `src/render/glsl.ts` |
| Surfaces and materials | `src/render/lit.ts`, `relief.ts` |
| Real plants, photographed ground and rock, water: shared by all stages | `src/render/plants.ts`, `scans.ts`, `water.ts`; made by `tools/plants/`. How to add or improve a piece: `docs/METHOD.md` |
| Beams, lasers and flares | `src/render/beams.ts`, `sprites.ts` |
| Fire, CO₂, sparks, confetti | `src/render/particles.ts` |
| The dam's falls, gates and what is painted on its face | `src/render/falls.ts`; which key does what is in its `update()` |
| Flock of birds simulated on the graphics chip (Bando) | `src/render/flock.ts`; which key does what is in its `update()` |
| Cloth | `src/core/cloth.ts`, `winch.ts`, `src/render/fabric.ts` |
| Pendulum block on cables | `src/core/flown.ts` (poses, motors), `Venue.hung`, `World.fly`, `Engine.fly` |
| People: assembling and posing | `src/render/model.ts`; crowd in `crowd.ts`; looks in `src/core/wardrobe.ts` |
| People: the models themselves | `tools/people/` (Blender). `kit.py` models each piece, `pack.py` writes `src/assets/people/*.bin` |
| Bloom, exposure, colour | `src/render/post.ts` |
| Render order of a frame | `render()` in `src/render/engine.ts` |
| Building the scene from the item list | `src/render/world.ts` |
| Map on M | `src/atlas/`: `atlas.ts` draws, `land.ts` terrain and positions, `cuts.ts` which part of a stage is shown, `bake.ts` |
| Walking | `src/explore/walker.ts`, `src/render/collide.ts` |
| Festival Isles, on trial: jumping, swimming, boats, wheel, carousel, lanterns | `src/explore/toys.ts` (rules, pure), `src/stages/town.ts` (layout), `src/render/isles.ts` (land and sea), `src/render/town.ts` (what moves). It is in `TRIAL`, not `STAGE_IDS`, so the map does not count it |
| Keyboard input, modes, travelling, settings applied | `src/controller.ts` |
| Interface | `src/ui/`; state in `src/store.ts`; words in `src/i18n.ts`, always `['English', 'Português']` |
| Escape menu settings | `src/settings.ts` and `src/ui/Menu.tsx` |
| Stage editing with the mouse | `src/editor/stageEditor.ts` |
| Sound effects | `src/audio/sound.ts` |
| Saving, export, import | `src/persist.ts` |

`src/show.ts` joins it all: clock, voices, mixer, engine. `src/core` has no rendering code, so it is tested without a browser. `lab.html` and `src/lab.ts` are the page the tools drive.

**Adding a stage:** id in `src/core/types.ts`; file in `src/stages/`; `VENUES`, `HOUSE` and `STAGE_IDS` in `index.ts`; a door in `doors.ts`; a place in `atlas/land.ts` and `atlas/cuts.ts`; then `node tools/bake-map.mjs <id>`, `npm run check` and `npm run e2e -- venues walk world`. The commit `92e000d` (Pink Lagoon) shows all of it.

## Rules

- 60 FPS is part of the product. Measure with `perf.mjs` before and after any change to rendering, with nothing else running.
- Stages, textures and sounds are made by code, except the scanned plants and surfaces listed in `CREDITOS.md`. The people come from Blender scripts; never edit their `.bin` files by hand, and a new wardrobe piece needs a model on both bodies (`tests/people.test.ts` checks). Do not add assets or dependencies without asking. Licences go in `CREDITOS.md`.
- Keep the strobe limit (`src/core/strobe.ts`) and silence by default: no audio context before the user turns sound on.
- New behaviour in the app gets a check in the matching `tools/e2e-*.mjs`, or in `tests/` when it is pure logic.
- In a browser suite, do not wait out seconds of the game: `skip(page, ms)` and `arrived(page, id)` in `tools/skip.mjs` pass over them. `wait` is for real time: sound, CSS and timers.
- Work in a branch with its own worktree when someone else may be working: `git worktree add .worktrees/<name> -b <name>`, then `ln -s ../../node_modules .worktrees/<name>/node_modules`. Two agents never write in the same folder.
- Run heavy tests with `nice -n 10`. Every browser tool waits for its turn in one queue shared by all copies (`tools/turn.mjs`): two suites at a time, measurements alone. A long wait is normal, so run them in the background and never start a second one to get ahead. `BEAMKEYS_NOW=1` skips the queue.
- Commit locally when a piece of work is finished and checked. **Never push, deploy or publish without the owner's explicit "go".** The repository is public: no personal data, keys or private notes in commits.
- **One camera for every video:** use `tools/film.mjs` (`tools/take.mjs`); never write a new recording script. Look only at the contact sheet of small pictures it leaves next to the video. If it cannot do something, improve it. Keep a good angle with `--save name`.

## Keeping the public pages up to date

- `CHANGELOG.md` is a plain list of the big changes by date, in English, for people who do not read code. A change a player would notice adds one line under that day, in the same commit, in **New**, **Better** or **Fixed**. No version numbers, update names, tags or GitHub releases: the owner does not want them for this project yet.
- **Never say in public text what is hidden in the world, where, or how to find it.** The number is fine.
- A new venue also gets a picture in `docs/venues/` (800×450, from `shots.mjs`) and a row in `docs/VENUES.md`. New controls go in `docs/MANUAL.md`.

## Traps

- Much of the GLSL sits on long single lines. A `//` comment in the middle of one swallows the closing brace; the shader then fails and the sky or the object just turns black. `shots.mjs` prints shader errors: read them. It also prints one harmless 404 (the favicon).
- `engine.hour = null` keeps each place at the hour it was designed for. The lab, the film and the miniatures rely on it. The app always sets an hour.
- If a stage changes shape, its miniature on the map is out of date until you bake it again.
- On the desk, `M` is a light key: the map opens with the button. On foot, `M` opens it.
- On the desk, Escape first clears a selection or stops the opening show; if there was one, only the next Escape opens the menu.
- No suite writes to `dist`, so an open `npm run preview` keeps its build. Tools use ports 5190–5199 and 9337.
- The film and the GIF in `docs/` predate the map, the day and the newest stages.
- macOS has no `timeout` command.

## Other documents

`README.md` (public front page), `CHANGELOG.md` (what changed), `docs/MANUAL.md` (for players), `docs/VENUES.md`, `docs/ARCHITECTURE.md` (how it works), `CASE-STUDY.md` (technical story), `DESEMPENHO.md` (performance measurements), `MUNDO.md` (design rules of the world), `CREDITOS.md` (licences). `prototipos/`, `comparacoes/` and `referencias/` are history: nothing there is used by the app.

## Films
To make or change a film, read `tools/film/README.md`: a library of shots, one command that draws, checks and joins them, and a page where the director leaves notes.
