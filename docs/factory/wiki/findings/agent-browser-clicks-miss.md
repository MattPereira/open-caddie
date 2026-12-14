---
status: open
issue: 552
first-seen: 2026-12-14
last-seen: 2026-12-14
runs:
  - 49180849222/1
  - 49180851594/1
  - 49181706669/1
  - 49181747567/1
---

# agent-browser clicks miss buttons

## What goes wrong

Agents taking screenshots or checking a page click a button with agent-browser, and the click fails ("Element not found"), times out, or does nothing. They then try selectors one by one: `click <css>`, `find text … click`, `find role button --name …`, a ref from `snapshot -i`, `scrollintoview`, and finally a JavaScript `.click()` through `eval`. It costs 2 to 6 tool calls and up to a minute per run. Desktop width (1280) fails more often than phone. No run shipped a wrong result because of it: each agent noticed and retried.

## Evidence

- [49180849222/1](https://github.com/MattPereira/open-caddie/actions/runs/49180849222/attempts/1), implement of #347: `click` on the "Choose a tournament" control on `/rounds/new` returned "Element not found" at both widths. `find text … click` worked.
- [49180851594/1](https://github.com/MattPereira/open-caddie/actions/runs/49180851594/attempts/1), implement of #348: `find text "Add players" click` returned "Element not found", and `find role button --name` worked. At desktop width, clicking the Leaderboard's "Scoreboard" button by role waited 30s and timed out. A ref from `snapshot -i`, scrolled into view first, worked.
- [49181706669/1](https://github.com/MattPereira/open-caddie/actions/runs/49181706669/attempts/1), review of PR #545: at desktop width, picking a Tournament with role and text fallbacks did nothing, and the screenshot showed the empty picker. It redid the flow with refs.
- [49181747567/1](https://github.com/MattPereira/open-caddie/actions/runs/49181747567/attempts/1), review of PR #547: it clicked a ref from a snapshot of a previous page, which no longer existed. Then `find role button --name Scoreboard` failed, and a fresh ref click did nothing. A JavaScript `.click()` through `eval` opened the dialog.

## Suspected cause

`docs/agents/agent-browser.md` covers waiting for hydration and icon buttons, but not how to click a labelled button reliably. Not confirmed, but likely: refs go stale after navigation; `find text` lands on the label rather than the button; and some controls are rendered twice for phone and desktop layouts, or sit off-screen at desktop width.

## Fix

Find the actual cause on `/rounds/66/play` (Scoreboard) and `/rounds/new` (Choose a tournament) at 1280 wide. Then add a "Click a button" section to `docs/agents/agent-browser.md` with the method that works, e.g. `snapshot -i` after every navigation, click by the fresh ref, and confirm with `get count '[role=dialog]'`. If the cause is duplicate responsive controls, fix the markup instead.
