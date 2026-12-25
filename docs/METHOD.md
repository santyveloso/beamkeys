# How a piece is made to look real

One way of working for everything: plants, rock, water, buildings, materials, people. The Champagne Pool was the first stage made this way.

## The brief

Give this to whoever does the work, person or agent, with the blanks filled in:

> Make **[piece]** in **[stage]** look like a photograph, by day, at dusk and at night under the show lights, seen from two metres and from a hundred. Truth is the real thing: collect photos of it first and write down what makes it recognisable. Before building, name three ways to do it and choose the one that holds up closest to the camera within **[budget]** ms per frame; say why the others lose. Fix in this order: shape, size, brightness, colour, and surface detail last. Take light only from the engine, so lasers and lamps touch the piece. Build it for any stage, not for this one. It is done when the crops beside the photos show no fault you can name, and the numbers hold.

## The steps

| | Do | Finished when |
|---|---|---|
| 1. Look | `node tools/cam.mjs <stage> --hours 6.4,12.5,18.4,0`; `perf.mjs` for the cost now | pictures and milliseconds are written down |
| 2. Truth | photos of the real thing, for looking only; an AI picture of our own stage may help to judge the whole, never the details | three to five facts that make it recognisable |
| 3. Faults | compare full-size crops, not the whole picture | a list, worst first |
| 4. Choose | see the table below | one way, and its budget |
| 5. Build | in a shared file, with the piece alone in good light first | it holds up at two metres |
| 6. Place | the stage only says where and how big | the five check pictures are clean at all four hours |
| 7. Prove | speed at the usual view and at the worst place (`perf.mjs --at=`), unit tests, browser suites | under 16.7 ms at 1920x1080 on the owner's Mac |

## Which way for which piece

The first three are proven in the Champagne Pool. The last two are the plan for the pieces still to come.

| Piece | Way | Why |
|---|---|---|
| Plants | scanned plant turned into a list of its leaves; far away, fewer and bigger ones | lit leaf by leaf, no flat cards, never jumps between models |
| Rock, earth, crust, brick, concrete | our own shape, with a photographed surface laid on from three sides at two sizes | no stretching and no visible repeat; the stage keeps its colours |
| Water | optics: what the depth takes from the light, what the surface mirrors, foam where it breaks | right at every hour without painting it |
| Buildings | a small kit of real parts (window, door, ledge, sign, roof) at real sizes, put together by rules, on photographed surfaces | detail close by, variety for free, cheap to draw |
| Things that move | real weight and length, checked alone in daylight | a wrong movement shows at once |

## Traps found so far

- A scanned tree is millions of triangles. Keep the leaves as points with a direction, not the model.
- The usual view is not the expensive one. Thick bush seen from inside went over the limit while the view of the stage was fine.
- Waves smaller than a pixel draw a grid on the sea. Fade them out and make the surface rougher instead.
- Colours chosen at dusk are far too bright at noon. Judge at noon first.
- Noise alone looks like clay or marble, whatever its colour. Real surfaces need a photograph.
- New files need the owner's yes, a free licence, and a line in `CREDITOS.md`.
