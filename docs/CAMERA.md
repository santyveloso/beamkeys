# The camera

How to film Beamkeys. For every agent (Claude, Gemini, Codex) and for people. There is one camera, `tools/film.mjs`: it draws the game frame by frame, so the video is smooth however slow the computer is. It is always muted and out of sight.

**Do not write a new recording script.** If the camera cannot do something, add it to the camera (see the last section).

## In one minute

```bash
node tools/film.mjs festival crowd --keys C --secs 3
```

That is stage, angle, keys. It prints two lines:

```
.../.tmp/film-festival.mp4  3s 60fps 1280x720  (20s to film)
.../.tmp/film-festival.jpg  9 pictures, one every 0.33s
```

1. Open the `.jpg`: one sheet of nine small pictures, in reading order. It is enough to judge most takes. Do not extract frames unless the sheet leaves a real doubt.
2. If the angle or the timing is wrong, change the command and film again.
3. Give the owner the `.mp4`, together with the command that made it.

A take of 3 to 5 seconds took 20 to 30 seconds on the owner's Mac, and 14 seconds took under two minutes. Long takes belong in the background.

`node tools/film.mjs list` shows the saved takes and all the stages.

## Which tool

| You want | Use |
|---|---|
| Movement, timing, effects, sound, before and after | `tools/film.mjs <stage or take>` |
| One still, or several hours of the day | `tools/cam.mjs` |
| A still with settings `cam.mjs` lacks | `tools/shots.mjs` |
| Frame times | `tools/perf.mjs`. A smooth video says nothing about the FPS of the game |
| The original demo film | `tools/film.mjs out.mp4` or `--stills folder/`. Its shots are in `film-shots.mjs`; leave them alone |

The first word decides: a stage or a saved take films one take; a name ending in `.mp4`, `.mov` or `.mkv`, `--stills`, or no word at all makes the demo film. So never run it with no words: that renders the whole film.

## Angles

The second word. Without it, `crowd`.

