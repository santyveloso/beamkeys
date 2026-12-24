#!/bin/bash
# Runs the browser suites one after the other and sums them up. Usage: npm run e2e [-- main menu more walk world venues]
cd "$(dirname "$0")/.." && mkdir -p .tmp/s || exit 1
[ -f .tmp/clip.mp4 ] || ffmpeg -v error -f lavfi -i testsrc=size=320x180:rate=30:duration=2 -pix_fmt yuv420p .tmp/clip.mp4
[ -f .tmp/pic.png ] || ffmpeg -v error -f lavfi -i color=red:size=64x64 -frames:v 1 .tmp/pic.png
[ $# -eq 0 ] && set -- main menu more walk world venues
bad=0
for n in "$@"; do
  f=tools/e2e-$n.mjs; [ "$n" = main ] && f=tools/e2e.mjs
  node "$f" > ".tmp/e2e-$n.log" 2>&1; code=$?
  echo "$n: $(grep -c '^ok' ".tmp/e2e-$n.log") ok, exit $code"
  [ $code -eq 0 ] || { bad=1; grep '^FAIL' ".tmp/e2e-$n.log" || tail -5 ".tmp/e2e-$n.log"; echo "  full log: .tmp/e2e-$n.log"; }
done
exit $bad
