# Card components: what there is, and a smaller set

Proposal for [#850](https://github.com/MattPereira/open-caddie/issues/850), read from `main` at `c25a67f` (2026-12-27), after [#849](https://github.com/MattPereira/open-caddie/issues/849) moved the files. It changes no component. Every step in the migration keeps each card looking as it does today; how a card should look is Matt's call.

**The Impeccable critique in [#840](https://github.com/MattPereira/open-caddie/issues/840) has not run yet.** On 2026-12-25 Matt decided this proposal should read its findings first. They don't exist yet, so this proposal covers structure only: which components there are and what each takes. If the critique drops a card or changes what it shows, the target below makes that a change to one mapper file, and the migration tickets can be reordered or dropped one at a time.

## Summary

- Most of the app's cards are **one shape**: a picture on the left, a title, one or two muted lines, and sometimes a value over a label on the right. `generic/media-card.tsx` already draws that frame, but three cards copy the same square-avatar block (and `ClubCard` a near copy for its logo), two copy the value-over-label block, and one (`FourBallTeamCard`) copies the whole shape by hand.
- **Fourteen empty states** are the same dashed `Card` with centred muted text, copied by hand in three small variants.
- Panels (Averages, Passkeys, a prior Handicap Round, the Round scores card) compose `ui/card` directly, as [CODING_STANDARDS.md](../../CODING_STANDARDS.md#build-on-shadcn-primitives) asks. They differ for a reason and stay as they are.
- **Recommendation:** make `MediaCard` own the three kinds of picture (photo, avatar, logo) and the value-over-label slot, add one `EmptyCard`, split the compact Player row out of `PlayerCard`, and fold `TournamentCard` into `EventCard`. The noun cards stay as thin files that turn a domain row into `MediaCard` props.
- The migration is nine tickets. Each keeps every card's look and can merge alone.

## Inventory

"Picture" is the left-hand media; "end" is whatever sits at the right edge. Every row card is a link, a button or plain, depending on whether the caller passes `href`, `onClick` or neither.

### Row cards built on `MediaCard`

`src/components/generic/media-card.tsx` (155 lines) wraps `ui/card` around a row: picture, then a column of title, children and badges, then an optional end slot. Its props are `imageUrl`, `imageAlt` and `fallbackIcon` (a 16:9 photo with an icon when there is no photo), _or_ `media` (any node); and `header`, `headerClassName`, `children`, `badges`, `endSlot`, `href`, `onClick`.

| Card             | File                                                | Renders on                                                               | Props                                                                                                                                               | Picture                                                      | Title                | Lines                                           | End                        |
| ---------------- | --------------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | -------------------- | ----------------------------------------------- | -------------------------- |
| `EventCard`      | `features/events/event-card.tsx`                    | `/matches`; `/tournaments` via `TournamentCard`                          | `event { date, title?, courseName, courseImgUrl, playerCount? }`, `href?`, `onClick?`                                                               | 16:9 Course photo, golf-hole fallback                        | title, or the Course | Course; date                                    | none                       |
| `TournamentCard` | `features/tournaments/tournament-card.tsx`          | `/tournaments`                                                           | `tournament { clubName, date, season?, courseName, courseImgUrl, playerCount? }`, `href?`, `onClick?`                                               | same as `EventCard` (it renders one, with `title: clubName`) | Club                 | Course; date                                    | none                       |
| `CourseCard`     | `features/courses/course-card.tsx`                  | `/courses`                                                               | `course { name, rating, slope, imgUrl, roundCount?, greenieCount? }`, `href?`, `onClick?`                                                           | 16:9 photo, golf-hole fallback                               | Course               | "4 rounds · 2 greenies"                         | none                       |
| `RoundCard`      | `app/(app)/players/[id]/_components/round-card.tsx` | a Player's profile                                                       | `round { date, courseName, courseImgUrl, totalStrokes, … }`, `href?`                                                                                | 16:9 photo, golf-hole fallback                               | Course               | "83 strokes · Dec 13, 2026"                     | none                       |
| `ClubCard`       | `app/(app)/clubs/_components/club-card.tsx`         | `/clubs`                                                                 | `club { handle, name, logo, membersCount?, tournamentsCount? }`, `href?`, `onClick?`                                                                | 1:1 logo, **no fallback** (an empty square)                  | Club                 | "14 members · 9 tournaments"                    | none                       |
| `PlayerCard`     | `features/players/player-card.tsx`                  | `/players`, a Club's Members, Scorecard Import's Player picker           | `player { …NamedPlayer, image, platformAdmin?, isGuest?, roundsCount?, greeniesCount? }`, `href?`, `onClick?`, `endSlot?`, `size?`                  | 1:1 avatar, initials fallback                                | name                 | "Admin · 9 rounds · 1 greenie"                  | caller's (a remove button) |
| `WinnerCard`     | `features/players/winner-card.tsx`                  | a Tournament's Winners, Skins, Match Play, `/records`, Course Records    | `playerName`, `initials`, `image`, `isGuest?`, `secondary?`, `primaryValue`, `primaryLabel?`, `primaryValueAdjusted?`, `primaryValueTone?`, `href?` | 1:1 avatar, initials fallback                                | name, `text-lg`      | secondary, Guest badge                          | value over label, toned    |
| `GreenieCard`    | `features/greenies/greenie-card.tsx`                | a Tournament's Greenies and Winners, a Round, `/records`, Course Records | `greenie { hole, feet, inches, firstName, lastName, username, image }`, `courseName?`, `details?`, `href?`                                          | 1:1 avatar, initials fallback                                | name, `text-lg`      | "Course · date" (a blank line holds the height) | distance over "Hole 5"     |

`MediaCard`'s `badges` prop has no caller. Nor do `onClick` on `ClubCard`, `CourseCard`, `EventCard` and `TournamentCard`, `TournamentCard`'s `season`, or `EventCard`'s `playerCount`, which callers pass and the card drops. Knip doesn't see unused props.

### Row cards built by hand

| Card                                         | File                                           | Renders on                                                                          | Props                    | Shape                                                                                                                                                                                                     |
| -------------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CompactPlayerCard` (`PlayerCard size="sm"`) | `features/players/player-card.tsx`             | Pairings board, Tournament Skins players, Add players sheet, Add Club Members sheet | as `PlayerCard`          | `ui/card`; a small round avatar, the name, Admin and Guest badges inline, the caller's end slot (drag handle, remove button). No meta line.                                                               |
| `FourBallTeamCard`                           | `features/match-play/four-ball-match-play.tsx` | a Four-Ball Match's Match tab                                                       | `MatchPlaySideCardProps` | `ui/card`; two square avatars side by side, "Team A", "9 holes won", value over label. `WinnerCard`'s shape with a different picture, its title and value `text-base` where `WinnerCard`'s are `text-lg`. |

### Panels: `ui/card` with a header and content

| Panel                      | File                                                            | Renders on                                            | Shape                                                                                                                      |
| -------------------------- | --------------------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `RoundScoresCard`          | `features/scores/round-scores-card.tsx`                         | a Round's scores below `lg`, home's Round in Progress | `Card size="sm"`: Player name link and the Strokes/Putts switch as the header, four `StatTile`s, two nine-hole score lines |
| Averages                   | `app/(app)/players/[id]/page.tsx`                               | a Player's profile                                    | `Card py-3`, title, three `StatTile`s                                                                                      |
| `PasskeysCard`             | `app/(app)/players/[id]/_components/passkeys-card.tsx`          | your own profile                                      | `Card py-3`, title, description, passkey list, Add button                                                                  |
| `PriorHandicapRoundCard`   | `app/(app)/rounds/[id]/page.tsx`                                | a Round's Handicap section                            | `Card size="sm"`: Course link, date, Used badge, four `StatTile`s                                                          |
| Remove member confirmation | `app/(app)/clubs/[handle]/_components/club-members-browser.tsx` | a Club's Members, after Remove                        | `Card py-0`, question, error, Cancel and Hold to remove                                                                    |
| `PointRulesSummary`        | `app/(app)/clubs/[handle]/_components/point-rules-summary.tsx`  | a Club's Standings                                    | `Card py-0` around a collapsible of four rule boxes                                                                        |
| Complete your profile      | `app/(app)/onboarding/page.tsx`                                 | `/onboarding`                                         | `Card max-w-md`, title, form                                                                                               |

### Empty states

Fourteen copies of `<Card className="border-dashed"><CardContent className="py-10 text-center">…`:

- **Text only:** `clubs-browser` (twice), `club-members-browser`, `rounds-tab-content`, `skins-content`, `match-play-tab-content`, `rounds/[id]/page` (Greenies).
- **Icon in a muted circle, then text:** `tournaments-browser`, `matches-browser`, `courses-browser`, `players-browser`, `player-rounds-browser`, `records-browser`.
- **Icon, text and a button:** `generic/image-upload-field`.

Sheets and dialogs have a fourth, lighter variant, a dashed `<p>` with no card (`add-players-sheet`, `add-club-members-sheet`, `scorecard-upload-form`, `match-sheet`, `match-scoreboard-dialog`). It isn't a card and stays out of this proposal.

### Home's cards

| Card                    | File                                  | Shape                                                                                                                                                                                                             |
| ----------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `HomeCard`              | `app/(app)/_components/home-card.tsx` | a bordered stack: a hero link (a `CourseHero`, or the Standings head), rows below it (`RankedRows`, or faces and a line), an optional action. Used by the Tournament or Match headline and the Standings section. |
| `NothingToLeadWithCard` | `app/(app)/_components/headline.tsx`  | hand-drawn card, heading, line, Create Match button                                                                                                                                                               |
| `OfferRow`              | `generic/offer-row.tsx`               | icon, line, action: the passkey offer and the install banner. Neither shows on the seed (local dev skips the passkey prompt, and the install banner needs an installable browser), so it has no screenshot.       |

`headline.tsx` also declares its own function named `EventCard`, a different thing from `features/events/event-card.tsx`.

### Not cards

These look boxed but group something else, so the proposal leaves them alone: `StatTile` (a value inside a card), `TeeEditCard` (a bordered group of three form fields), a Pairing on the Pairings board (a drop zone), `StandingsMobileRow` (a row in a bordered list), `PointRulesSummary`'s rule boxes, and the bordered form sections in `course-import-review` and `point-rules-fields`.

## Screenshots

From the seed at `c25a67f`, light theme, signed in as Pat Admin (home as Panther Woods, and as Casey Divot for `NothingToLeadWithCard`). Phone is 390×844, desktop 1280×800.

| Card                                                                | Phone                                                                                                              | Desktop                                                                                                                |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `TournamentCard` (`/tournaments`)                                   | <img src="card-components/tournament-card-phone.webp" width="195" alt="Tournament cards, phone">                   | <img src="card-components/tournament-card-desktop.webp" width="400" alt="Tournament cards, desktop">                   |
| `EventCard` (`/matches`)                                            | <img src="card-components/event-card-phone.webp" width="195" alt="Event cards, phone">                             | <img src="card-components/event-card-desktop.webp" width="400" alt="Event cards, desktop">                             |
| `CourseCard` (`/courses`)                                           | <img src="card-components/course-card-phone.webp" width="195" alt="Course cards, phone">                           | <img src="card-components/course-card-desktop.webp" width="400" alt="Course cards, desktop">                           |
| `ClubCard` (`/clubs`)                                               | <img src="card-components/club-card-phone.webp" width="195" alt="Club cards, phone">                               | <img src="card-components/club-card-desktop.webp" width="400" alt="Club cards, desktop">                               |
| `PlayerCard` (`/players`)                                           | <img src="card-components/player-card-phone.webp" width="195" alt="Player cards, phone">                           | <img src="card-components/player-card-desktop.webp" width="400" alt="Player cards, desktop">                           |
| `PlayerCard` with a remove button (a Club's Members)                | <img src="card-components/club-members-phone.webp" width="195" alt="Club members, phone">                          | <img src="card-components/club-members-desktop.webp" width="400" alt="Club members, desktop">                          |
| `RoundCard` and Averages (a Player's profile)                       | <img src="card-components/round-card-phone.webp" width="195" alt="Round cards and Averages, phone">                | <img src="card-components/round-card-desktop.webp" width="400" alt="Round cards and Averages, desktop">                |
| `WinnerCard` (a Tournament's Winners)                               | <img src="card-components/winner-card-phone.webp" width="195" alt="Winner cards, phone">                           | <img src="card-components/winner-card-desktop.webp" width="400" alt="Winner cards, desktop">                           |
| `WinnerCard` in Match Play (`/matches/1`)                           | <img src="card-components/match-winner-phone.webp" width="195" alt="Match Play winner cards, phone">               | <img src="card-components/match-winner-desktop.webp" width="400" alt="Match Play winner cards, desktop">               |
| `WinnerCard` on `/records`                                          | <img src="card-components/records-phone.webp" width="195" alt="Records, phone">                                    | <img src="card-components/records-desktop.webp" width="400" alt="Records, desktop">                                    |
| `GreenieCard` (a Tournament's Greenies)                             | <img src="card-components/greenie-card-phone.webp" width="195" alt="Greenie cards, phone">                         | <img src="card-components/greenie-card-desktop.webp" width="400" alt="Greenie cards, desktop">                         |
| `FourBallTeamCard` (`/matches/4`)                                   | <img src="card-components/four-ball-phone.webp" width="195" alt="Four-Ball team cards, phone">                     | <img src="card-components/four-ball-desktop.webp" width="400" alt="Four-Ball team cards, desktop">                     |
| `CompactPlayerCard` (Pairings board, `/tournaments/9/edit`)         | <img src="card-components/pairing-phone.webp" width="195" alt="Compact player cards on the Pairings board, phone"> | <img src="card-components/pairing-desktop.webp" width="400" alt="Compact player cards on the Pairings board, desktop"> |
| `RoundScoresCard` (a Tournament's Rounds; a table from `lg`)        | <img src="card-components/round-scores-card-phone.webp" width="195" alt="Round scores cards, phone">               | <img src="card-components/round-scores-card-desktop.webp" width="400" alt="Round scores table, desktop">               |
| `PriorHandicapRoundCard` and a text-only empty state (`/rounds/66`) | <img src="card-components/prior-handicap-phone.webp" width="195" alt="Prior handicap round cards, phone">          | <img src="card-components/prior-handicap-desktop.webp" width="400" alt="Prior handicap round cards, desktop">          |
| `PasskeysCard`, Averages and an icon empty state (your own profile) | <img src="card-components/passkeys-phone.webp" width="195" alt="Passkeys card, phone">                             | <img src="card-components/passkeys-desktop.webp" width="400" alt="Passkeys card, desktop">                             |
| Icon empty state (a Player with no Rounds)                          | <img src="card-components/empty-state-phone.webp" width="195" alt="Empty state, phone">                            | <img src="card-components/empty-state-desktop.webp" width="400" alt="Empty state, desktop">                            |
| `PointRulesSummary` and Standings rows (a Club)                     | <img src="card-components/standings-row-phone.webp" width="195" alt="Point rules and standings, phone">            | <img src="card-components/standings-row-desktop.webp" width="400" alt="Point rules and standings, desktop">            |
| `HomeCard`, Tournament headline, with `RoundScoresCard` above it    | <img src="card-components/home-event-phone.webp" width="195" alt="Home event card, phone">                         | <img src="card-components/home-event-desktop.webp" width="400" alt="Home event card, desktop">                         |
| `HomeCard`, Standings                                               | <img src="card-components/home-standings-phone.webp" width="195" alt="Home standings card, phone">                 | <img src="card-components/home-standings-desktop.webp" width="400" alt="Home standings card, desktop">                 |
| Remove member confirmation (a Club's Members, after Remove)         | <img src="card-components/remove-member-phone.webp" width="195" alt="Remove member confirmation, phone">           | <img src="card-components/remove-member-desktop.webp" width="400" alt="Remove member confirmation, desktop">           |
| `NothingToLeadWithCard` (home, as Casey Divot)                      | <img src="card-components/nothing-to-lead-phone.webp" width="195" alt="Nothing to lead with card, phone">          | <img src="card-components/nothing-to-lead-desktop.webp" width="400" alt="Nothing to lead with card, desktop">          |
| Complete your profile (`/onboarding`)                               | <img src="card-components/onboarding-phone.webp" width="195" alt="Onboarding card, phone">                         | <img src="card-components/onboarding-desktop.webp" width="400" alt="Onboarding card, desktop">                         |
| `TeeEditCard`, not a card (a Course's edit page)                    | <img src="card-components/tee-edit-phone.webp" width="195" alt="Tee edit card, phone">                             | <img src="card-components/tee-edit-desktop.webp" width="400" alt="Tee edit card, desktop">                             |

## Same shape, or different for a reason?

**Same shape, different data.** These differ only in which picture they show and what their lines say:

- `EventCard`, `TournamentCard`, `CourseCard`, `RoundCard`: a Course photo, a title, lines. `TournamentCard` is `EventCard` with the Club as its title.
- `PlayerCard`, `ClubCard`: a square picture, a title, one stats line.
- `WinnerCard`, `GreenieCard`, `FourBallTeamCard`: a square picture, a name, a line, a value over a label. `GreenieCard` is a `WinnerCard` whose value is a distance and whose label is the hole.
- The fourteen empty states.

**Different without a reason**, which keeping today's look preserves and Matt may want to settle:

- `WinnerCard` sets its value in tabular figures and `GreenieCard` doesn't, though DESIGN.md's Lined-Up Numbers Rule asks for tabular figures in any column of numbers, and stacked Greenie cards make one.
- `FourBallTeamCard`'s title and value are `text-base`; `WinnerCard`'s are `text-lg`.
- A `ClubCard` with no logo shows an empty square; home's Standings head shows the Clubs icon.
- Averages and Passkeys set `py-3` and `px-3` by hand on a default `Card`. `size="sm"` gives the same padding, but its gap is 12px against their 8px.
- Two empty-state variants (text only, icon in a circle) answer the same "nothing here yet", and `matches-browser`'s icon is 24px where the other five are 20px.

**Different for a reason:**

- `CompactPlayerCard` sits in pickers and drag lists where many rows share a sheet, so it has no meta line and puts its badges inline. It is a different component that `PlayerCard`'s `size` prop switches to.
- The panels hold controls, forms or tiles, not one row about one thing. `ui/card` already serves them.
- `HomeCard` leads with a full-width hero and stacks ranked rows under it: a section summary, not a row in a list.

## Recommended target

| Component                          | Folder                                               | Takes                                                                                                                                                                                                                                                 | Replaces                                                                                                      |
| ---------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `Card` and its parts               | `ui`                                                 | as shadcn generates it                                                                                                                                                                                                                                | unchanged; panels keep composing it                                                                           |
| `MediaCard`                        | `generic`                                            | `media`: `{ photo, alt, fallbackIcon }`, `{ avatar, alt, initials }`, `{ logo, alt, fallbackIcon? }`, or a node; `title`, `titleSize?: "default" \| "lg"`, `children` (the lines), `stat?: { value, label?, tone? }`, `endSlot?`, `href?`, `onClick?` | today's `MediaCard`, the four copies of the square-avatar block, the two copies of the value-over-label block |
| `EmptyCard`                        | `generic`                                            | `children` (the message), `icon?`, `action?`                                                                                                                                                                                                          | the fourteen hand-copied empty states                                                                         |
| `StatTile`, `CardGrid`, `OfferRow` | `generic`                                            | unchanged                                                                                                                                                                                                                                             | —                                                                                                             |
| `EventCard`                        | `features/events`                                    | `event { date, title?, courseName, courseImgUrl }`, `href?`                                                                                                                                                                                           | `EventCard` and `TournamentCard`                                                                              |
| `CourseCard`                       | `features/courses`                                   | `course`, `href?`                                                                                                                                                                                                                                     | unchanged, on the new props                                                                                   |
| `PlayerCard`                       | `features/players`                                   | `player`, `href?`, `onClick?`, `endSlot?`                                                                                                                                                                                                             | `PlayerCard`'s default size                                                                                   |
| `CompactPlayerCard`                | `features/players` (exported from `player-card.tsx`) | `player`, `href?`, `onClick?`, `endSlot?`                                                                                                                                                                                                             | `PlayerCard size="sm"`                                                                                        |
| `WinnerCard`                       | `features/players`                                   | as today                                                                                                                                                                                                                                              | unchanged, on `MediaCard`'s `avatar` and `stat`                                                               |
| `GreenieCard`                      | `features/greenies`                                  | as today                                                                                                                                                                                                                                              | unchanged, on `MediaCard`'s `avatar` and `stat`                                                               |
| `FourBallTeamCard`                 | `features/match-play`                                | as today                                                                                                                                                                                                                                              | moves onto `MediaCard` with its avatar pair as `media`                                                        |
| `ClubCard`, `RoundCard`            | their routes' `_components`                          | as today                                                                                                                                                                                                                                              | unchanged, on `logo` and `photo`                                                                              |
| `HomeCard`                         | `app/(app)/_components`                              | unchanged                                                                                                                                                                                                                                             | —                                                                                                             |

What that buys:

- **`MediaCard` is deeper.** The picture kinds and the value-over-label slot live in one file, so a change to how an avatar or a stat looks is one edit, and the critique can restyle every row card from there. A noun card shrinks to the part only it knows: which picture, which title, which lines.
- **The noun cards stay.** They are where the domain wording lives ("1 round", "Course to be announced", "12' 6\"", Guest), they are what the existing tests render, and they keep callers in routes from mapping rows to presentation by hand.
- **One `EmptyCard`** replaces fourteen copies, and the critique gets one place to decide what an empty state says and shows.
- **`PlayerCard` stops being two components behind a `size` prop.**
- **Row-card shapes drop from three (`MediaCard`, `CompactPlayerCard`, `FourBallTeamCard`) to two.** The file count stays at nine: `TournamentCard` goes and `EmptyCard` comes, and `CompactPlayerCard` stays an export of `player-card.tsx`. The gain is in how much each file knows, not in how many there are.

### The alternative, and why it lost

**Delete the noun cards and have callers render `MediaCard` directly**, with a `toMediaCardProps(row)` per noun beside its module. The card set would shrink to `MediaCard`, `EmptyCard` and the compact row.

It lost because the mapping would move into the callers. `PlayerCard` has nine call sites and `WinnerCard` six: each would import a generic component and a mapper and join them, which is today's noun card written out at every site. The domain wording would sit in a `.ts` mapper that tests can call, but nothing would stop a caller from building `MediaCard` props by hand and drifting. And modules hold pure logic and data, not components ([src/modules/README.md](../../src/modules/README.md)), so a mapper couldn't return the avatar or Guest badge it needs.

A second alternative, **one `EntityCard` in `features` that switches on `kind: "course" | "player" | …`**, lost sooner: one union of every noun's props, one file every card change touches, and the subject folders [src/components/README.md](../../src/components/README.md) sets up would collapse into one.

## Migration

Each ticket keeps every card looking as it does at `c25a67f`, ships with a test, and can merge alone. The order only matters where a ticket says "after".

1. **Drop the card props nobody passes.** Remove `MediaCard`'s `badges`, `onClick` from `ClubCard`, `CourseCard`, `EventCard` and `TournamentCard`, `TournamentCard`'s `season`, and `EventCard`'s `playerCount` (and stop callers passing it). Rename `headline.tsx`'s local `EventCard` to `HomeEventCard`.
2. **Add `EmptyCard` and move the list pages onto it**: the icon variant in `tournaments-browser`, `matches-browser`, `courses-browser`, `players-browser`, `player-rounds-browser` and `records-browser`.
3. **Move the remaining empty states onto `EmptyCard`**, after 2: the text-only ones and `image-upload-field`'s.
4. **Fold `TournamentCard` into `EventCard`.** `tournaments-browser` passes `title: tournament.clubName`; delete `tournament-card.tsx`.
5. **Split `CompactPlayerCard` out of `PlayerCard`.** The five `size="sm"` call sites switch to it, and `PlayerCard` loses `size`.
6. **Give `MediaCard` an `avatar` picture and move `PlayerCard` onto it**, after 1.
7. **Give `MediaCard` a `stat` end and move `WinnerCard` and `GreenieCard` onto it**, after 6. `GreenieCard` keeps its non-tabular value until Matt says otherwise.
8. **Give `MediaCard` a `logo` picture and move `ClubCard` onto it**, keeping the empty square when there is no logo, after 6.
9. **Move `FourBallTeamCard` onto `MediaCard`**, its avatar pair as `media` and `stat` at `text-base`, after 7. If Matt settles the size difference first, drop the size option.

## Found along the way

These are look or behaviour questions, so they belong to the critique or their own issues, not to this migration:

- On `/records` at phone width, a `WinnerCard` whose label is a long Course name squeezes the name to nothing and overlaps the date and the Course (see the `/records` screenshot). `records-browser` passes the Course as `primaryLabel`, which was meant for a short word like "Net".
- `ClubCard` has no fallback for a Club without a logo.
- `WinnerCard`'s `primaryValueAdjusted` and `primaryValueTone: "losing"` both paint the value red, one at normal weight and one at medium.
