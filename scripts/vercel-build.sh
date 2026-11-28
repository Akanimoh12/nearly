#!/bin/sh
# Builds a Vercel Build Output API bundle: one Node function behind every path.
set -e
OUT=.vercel/output
rm -rf "$OUT" && mkdir -p "$OUT/functions/index.func"
npx esbuild server/src/vercel.ts --bundle --platform=node --target=node20 --format=cjs \
  --outfile="$OUT/functions/index.func/index.js" --log-level=warning
cat > "$OUT/functions/index.func/.vc-config.json" <<JSON
{ "runtime": "nodejs20.x", "handler": "index.js", "launcherType": "Nodejs", "maxDuration": 60 }
JSON
cat > "$OUT/config.json" <<JSON
{ "version": 3, "routes": [{ "src": "/(.*)", "dest": "/index" }] }
JSON
echo "Vercel output ready in $OUT"
