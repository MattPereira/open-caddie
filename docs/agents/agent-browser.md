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

## Click by ref or role, not by text

Use `click @e11` (refs come from `snapshot -i`) or `find role button click --name Scoreboard`.
Then confirm something changed, e.g. `wait '[role=dialog]'`.

## Check behaviour in the DOM, layout in the image

The DOM tells you whether behaviour worked. Layout needs the image itself: take
a screenshot and open it with the Read tool. For behaviour, read the DOM:

```bash
agent-browser get count 'a[href^="/players/"]'
agent-browser get text main
agent-browser errors
```

The console buffer is shared across sessions, so `console` and `errors` can
show another project's lines. Run `console --clear` and `errors --clear`
before the action you are checking.

### Measure what the eye can miss

When a change claims two things line up, compare their boxes rather than a
screenshot. `get box` prints an element's `x`, `y`, `width` and `height`;
their centres, `y + height / 2` across a row, should match. It measures only
the first element its selector matches, so pass a ref from `snapshot -i`:

```bash
agent-browser get box @e19
```

For a control and its label, one `eval` prints both centres for every pair on
the page:

```bash
agent-browser eval "JSON.stringify([...document.querySelectorAll('[role=switch]')].map(s=>[s,s.labels[0]].map(e=>{const r=e.getBoundingClientRect();return r.y+r.height/2})))"
```

When an interaction shows its new value before its save finishes, record every
change of that value on the element you click, through the save, so a flash of
the old one shows up:

```bash
agent-browser eval "window.seen=[];const s=document.querySelector('[role=switch]');new MutationObserver(()=>seen.push(s.getAttribute('aria-checked'))).observe(s,{attributeFilter:['aria-checked']})"
agent-browser click '[role=switch]'
agent-browser eval "JSON.stringify(window.seen)"
```

## Sign in

Every page except `/login` redirects there until you sign in.

```bash
agent-browser open "$(pnpm -s db:sign-in admin)"   # a Platform Admin
```

Any other argument is an email: `panther@example.com` is an ordinary Player.
Seeded Players are `<key>@example.com`, keyed as in `PLAYERS` in
`scripts/seed/world/players.ts`. Each link works once.

## Data

The seed is a fixed, fictional world (`scripts/seed/world.ts`).
`/tmp/seed-routes.txt` lists every seeded page and what it shows: read it
before looking for a page. Play pages 404 unless you sign in as a Scorer of
that Round, e.g. `admin`.

Never write rows with SQL. When a page needs data the seed lacks, add it to
`scripts/seed/world.ts` in the same change, then `pnpm db:reset`.
