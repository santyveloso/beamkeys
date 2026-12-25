"""
Photographed surfaces for the game: colour, and the slope of the relief (across above, along below, in one grey picture).

    python3 -I tools/plants/surfaces.py <folder with the scans>

Writes src/assets/scans/<name>.webp and <name>-slope.webp; `src/render/scans.ts` reads them, in the order of KINDS there.
"""
import os, sys
from PIL import Image
SIZE = 1024; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/assets/scans')
for name, scan in {'crust': 'coast_land_rocks_01', 'rock': 'rock_face_03'}.items():
    t = os.path.join(sys.argv[1], scan, 'textures', scan); fit = lambda f: Image.open(f'{t}_{f}_2k.jpg').convert('RGB').resize((SIZE, SIZE), Image.LANCZOS)
    c = fit('diff'); m = [round((sum((v / 255) ** 2.2 for v in band.resize((64, 64), Image.BOX).getdata()) / 4096), 4) for band in c.split()]
    c.save(f'{OUT}/{name}.webp', quality=82, method=6); x, y, _ = fit('nor_gl').split(); s = Image.new('L', (SIZE, SIZE * 2)); s.paste(x, (0, 0)); s.paste(y, (0, SIZE)); s.save(f'{OUT}/{name}-slope.webp', quality=80, method=6)
    print(name, 'mean colour', m, [os.path.getsize(f'{OUT}/{name}{e}.webp') // 1000 for e in ('', '-slope')], 'kB')
