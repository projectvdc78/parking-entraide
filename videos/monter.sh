#!/bin/sh
# Assemble l'image et le son : videos/monter.sh <dossier> <nom> …   (<nom>.mp4 + <nom>.wav → fini/NN-<nom>.mp4)
set -e
D="$1"; shift; mkdir -p "$D/fini"; ICI="$(cd "$(dirname "$0")" && pwd)"
for n in "$@"; do
  num=$(python3 -c "import json,sys; print('%02d' % json.load(open(sys.argv[1], encoding='utf-8'))[sys.argv[2]]['n'])" "$ICI/textes.json" "$n")
  ffmpeg -y -loglevel error -i "$D/$n.mp4" -i "$D/$n.wav" -map 0:v -map 1:a -c:v copy -af "highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=9,aresample=48000,apad" -ac 2 -c:a aac -b:a 160k -shortest -movflags +faststart "$D/fini/$num-$n.mp4"
  printf '%s | %s s | %s\n' "$num-$n.mp4" "$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$D/fini/$num-$n.mp4")" "$(ffmpeg -hide_banner -i "$D/fini/$num-$n.mp4" -af volumedetect -vn -f null - 2>&1 | grep -oE '(mean|max)_volume: [-0-9.]+ dB' | tr '\n' ' ')"
done
