#!/usr/bin/env bash
set -euo pipefail
base=${1:-https://qr.enesoglu.com}
dist=${2:-dist}
: "${RELEASE_SHA:?Missing RELEASE_SHA}"
[[ "$RELEASE_SHA" =~ ^[a-f0-9]{40}$ ]]
temp_dir=$(mktemp -d)
trap 'rm -rf -- "$temp_dir"' EXIT

fetch() {
  local path=$1 status
  status=$(curl --silent --show-error --fail-with-body --retry 4 --retry-delay 5 \
    --retry-all-errors --connect-timeout 10 --max-time 30 \
    --output "$temp_dir/body" --write-out '%{http_code} %{content_type}' "$base$path")
  [[ "${status%% *}" == 200 ]] || { echo "Expected HTTP 200 for $path, got $status" >&2; return 1; }
  mime=${status#* }
  mime=${mime%%;*}
}
fetch /release.txt
[[ "$(cat "$temp_dir/body")" == "$RELEASE_SHA" ]] || { echo 'Unexpected live release' >&2; exit 1; }

fetch /
grep -Fq '<title>QR Generator — free, private QR code generator</title>' "$temp_dir/body"
cmp "$dist/index.html" "$temp_dir/body"
entry=$(grep -oE '<script type="module"[^>]* src="/assets/[a-zA-Z0-9_.-]+\.js"' "$temp_dir/body" | sed -E 's/.* src="([^"]+)"/\1/')
[[ "$entry" =~ ^/assets/[a-zA-Z0-9_.-]+\.js$ && -s "$dist$entry" ]]
fetch "$entry"
[[ "$mime" == text/javascript || "$mime" == application/javascript ]] || { echo "Unexpected JavaScript MIME type: $mime" >&2; exit 1; }
cmp "$dist$entry" "$temp_dir/body"

fetch /manifest.webmanifest
python3 -c 'import json,sys; m=json.load(open(sys.argv[1])); assert isinstance(m,dict) and (m.get("name") or m.get("short_name"))' "$temp_dir/body"
