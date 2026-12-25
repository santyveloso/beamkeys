#!/bin/bash
set -euo pipefail

# Source frames at 24 fps, before the black lead.
lead=20
intro=316
drop=355
end=887
fade=39.88 # Second in the finished film where it goes to black.

if [[ $# != 3 ]]; then
    echo "Usage: $0 <film> <sound> <output.mp4|output.mov>" >&2
    exit 2
fi
film=$1
sound=$2
output=$3
case "$output" in
    *.mp4)
        pixel=yuv420p
        overlay=yuv420
        codec=(-c:v libx264 -crf 16 -preset slow -c:a aac -b:a 256k)
        ;;
    *.mov)
        pixel=yuv422p10le
        overlay=yuv422p10
        codec=(-c:v prores_ks -profile:v 3 -c:a pcm_s24le
               -bsf:v prores_metadata=color_primaries=bt709:color_trc=bt709:colorspace=bt709)
        ;;
    *) echo 'Expected .mp4 or .mov' >&2; exit 2 ;;
esac

root=$(cd "$(dirname "$0")/../.." && pwd)
work="$root/.tmp/film/words"
py=(/Applications/Blender.app/Contents/Resources/*/python/bin/python3*)
[[ -x "${py[0]}" ]] || { echo 'Missing Blender Python' >&2; exit 1; }
[[ -r "$film" && -r "$sound" ]] || { echo 'Missing film or sound' >&2; exit 1; }
node "$root/tools/title.mjs" "$work"
for part in intro drop end; do
    "${py[0]}" -IB "$root/tools/title.py" "$film" "$work" "$work/$part.mkv" "$part"
done

convert="settb=1/24,scale=in_range=pc:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=$pixel"
over="overlay=format=$overlay:eof_action=pass"
graph="[0:v]fps=24,settb=1/24,format=$pixel,tpad=start=$lead:start_mode=add:color=black[v0];
[2:v]$convert,setpts=N+$((lead+intro))[a];
[3:v]$convert,setpts=N+$((lead+drop))[b];
[4:v]$convert,setpts=N+$((lead+end))[c];
[v0][a]$over[v1];[v1][b]$over[v2];[v2][c]$over,fade=t=out:st=$fade:d=0.25[v]"
ffmpeg -v error -y -i "$film" -i "$sound" \
    -i "$work/intro.mkv" -i "$work/drop.mkv" -i "$work/end.mkv" \
    -filter_complex "$graph" -map '[v]' -map 1:a:0 -pix_fmt "$pixel" \
    -color_primaries bt709 -color_trc bt709 -colorspace bt709 \
    "${codec[@]}" -shortest "$output"
