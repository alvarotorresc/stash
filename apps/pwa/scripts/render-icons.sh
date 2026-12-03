#!/bin/sh
# Regenerates the PWA PNG icons from icon-source.svg (ImageMagick 7 with librsvg).
# Every output is forced to 8-bit RGBA (PNG32). Chrome's WebAPK generation rejects
# palette PNGs, so never let ImageMagick pick a colormap.
set -e
cd "$(dirname "$0")/.."
OUT=public/icons
PNG="-define png:color-type=6 -depth 8"

# Any-purpose icons: the paper background fills the whole square.
magick -background none icon-source.svg -resize 192x192 $PNG PNG32:$OUT/icon-192.png
magick -background none icon-source.svg -resize 512x512 $PNG PNG32:$OUT/icon-512.png

# Maskable icon: full-bleed paper background, artwork scaled to 80 % of the square so it
# sits inside the central 80 % safe-zone circle that launchers may mask down to.
magick -size 512x512 xc:'#F1F2EE' \
  \( -background none icon-source.svg -resize 410x410 \) \
  -gravity center -composite $PNG PNG32:$OUT/icon-maskable-512.png
