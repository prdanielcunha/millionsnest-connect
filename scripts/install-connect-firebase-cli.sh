#!/usr/bin/env bash
set -euo pipefail
# Official same-version standalone asset, pinned to GitHub release's SHA-256.
# Install before any serving mutation; deploy and rollback share this binary.
: "${RUNNER_TEMP:?Runner temporary directory required}"
dir="$RUNNER_TEMP/connect-firebase-cli"
mkdir -p "$dir"
curl --fail --silent --show-error --location --retry 3 --max-time 120 'https://github.com/firebase/firebase-tools/releases/download/v15.26.0/firebase-tools-linux' -o "$dir/firebase"
printf '%s  %s\n' 'd6eb340cb4f06dcf5a3015ff588d826ab3bdce75b25855a25866af182417afe7' "$dir/firebase" | sha256sum --check -
chmod 700 "$dir/firebase"
test "$("$dir/firebase" --version | tail -1)" = '15.26.0'
if [ -n "${GITHUB_PATH:-}" ]; then printf '%s\n' "$dir" >> "$GITHUB_PATH"; fi
