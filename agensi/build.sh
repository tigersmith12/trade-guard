#!/usr/bin/env bash
# Build the Agensi upload artifact for Swap Safety Check.
#
# Produces: agensi/swap-safety-check.zip
#
# Agensi rules this script enforces:
#   - one top-level folder, named after the skill, with SKILL.md at its root
#   - text files only, no symlinks, no OS junk
#   - under 100 files and 5 MB
#
# Usage: bash agensi/build.sh
set -euo pipefail

cd "$(dirname "$0")"
skill=swap-safety-check
out=$skill.zip

[ -f "$skill/SKILL.md" ] || { echo "missing $skill/SKILL.md" >&2; exit 1; }

rm -f "$out"

zip -r -q "$out" "$skill" \
  -x "*/.DS_Store" -x "*/Thumbs.db" -x "*/__pycache__/*" -x "*/.git/*"

# Structural check: SKILL.md must sit at the root of the single top-level folder.
if ! unzip -Z1 "$out" | grep -qx "$skill/SKILL.md"; then
  echo "SKILL.md is not at $skill/SKILL.md inside the zip" >&2
  exit 1
fi

files=$(unzip -Z1 "$out" | grep -cv '/$' || true)
bytes=$(wc -c < "$out")
if [ "$files" -gt 100 ]; then echo "too many files: $files (limit 100)" >&2; exit 1; fi
if [ "$bytes" -gt 5242880 ]; then echo "too large: $bytes bytes (limit 5 MB)" >&2; exit 1; fi

echo "built $out"
echo "  files: $files (limit 100)"
echo "  size:  $bytes bytes (limit 5242880)"
echo "  root:  $skill/SKILL.md"
