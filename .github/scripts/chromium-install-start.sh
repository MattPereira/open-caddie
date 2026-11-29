#!/usr/bin/env bash
# Installs Playwright's Chromium in the background, to overlap the build;
# chromium-install-wait.sh collects it. Uncached: Playwright advises against
# caching browsers, since restoring costs about as much as downloading.
set -euo pipefail

(
  status=0
  pnpm exec playwright install --with-deps --only-shell chromium \
    > /tmp/chromium.log 2>&1 || status=$?
  # Written then moved, so the waiter never reads a half-written file.
  echo "$status" > /tmp/chromium.tmp
  mv /tmp/chromium.tmp /tmp/chromium.exit
) &
