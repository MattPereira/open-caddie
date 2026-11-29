#!/usr/bin/env bash
# Waits for chromium-install-start.sh and exits with the install's status.
set -euo pipefail

until [ -f /tmp/chromium.exit ]; do sleep 1; done
cat /tmp/chromium.log
exit "$(cat /tmp/chromium.exit)"
