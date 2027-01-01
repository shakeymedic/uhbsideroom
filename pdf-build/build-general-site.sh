#!/bin/sh
# Builds the stand-alone general (non-Trust) site from generic/ plus the shared files,
# ready to deploy to its own Netlify site (side-room-prioritisation.netlify.app).
# Usage: sh pdf-build/build-general-site.sh [out-dir]   (default: _site-general)
set -e
cd "$(dirname "$0")/.."
OUT="${1:-_site-general}"
rm -rf "$OUT"; mkdir -p "$OUT"
cp -R generic/. "$OUT/"
cp styles.css app.js emevidence-logo.png "$OUT/"
cp -R icons "$OUT/icons"
for f in "$OUT/index.html" "$OUT/sw.js" "$OUT/manifest.webmanifest"; do
  sed -i.bak 's#\.\./##g' "$f" && rm -f "$f.bak"
done
# Same security headers as the Trust version
sed -e 's/^# Static site, no build step./# Stand-alone general side-room site (built by pdf-build\/build-general-site.sh)./' \
    -e '/^# The general/,$d' netlify.toml > "$OUT/netlify.toml"
echo "Built $OUT"
