#!/bin/sh
# Assembles the demo video from your screen recordings.
#   1. Put clips in docs/video/clips/ named by step: 01-hero.mov 02-pair.mov ... 08-reply.mov (mp4 also fine)
#   2. sh scripts/make-video.sh   ->  docs/video/nearly-demo.mp4 (1080p, intro + captions + outro)
# Clips 02-08 get the matching caption bar from docs/video/cards/cap-NN.png. Missing clips are skipped.
set -e
cd "$(dirname "$0")/.."
CARDS=docs/video/cards; CLIPS=docs/video/clips; TMP=docs/video/.build; OUT=docs/video/nearly-demo.mp4
rm -rf "$TMP" && mkdir -p "$TMP" && : > "$TMP/list.txt"
ENC="-c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p -r 30 -c:a aac -ar 48000 -ac 2"
FIT="scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0x080a09,setsar=1"

still() { # $1 png, $2 seconds, $3 out
  ffmpeg -loglevel error -y -loop 1 -t "$2" -i "$1" -f lavfi -t "$2" -i anullsrc=r=48000:cl=stereo \
    -vf "$FIT" $ENC -shortest "$3"
  echo "file '$(basename "$3")'" >> "$TMP/list.txt"
}

still "$CARDS/intro.png" 4 "$TMP/00.mp4"
n=0
for f in "$CLIPS"/[0-9][0-9]-*; do
  [ -e "$f" ] || continue
  k=$(basename "$f" | cut -c1-2); o="$TMP/$k.mp4"; n=$((n+1))
  if ffprobe -v error -select_streams a -show_entries stream=index -of csv=p=0 "$f" | grep -q .; then A="-map 1:a:0"; IN2=""
  else A="-map 2:a:0"; IN2="-f lavfi -i anullsrc=r=48000:cl=stereo"; fi
  if [ -f "$CARDS/cap-$k.png" ]; then
    ffmpeg -loglevel error -y -i "$f" -i "$CARDS/cap-$k.png" $IN2 \
      -filter_complex "[0:v]$FIT[v];[v][1:v]overlay=0:H-h[o]" -map "[o]" $(echo "$A" | sed 's/1:a/0:a/') $ENC -shortest "$o"
  else
    ffmpeg -loglevel error -y -i "$f" $IN2 -vf "$FIT" -map 0:v:0 $(echo "$A" | sed 's/1:a/0:a/; s/2:a/1:a/') $ENC -shortest "$o"
  fi
  echo "file '$k.mp4'" >> "$TMP/list.txt"; echo "  + $(basename "$f")"
done
still "$CARDS/outro.png" 4 "$TMP/99.mp4"
[ "$n" -gt 0 ] || echo "No clips found in $CLIPS: the video has only the intro and outro cards."

ffmpeg -loglevel error -y -f concat -safe 0 -i "$TMP/list.txt" -c copy -movflags +faststart "$OUT"
rm -rf "$TMP"
d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT" | cut -d. -f1)
echo "Wrote $OUT (${d}s)"; [ "$d" -le 180 ] || echo "WARNING: over 3:00, trim clips before uploading."
