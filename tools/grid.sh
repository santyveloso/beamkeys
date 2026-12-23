#!/bin/sh
# Contact sheet for reviewing screenshots: tools/grid.sh out.png a.png b.png c.png d.png
o=$1; shift; ffmpeg -v error -y -i $1 -i $2 -i $3 -i $4 -filter_complex "[0]scale=960:540[a];[1]scale=960:540[b];[2]scale=960:540[c];[3]scale=960:540[d];[a][b]hstack[x];[c][d]hstack[y];[x][y]vstack" $o
