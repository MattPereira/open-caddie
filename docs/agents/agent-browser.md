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

## Click by role or ref, never by text

Each rule below comes from a click that missed:

- **Click by role, with `--exact`:**
  `find role tab click --name In --exact`. Without `--exact`, `--name` is a
  case-insensitive substring, so `--name In` clicks the first name that
  contains it, such as "Winners", and still prints `✓ Done`. With it, the
  name is case-sensitive: `--name in --exact` matches nothing.
- **Pass `click` a CSS selector or an `@ref`, never a label, and skip
  `find text`.** `find text` misses a label that is a bare text node beside an
  icon, and can land on Next's inline `<script>`.
- **Take a fresh `snapshot -i` before using a ref**, e.g. `click @e11`, after
  any navigation or re-render. A ref from an earlier snapshot can point at
  nothing.
- **After every click, confirm it worked before the next action.** `wait`
  for what it should render, e.g. `wait '[role=dialog]'`, or check the
  control's state in a fresh `snapshot -i`. `find` doesn't wait for an
  element, so one that renders after the click returns isn't there yet.
- **Chain commands with `&&` or `batch --bail`, never `;`.** `find` exits 1
  when nothing matches, but `;` (and `batch` without `--bail`) runs the rest
  anyway, screenshot included.

On `/tournaments/5` at phone width, the In tab of Skins only renders once the
Winners tab is open:

```bash
agent-browser find role tab click --name Winners --exact &&
  agent-browser wait '#skins-heading' &&
  agent-browser find role tab click --name In --exact &&
  agent-browser snapshot -i | grep 'tab "In" \[selected'
```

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

Sign-in is rate-limited here as in production
([ADR 0014](../adr/0014-sign-in-is-rate-limited.md)). `db:sign-in` starts every
count over, so run it when a page says "Too many tries".

## Data

The seed is a fixed, fictional world (`scripts/seed/world.ts`).
`/tmp/seed-routes.txt` lists every seeded page and what it shows: read it
before looking for a page. Play pages 404 unless you sign in as a Scorer of
that Round, e.g. `admin`.

Never write rows with SQL. When a page needs data the seed lacks, add it to
`scripts/seed/world.ts` in the same change, then `pnpm db:reset`.
