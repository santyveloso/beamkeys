#!/bin/bash
# Runs the browser suites two at a time, longest first, and sums them up as each one ends. Usage: npm run e2e [-- main menu more walk world venues town]
# LANES=1 runs them one after the other. LANES=3 is not faster: they share one graphics chip.
cd "$(dirname "$0")/.." && mkdir -p .tmp/s || exit 1
if [ "$1" = --one ]; then
  n=$2; f=tools/e2e-$n.mjs; [ "$n" = main ] && f=tools/e2e.mjs
  s=$SECONDS; node "$f" > ".tmp/e2e-$n.log" 2>&1; code=$?
  # In one go, so two lanes never mix their lines.
  out="$n: $(grep -c '^ok' ".tmp/e2e-$n.log") ok, exit $code, $((SECONDS - s)) s"
  [ $code -eq 0 ] || out="$out
$(grep '^FAIL' ".tmp/e2e-$n.log" || tail -5 ".tmp/e2e-$n.log")
  full log: .tmp/e2e-$n.log"
  echo "$out"; [ $code -eq 0 ]; exit
fi
[ -f .tmp/clip.mp4 ] || ffmpeg -v error -f lavfi -i testsrc=size=320x180:rate=30:duration=2 -pix_fmt yuv420p .tmp/clip.mp4
[ -f .tmp/pic.png ] || ffmpeg -v error -f lavfi -i color=red:size=64x64 -frames:v 1 .tmp/pic.png
[ $# -eq 0 ] && set -- venues walk world menu more main town
printf '%s\n' "$@" | xargs -P "${LANES:-2}" -I{} bash tools/e2e-all.sh --one {}
[ $? -eq 0 ]
