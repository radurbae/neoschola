#!/usr/bin/env bash
# Encode frames to 60 fps MP4 (or 120 fps + 60 fps cut when --fps 120).
# Usage: bash scripts/encode.sh [frames_dir] [out_dir] [source_fps]
set -e
F=${1:-frames}
O=${2:-out}
FPS=${3:-60}
mkdir -p "$O"

if [ "$FPS" = "120" ]; then
  ffmpeg -v error -y -framerate 120 -i "$F/%05d.png" -c:v libx264 -preset slow -crf 14 -pix_fmt yuv420p -profile:v high -level 5.2 -movflags +faststart -an "$O/grid_120.mp4"
  ffmpeg -v error -y -framerate 60 -i "$F/%05d.png" -vf "select='not(mod(n\,2))',setpts=N/60/TB" -r 60 -c:v libx264 -preset slow -crf 14 -pix_fmt yuv420p -profile:v high -level 4.2 -movflags +faststart -an "$O/grid_60.mp4"
  FILES=("$O/grid_120.mp4" "$O/grid_60.mp4")
else
  ffmpeg -v error -y -framerate "$FPS" -i "$F/%05d.png" -c:v libx264 -preset medium -crf 15 -pix_fmt yuv420p -profile:v high -level 4.2 -movflags +faststart -an "$O/grid_60.mp4"
  FILES=("$O/grid_60.mp4")
fi

if command -v ffprobe >/dev/null 2>&1; then
  for f in "${FILES[@]}"; do
    ffprobe -v error -count_frames -show_entries stream=width,height,r_frame_rate,nb_read_frames,pix_fmt:format=duration -of compact "$f"
  done
fi
