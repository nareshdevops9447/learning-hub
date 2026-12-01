#!/usr/bin/env bash
# LMS-14 AC1/AC4: run a command up to 3 times in total, 15 s apart; exit 1 after the
# third failure. Shared by both Playwright install steps in .github/workflows/ci.yml
# (review m4: one copy, so the cache-hit and cache-miss paths cannot drift apart).
# Lives under .github/ so the Dockerfile (COPY scripts/) never ships it.
# Usage: bash .github/scripts/ci-retry.sh <command> [args...]
# `if "$@"` keeps -e from aborting on a failed attempt.
set -euo pipefail
[ "$#" -gt 0 ] || { echo "usage: ci-retry.sh <command> [args...]" >&2; exit 2; }
for i in 1 2 3; do
  echo "attempt $i/3: $*"
  if "$@"; then exit 0; fi
  if [ "$i" -lt 3 ]; then sleep 15; fi
done
echo "::error::failed after 3 attempts: $*"
exit 1
