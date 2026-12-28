#!/bin/sh
[ -n "$ORCA_CLI_COMMAND" ] || exit 0
started=$(cat)
cat "$(dirname "$0")/../../docs/agents/local-session.md"

# The Chief of Staff's own session, after a compaction: its summary flattens the doc's rules.
case "$started" in *'"source":"compact"'* | *'"source": "compact"'*) ;; *) exit 0 ;; esac
record="$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null)/chief-of-staff.json"
[ -n "$ORCA_TERMINAL_HANDLE" ] && grep -q "\"$ORCA_TERMINAL_HANDLE\"" "$record" 2>/dev/null || exit 0
printf '\n# Chief of Staff\n\nYou are the Chief of Staff and your context was just compacted. Before your next step, read `docs/agents/chief-of-staff.md` again: the summary flattened its rules.\n'
