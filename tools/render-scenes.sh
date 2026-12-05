#!/bin/sh
# Blender-де сценаларды рендерлеп, FFmpeg арқылы жеңіл .webp етіп сығады.
# Іске қосу:  npm run scenes
set -e
cd "$(dirname "$0")/.."
TMP=tools/.renders
mkdir -p "$TMP/small" public/scenes

BLENDER="${BLENDER:-blender}"
"$BLENDER" -b -P tools/blender_scenes.py -- "$(pwd)/$TMP"

for f in "$TMP"/*.png; do
  name=$(basename "$f" .png)
  # FFmpeg кішірейтеді, cwebp сығады
  ffmpeg -loglevel error -y -i "$f" -vf "scale=360:-1" "$TMP/small/$name.png"
  cwebp -quiet -q 72 "$TMP/small/$name.png" -o "public/scenes/$name.webp"
  echo "→ public/scenes/$name.webp ($(du -h "public/scenes/$name.webp" | cut -f1))"
done
