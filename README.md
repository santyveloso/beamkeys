# Beamkeys

[![Play Now](https://img.shields.io/badge/Play%20Now-Live%20in%20Browser-ff3b5c?style=for-the-badge)](https://santyveloso.github.io/beamkeys/)
[![CI](https://github.com/santyveloso/beamkeys/actions/workflows/ci.yml/badge.svg)](https://github.com/santyveloso/beamkeys/actions/workflows/ci.yml)
[![Deploy](https://github.com/santyveloso/beamkeys/actions/workflows/deploy.yml/badge.svg)](https://github.com/santyveloso/beamkeys/actions/workflows/deploy.yml)
[![MCP Server](https://img.shields.io/badge/MCP_Server-8_Tools-6d4aff)](mcp/README.md)

**A 3D concert light show you play on your computer keyboard — or direct with AI over MCP.** Hold a key and the whole rig moves. Hold six and you are running a show.

**[Play now at santyveloso.github.io/beamkeys](https://santyveloso.github.io/beamkeys/)** (no install, runs locally in WebGL2).

![Venues being played; the keys held are shown in the corner](docs/beamkeys.gif)

[Play live](https://santyveloso.github.io/beamkeys/) · [Watch the one-minute film (with music)](https://github.com/santyveloso/beamkeys/raw/main/docs/beamkeys.mp4) · [MCP Server](mcp/README.md) · [Manual](docs/MANUAL.md) · [Venues](docs/VENUES.md) · [What changed](CHANGELOG.md) · [How it works](docs/ARCHITECTURE.md) · [Case study](CASE-STUDY.md)

## What you can do

- **Play it like an instrument.** 26 letter keys and a space bar cover movement (tornado, wave, fan…), rhythm (strobe, chase, pulse…) and effects (lasers, flames, CO₂…). They mix the way a synth mixes voices.
- **Record, loop, play over it.** Loops are stored in beats, so they survive a tempo change.
- **Change everything.** Choose what each key plays. Move, add, mirror or delete any light. Export the show as one file.
- **Choose from 21 venues — and explore the world.** Stages range from a brick techno cellar to a 180-metre working dam. Walk between them through doors, tunnels and trails, or cross into the **Festival Isles**: six islands joined by a lit pier where you can swim, drive boats, ride the big wheel and carousel, light twelve lanterns and climb the lighthouse to trigger a show across every island at once. 25 things are hidden around the world to find as you explore.
- **Dress your own DJ.** The crowd has modelled bodies, simulated cloth outfits, hair and accessories; **My DJ** lets you customise your own character and save looks.
- **See the whole world at once.** The map shows every stage in miniature, and your keys play them all together.
- **Watch the day go by.** Twelve minutes from one sunset to the next, or stop the clock at the hour you like.
- **Play safely and quietly.** A limiter keeps flashes to three per second. Every place has its own ambience, crowd reactions and effect sounds, all silent until you turn sound on.

![Festival Isles by day: drone orbit over six islands, a lit pier, boats, carousel, big wheel and lighthouse](docs/images/isles.gif)

![The map: every stage in miniature](docs/images/map.jpg)

## Venues

| | | |
|---|---|---|
| ![Champagne Pool](docs/venues/champagne.jpg)<br>**Champagne Pool** | ![The Dam](docs/venues/dam.jpg)<br>**The Dam** | ![8 Ball](docs/venues/eightball.jpg)<br>**8 Ball** |
| ![Wicker](docs/venues/wicker.jpg)<br>**Wicker** | ![Pier 9](docs/venues/warehouse.jpg)<br>**Pier 9** | ![Pink Lagoon](docs/venues/lagoon.jpg)<br>**Pink Lagoon** |

[See all 21, and how to walk to each one](docs/VENUES.md).

## Control it with AI (MCP Server)

Beamkeys ships with a local **[Model Context Protocol (MCP)](mcp/README.md)** server (`mcp/`) exposing **8 tools** and **2 resources** so Claude Desktop, Claude Code, or Cursor can direct the live 3D rig in real time:

> *"Run a 130 BPM techno show in the Cellar with red strobes, a 4-second buildup, a half-second blackout, and a full-rig drop."*

```bash
cd mcp && npm install && npm run build
```

Then open **[santyveloso.github.io/beamkeys/?mcp](https://santyveloso.github.io/beamkeys/?mcp)** (or `http://127.0.0.1:5180/?mcp` locally) and connect via the included [`.mcp.json`](.mcp.json). The bridge binds strictly to `127.0.0.1`, activates only when `?mcp` is in the URL, and keeps the 3 Hz strobe limiter on by default. Full tool list and setup: [`mcp/README.md`](mcp/README.md).

## Run it locally

Or play directly at **[santyveloso.github.io/beamkeys](https://santyveloso.github.io/beamkeys/)**. To run locally, you need [Node](https://nodejs.org) 20.19+ or 22.12+ and a WebGL2 browser.

```bash
git clone https://github.com/santyveloso/beamkeys.git
cd beamkeys
npm install
npm start
```

This builds the game and opens it in your browser. It has no server or account, and your shows stay on your computer. A silent 20-second show starts by itself; press any key to take over.

## Controls

![The desk](docs/images/play.jpg)

| Key | Action |
|---|---|
| `Q` to `P` | Movement |
| `A` to `L` | Light and rhythm |
| `Z` to `M` | Lasers, fire, CO₂, sparks, confetti, fireworks |
| `1` to `0` | Colours |
| `Space` | The drop |
| `Shift` + a key | Keep it on |
| `Enter` | Start and close a loop |
| `Tab` | Edit |
| `Esc` | Menu |

Walking, editing, loops and settings are in the [manual](docs/MANUAL.md).

## How it works

TypeScript, three.js on WebGL2 with hand-written GLSL, and React for the interface only. There is no backend. The interesting parts:

- **Beams are solved, not sampled.** A formula gives the light along each ray, so thin beams have no noise.
- **Up to 254 lamps light everything:** the stage, the smoke, the cloth and the crowd.
- **Cloth is really simulated,** with up to 9,618 points moved by wind, gravity and winches.
- **Real plants, rock and water, built to stay fast.** Newer open-air places turn scanned trees into per-leaf point lists, lay photographed rock from three sides with no visible repeat, and shade water by its optics ([`docs/METHOD.md`](docs/METHOD.md)).
- **Stages, textures and films are driven by code.** Alongside the game, an in-engine cinema camera renders teasers shot by shot with focus pulls, oval bokeh, 10-bit output, automated checks and a browser review page (`tools/film/`).

[How it works](docs/ARCHITECTURE.md) has the diagram, the folders and the decisions. The [case study](CASE-STUDY.md) tells the story of the hardest problems.

## Measured performance

Measured on 23 December 2026. Apple M5 (8 GPU cores), 16 GB, Chrome, 2560×1440, high quality, six keys held, on a 120 Hz screen, on a Mac in normal use:

| Venue | Average FPS | Median frame | Worst frame |
|---|---|---|---|
| Club | 119 | 8.3 ms | 16.9 ms |
| Festival | 94 | 8.4 ms | 18.6 ms |
| 8 Ball (9,618 cloth points) | 77 | 16.6 ms | 24.9 ms |
| Pendulum (slowest) | 70 | 16.6 ms | 24.9 ms |
| Helix | 104 | 8.3 ms | 18.3 ms |

In this run, on a 120 Hz display, the 14 venues that existed then averaged 70 to 119 FPS. A steady 120 was not reached. After a later round of optimisation, each of those 14 has a 15-second run at 60 FPS or more with at most one late frame. Longer sessions are not measured yet, and other apps using the GPU can still cause drops. The laptop has no fan, so results move with heat: the same venue gave 108 and 70 in two runs.

Method, older results and what each optimisation gained: [`DESEMPENHO.md`](DESEMPENHO.md) (Portuguese).

## Tests

GitHub Actions runs typechecks, all unit & MCP integration tests, and production builds on every push ([`ci.yml`](.github/workflows/ci.yml)).

```bash
npm run check          # TypeScript + 188 unit tests
cd mcp && npm run check  # TypeScript + 9 MCP server & bridge tests
npm run e2e            # 7 browser E2E suites in headless Chrome (muted)
```

The browser suites need Google Chrome and ffmpeg. They play, edit, save and import in the venues, walk through the doors, and check that nothing makes sound before you ask.

## Browser & device compatibility

| Platform / Browser | Status | Notes |
|---|---|---|
| **Chrome** (macOS, Apple Silicon) | **Verified** | All 7 automated E2E suites passing; 60–119 FPS measured at 1440p |
| **Chrome / Edge** (Windows, Linux) | WebGL2 compatible | Same Chromium/WebGL2 engine; not yet benchmarked |
| **Firefox** (macOS, Windows, Linux) | WebGL2 compatible | Automated cross-browser verification planned |
| **Safari** (macOS) | WebGL2 compatible | Automated cross-browser verification planned |
| **Mobile** (iOS / Android) | Not supported | Physical keyboard required for the 26-key light desk |

## Known limits

- Many keyboards cannot report every combination of six keys (ghosting). The app handles any number; the hardware may not.
- Performance benchmarks were measured on one machine (Apple M5, Chrome on macOS).
- The newest venues have no published frame rates yet.
- People within four metres are full characters. Their faces do not move, and everybody shares one of two faces.

## Credits

Built with AI coding tools: Claude Code for most of the code, OpenAI Codex for sound effects, film tooling and scene work, and Gemini for concept images, art direction and critique, including the music. Libraries, sources and licences are in [`CREDITOS.md`](CREDITOS.md) (Portuguese).