| Name | Also | Where |
|---|---|---|
| `crowd` | `publico` | In the crowd, looking at the stage (the game's own camera) |
| `wide` | `longe` | Far away, the whole place |
| `drone` | | From above |
| `stage` | `palco` | On the stage, looking at the crowd |
| `side` | `lado` | From the left of the crowd, across the stage |
| `close` | `perto` | In the crowd, half as far from the stage |

These exist on every stage. Some stages also have named views in `tools/views.json`, such as `trees` and `water` in `champagne`.

**Anywhere else, in words:** `"where it stands > what it looks at fov degrees"`.

```bash
node tools/film.mjs festival "dj right 6 up 5 > crowd fov 60"
node tools/film.mjs festival "4,3,38 > -1,12,0 fov 70"
```

- A place is `dj`, `stage`, `crowd`, or `x,y,z` in metres without spaces. Y is up, and the crowd stands at positive Z.
- Then any of `up`, `down`, `left`, `right`, `front`, `back`, each with a number of metres. Directions are those of a person standing there: the DJ faces the crowd, the crowd faces the stage.
- `fov` is how much fits in the picture: 20 is a long lens, 45 the default, 80 very wide.

**Moving:** `"a => b"` goes from one to the other during the whole take, starting and ending softly. More than two also work: `"wide => side => close"`. The camera goes in a straight line and does not avoid walls or trusses, so check the sheet.

Always put quotes around an angle with `>` in it. Without them the shell writes a file instead.

## Keys

`--keys "C@0.5 V@2-4"`: key, `@`, when it goes down, `-`, when it comes up. Seconds **of the game**, from the first picture.

| Written | Means |
|---|---|
| `C` | A tap after 1 second |
| `C@2` | A tap at 2 seconds |
| `C@2-3.5` | Held from 2 to 3.5 |
| `D@-1-3` | Already held when the take starts |

| Keys | What they play |
|---|---|
| Q W E R T Y U I O P | Tornado, swirl, sweep left, sweep right, wave, fan, spiral, circle, cross, open and close |
| A S D F G H J K L | Strobe, random strobe, chase, pulse, blinders, sparkle, odd/even, rise, light hit |
| Z X | Laser fan, laser tunnel |
| C V B N M | Flames, CO₂, sparks, streamers, fireworks |
| `SPACE` | The drop: everything at once |
| `DARK` | Blackout while held |

A tap of C is a mushroom of fire; held, it is a column. Not every stage has every machine: with no flames on the stage, C does nothing. The defaults come from `src/core/keymap.ts`.

## Options

| Option | Default | What it does |
|---|---|---|
| `--secs 5` | 4 | Length of the video, up to 120 |
| `--fps 30` | 60 | Pictures a second |
| `--slow 4` | 1 | Four times slower |
| `--zoom 2` or `--zoom 1-2` | 1 | Closer without moving; with two numbers it zooms during the take |
| `--blur 4` | 2, or 4 below 48 fps | Pictures blended into each one, for motion blur. More is smoother and takes longer; 1 is none |
| `--sound` | off | Adds the game's own sound |
| `--hour 21` | the stage's own | Hour of the day, 0 to 24, decimals allowed |
| `--amb 3` | 0 | Colours of the rig: 0 ice, 1 fire, 2 neon, 3 gold, 4 rainbow, 5 ocean, 6 acid, 7 red, 8 violet, 9 white |
| `--bpm 128` | 126 | Tempo in BPM; also resets the beat clock to 0 at the first frame so pulses and strobes lock to the music |
| `--size 640x360` | 1280x720 | Even numbers only |
| `--before main` | | Films a commit and the current files, side by side |
| `--out .tmp/x.mp4` | `.tmp/film-<name>.mp4` | Where it goes. The sheet gets the same name, with `.jpg` |
| `--save name` | | Keeps the take in `tools/takes.json` |

The same command writes over its last video. Use `--out` to keep both.

## Slow motion

`--secs` is the length of the **video**; keys are in seconds of the **game**. At `--slow 4`, a 4-second video shows 1 second of the game, so a key at 1 second would never be seen. The camera prints a `note:` when that happens.

```bash
node tools/film.mjs festival "close" --keys "C@0.1" --slow 4 --secs 5
```

- From `--slow 2` up, with C or SPACE, the fireball is filmed in finer steps, or it would shake. It is the same simulation, but every nozzle plays the same kind of blast.
- With `--sound`, the sound slows down with the picture and gets deeper, like a tape.

## Sound

`--sound` works out the sound in memory after filming, from what the game would have played. No loudspeaker is opened. The first line then ends in something like `sound: 14 shots, peak 0.642`. `0 shots` means that no machine went off; a peak near 1 means it may distort.

It has the ambience of the place, the pyrotechnics, the winches and the reactions of the crowd. It does not have footsteps, doors, the toys of the islands or the secrets of each stage. There is no music.

## Before and after

```bash
node tools/film.mjs chama --before main
```

On the left ("Antes") the commit you name; on the right ("Depois") the files as they are now, saved or not in git. Any branch, tag or commit works. The random numbers are the same on both sides, so what differs comes from your change, although one extra random number in the code can change everything after it.

It films twice, so it takes twice as long. The video is twice as wide, and the sheet has six pairs. With `--sound`, you hear the "after". The old files stay in `.tmp/before-<commit>/` for next time.

If you work on `main` and have already committed, compare with `--before HEAD~1`.

## Saved takes

A take is a name for a whole command. Any option changes it for that time only:

```bash
node tools/film.mjs cogumelo
node tools/film.mjs chama lado --slow 3 --sound
```

| Take | What it is |
|---|---|
| `cogumelo` | The approved hero shot of the flames: from the side, slow, lit only by the fire |
| `chama` | One tap on the flames, from the crowd |
| `fitas` | Streamers, until they fall |
| `pirotecnia` | All the pyrotechnics, one after the other, with sound |

To keep a good angle, add `--save name` to the command that made it, and commit `tools/takes.json`. Letters, digits, `-` and `_` only, and not the name of a stage. Saving under an existing name replaces it: do not replace `cogumelo` unless the owner asks.

Some things can only be written in `takes.json` by hand:

- `about`: one line for `list`
- `from`: seconds of the game to skip at the start
- `near`: metres from the camera where things begin to be drawn
- `only`: `[x1, x2]`, only the flames between these two positions fire
- `fire`: `{ "light", "exposure", "grade" }`, turns off everything but the fire. The recording changes, the game does not

## Recipes

```bash
# Did my change to the flames break anything?
node tools/film.mjs chama --before main

# A fast draft, to find the angle
node tools/film.mjs festival "dj up 3 > crowd" --secs 1 --size 640x360

# A move towards the stage, with sound
node tools/film.mjs festival "lado => perto" --keys "C@0.5 N@2" --secs 5 --sound

# The islands at sunset, from far away to the drone
node tools/film.mjs town "wide => drone" --hour 19 --secs 6

# Darkness, then the drop
node tools/film.mjs festival crowd --keys "DARK@0-1 SPACE@1-2.5" --secs 4 --sound

# The look of cinema
node tools/film.mjs festival drone --keys "T@-1-6" --fps 24 --secs 6 --size 1920x1080
```

## What it cannot film

It films the stages, not the app around them: no menus, keys on screen, map, walking, boats, travel between stages or secrets. For those, look at the browser tests (`tools/e2e*.mjs`). If the owner wants them on video, say that the camera does not do it yet.

## When something goes wrong

| What you see | Why, and what to do |
|---|---|
| `waiting for a turn: 1 ahead` | Another agent is using the graphics chip. Wait. It goes on by itself. Do not skip the queue with `BEAMKEYS_NOW=1` |
| `No take or stage called ...` | A typing error. The message lists all of them |
| `No angle called ...` | The same, or an angle in words without its `>` |
| `I do not understand the key ...` | Write `C`, `C@2` or `C@2-3.5` |
| `I do not know --...` | The option does not exist or has no value. In zsh, a variable with several options in it counts as one word |
| `note: C goes down at ...` | The take ends before the key. Make `--secs` longer or the key earlier |
| Nothing happens on the key | That stage has no such machine, or the angle does not show it. Try `festival wide` |
| The picture is black or full of one colour | The camera is inside something. Move it |
| `Cannot find package 'vite'` | A new worktree without packages: `ln -s ../../node_modules node_modules` from a worktree in `.worktrees/` |
| `pageerror ...` or `error ...` | The game itself failed. Fix that first; the video is not to be trusted |
| `--before` fails on an old commit | The camera needs `lab.html` and `src/lab.ts` as they are today. Choose a newer commit |

## Rules

- Videos and sheets stay in `.tmp/`, outside git.
- Say what you saw, not what you expected to see. The sheet shows nine moments, so for a flicker or a jump, film that moment with `--slow` or a short `--secs`.
- Publishing a video needs the owner's explicit `go`.
- No commercial music.

## Changing the camera

| File | What is in it |
|---|---|
| `tools/film.mjs` | The way in, and the demo film |
| `tools/take.mjs` | Options, video, sound track, sheet, before and after |
| `tools/take-page.js` | Runs in the page: moves the camera, presses keys, draws, makes the sound |
| `tools/aim.js` | Turns words into angles. `cam.mjs` uses it too, so test both |
| `tools/takes.json`, `tools/views.json` | Saved takes and named views |

The page part reaches into the engine (`particles`, `rig`, `post`) and copies how `src/controller.ts` feeds the sound. When one of those changes, film `cogumelo` and `chama --sound` again. After changing the camera, also check that one shot of the demo film still comes out: `node tools/film.mjs .tmp/old.mp4 640 2 5`. Then update this guide.
