#!/bin/sh
# Regenerates the extension PNG icons from icon-source.svg (ImageMagick 7 with librsvg).
# WXT adds every public/icon/<size>.png to the manifest.
set -e
cd "$(dirname "$0")/.."
mkdir -p public/icon

for size in 16 32 48 96 128; do
  magick -background none -density 384 icon-source.svg -resize "${size}x${size}" \
    -strip -define png:color-type=6 -depth 8 "PNG32:public/icon/$size.png"
done
