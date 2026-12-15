# agent-browser

[agent-browser](https://agent-browser.dev/introduction) drives a real browser
from the terminal, one command per action. `agent-browser --help` lists them.

`$APP` below is the app's address: the one your prompt gives, or the one
`pnpm dev:agent` prints.

## Wait for hydration

A click before React hydrates is a silent no-op. After every `open` or
navigation, wait for the attribute the app sets once it has:

```bash
agent-browser open "$APP/players"
agent-browser wait '[data-hydrated]'
```

## Click by ref, then confirm

```bash
agent-browser snapshot -i | grep Scoreboard   # - button "Scoreboard" [ref=e11]
agent-browser scrollintoview @e11
agent-browser click @e11
agent-browser wait '[role=dialog]'            # whatever the click should show
```

Always scroll first: `click` prints `✓ Done` on an off-screen button even
though nothing happened. Wait for something that wasn't on the page before; a
timeout means the click missed. Take a new snapshot after each navigation,
because old refs stop working. Icon buttons are listed by their `aria-label`.

Use refs rather than `find text`, which can hit the wrong element or miss the
button.

## Check by reading the DOM

A screenshot can't tell you whether a fix worked. Read the DOM instead:

```bash
agent-browser get count 'a[href^="/players/"]'
agent-browser get text main
agent-browser errors
```

The console buffer is shared across sessions, so `console` and `errors` can
show another project's lines. Run `console --clear` and `errors --clear`
before the action you are checking.

## Sign in

```bash
agent-browser open "$(pnpm -s db:sign-in admin)"   # a Platform Admin
```

Any other argument is an email: `panther@example.com` is an ordinary Player.
Seeded Players are `<key>@example.com`, keyed as in `PLAYERS` in
`scripts/seed/world/players.ts`. Each link works once.

## Data

The seed is a fixed, fictional world (`scripts/seed/world.ts`).
`/tmp/seed-routes.txt` lists every seeded page and what it shows: read it
before looking for a page. Play pages 404 until you sign in as a Scorer of
that Round, e.g. `admin`.

Never write rows with SQL. When a page needs data the seed lacks, add it to
`scripts/seed/world.ts` in the same change, then `pnpm db:reset`.
