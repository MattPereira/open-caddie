#!/usr/bin/env bash
# Waits for chromium-install-start.sh and exits with the install's status. A
# hung install is killed and retried once. Two limits plus the rest of the E2E
# job must fit its timeout-minutes; a normal install takes about 25s.
set -euo pipefail

dir=${CHROMIUM_INSTALL_DIR:-/tmp}
limit=${CHROMIUM_INSTALL_LIMIT_SECONDS:-120}

finished_in_time() {
  local deadline=$((SECONDS + limit))
  until [ -f "$dir/chromium.exit" ]; do
    [ "$SECONDS" -lt "$deadline" ] || return 1
    sleep 1
  done
}

print_log() {
  cat "$dir/chromium.log" || true
}

hung_stage() {
  if grep -q '^Downloading ' "$dir/chromium.log"; then
    echo "browser download"
  else
    echo "system packages (apt)"
  fi
}

process_tree() {
  echo "$1"
  local child
  for child in $(pgrep -P "$1"); do process_tree "$child"; done
}

kill_install() {
  local pids
  mapfile -t pids < <(process_tree "$(cat "$dir/chromium.pid")")
  # sudo: --with-deps runs apt as root, and a surviving apt holds the dpkg
  # lock. Parent first, so the install can't record an exit status.
  sudo kill -KILL "${pids[@]}" || true
}

exit_with_install_status() {
  local status
  status=$(cat "$dir/chromium.exit")
  print_log
  if [ "$status" -ne 0 ]; then
    echo "::error::Chromium install failed with exit status $status"
  fi
  exit "$status"
}

if finished_in_time; then exit_with_install_status; fi

print_log
echo "::warning::Chromium install hung for ${limit}s at: $(hung_stage). Retrying once."
kill_install
# A killed apt can leave dpkg half-configured, which fails the next install.
sudo timeout --kill-after=5 30 dpkg --configure -a || true
rm -f "$dir/chromium.exit" "$dir/chromium.log"
"$(dirname "$0")/chromium-install-start.sh"

if finished_in_time; then exit_with_install_status; fi

print_log
echo "::error::Chromium install hung again for ${limit}s at: $(hung_stage)"
kill_install
exit 1
