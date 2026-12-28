# What changed

The big changes in Beamkeys, newest first.

## 28 December 2026

**New**
- **The Works:** an old railway workshop with a row of 24 lamps over the desk. Fourteen whole pictures of light, called from the keys: hold P and the red curtain opens into a white burst, let go and it comes back. A trades red for white. Each part of the show can be switched off by itself. A door in Pier 9 leads there.
- **Smoke:** a control in the menu makes the smoke thinner or denser, in every venue.

## 26 December 2026

**New**
- **Playable in the browser:** Beamkeys is now published live at [santyveloso.github.io/beamkeys](https://santyveloso.github.io/beamkeys/) via GitHub Pages.
- **MCP Server (`mcp/`):** control the live 3D light show from Claude Desktop, Claude Code, Cursor, or any MCP client using 8 tools (venues, BPM, palettes, keys, drops, blackout, and timed multi-cue show sequences) over a local `?mcp` browser bridge.
- **Continuous integration:** GitHub Actions now runs TypeScript checks, unit tests, MCP integration tests, and production builds on every push and pull request.

## 25 December 2026

**New**
- **The Dam:** a stage at the foot of a working dam, 180 metres tall. Twelve falls of 150 metres come down behind five steel gates, the fireworks are built to match, and a tunnel leads there from the Festival.
- **Festival Isles, on trial:** six islands in a warm sea, joined by one long pier full of lights. Swim, drive a boat, ride the big wheel and the carousel, and climb the lighthouse to start a show on every island at once. A gate at the end of the street leads there.
- **Festival Isles are alive:** seventy people stroll over the square, the piers and the bridges, alone or in pairs. They stop at the fountain, the stalls and the rides, step aside for you and look at you as you pass. Others stand in small groups and talk with their hands, and the stalls have staff and a queue.
- A player's manual, a guide to every venue with pictures, and this list of changes.
- 25 things are hidden around the world. We are not saying where.

**Better**
- **Champagne Pool** looks like a real place: trees with every leaf, made from scanned ones, springs you can see into, a sea with proper waves and surf, and photographed rock and mineral crust.
- **Festival Isles** look far less flat: weathered wood, worn plaster, cloth the sun shines through, real boulders, grass, new palms and carousel horses, clear water with sand banks, deep blue patches and shadows under the piers, sun glitter out to a clean horizon, and a night sky with stars and a moon.
- **Festival Isles** again: the carousel, the big wheel and the boats throw moving shadows, the pier has handrails with gaps to jump from, the water is sharp up close, and at night the carousel glows with over a thousand warm bulbs.
- Where there is room to look at people, they keep their face, hands and clothes up to 18 metres away instead of 4. Everybody's walk is better too: feet stay where they land.
- **Festival Isles** by day: softer walls and summer clothes, signs and street lamps that go out in the sun, stalls hung with folded canvas, and clearer water with no repeating pattern.
- **Festival Isles** by night: the worn paving of the square shines with the lights around it.
- Dragging things in the editor no longer rebuilds the whole place each time.
- Moving between places is quicker. Arriving at Wicker used to freeze the picture for 463 ms; now it takes 123 ms.
- The map opens about three times sooner the first time, and recovers if its download stalls.
- Very slow computers reach a playable speed within seconds.
- Quieter sounds were measured and balanced against the rest.

**Fixed**
- Lights far from the middle of a stage keep their place when a show is saved.

**Behind the scenes**
- The six browser test suites take about 2 minutes instead of 10, and share one queue so they do not slow each other down.

## 24 December 2026

**New**
- **Real people:** the crowd has modelled bodies, clothes that hang like cloth, hair and accessories. Each venue draws its own kind of audience.
- **My DJ:** dress your own character and save the looks.
- **Murmuration:** nine thousand metal birds move as one over a black beach.
- **One day for the whole world:** twelve minutes from one sunset to the next. Every open-air place and the map follow it, and the menu can stop the clock.
- **Sound for every place:** ambience, crowd reactions and effects, all off until you ask.
- **New interface:** a game-style menu, bar, keyboard and panels, readable on big screens.
- The VIP pass can be picked up, turned over and inspected.
- **The Wave:** a bowl of striped sandstone with a sculpture of mirror and amber glass.
- **Pink Lagoon:** a cloud of tubes on a pink salt lake, in real daylight.
- **The map:** the real world in miniature. Your keys play every stage on it at once, and a click takes you there.
- **VIP pass:** find it to open the stairs to every stage.
- **Dunes**, **Salt Lake** and **Champagne Pool**, reached by arches, trails and tunnels.
- A menu on `Esc` with picture and sound settings.

**Better**
- Shadows from the sun are sharp at the foot and softer with distance.
- Dust hangs in the sunlight in The Wave and Wicker.
- Ripples throw moving threads of light under the water at Champagne Pool and Pink Lagoon.
- Pendulum's block now hangs from four cables and tilts on slow, heavy motors, with the crowd underneath.
- Light bounces off walls and floors, things cast contact shadows, and brick, concrete, timber and iron have relief.
- Beams and lasers end only where they hit something.
- A bigger Cellar, and cameras that stay inside the room.

## 23 December 2026

**New**
- **Simulated cloth** on winches that your keys move.
- **8 Ball**, **Paperbark**, **Wicker** and **Helix**. 8 Ball replaced Tide, an earlier wave of cloth.
- A one-minute film with its own music, both made by code.
- Each venue opens in its own colours.
- **Explore:** walk down a street and through its doors, into a café that hides a cellar.
- **Slipknot**, **Hive**, **Cellar** and **Pier 9**.
- Four places that could not exist: **Pendulum**, **The Well**, **Shards** and **Tide**.
- **The instrument:** 26 letter keys and a space bar for movement, rhythm and effects, all mixing together.
- **Festival**, **Arena** and **Club**.
- An editor for the keys and the stage, with mirrored edits, undo and your own images and videos on the screens.
- Loops, tap tempo, export and import.
- A flash limiter, on from the start.

**Better**
- Heavy venues draw faster, and the picture size adjusts more calmly.
