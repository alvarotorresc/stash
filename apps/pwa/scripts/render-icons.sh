#!/bin/sh
# Regenerates the PWA PNG icons from icon-source.svg (ImageMagick 7 with librsvg).
set -e
cd "$(dirname "$0")/.."
magick -background none icon-source.svg -resize 192x192 public/icons/icon-192.png
magick -background none icon-source.svg -resize 512x512 public/icons/icon-512.png
# The artwork sits inside the 80 % maskable safe zone and the paper background fills the square,
# so the maskable icon is the same image.
magick -background none icon-source.svg -resize 512x512 public/icons/icon-maskable-512.png
