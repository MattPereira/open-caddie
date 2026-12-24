---
status: accepted
date: 2026-11-09
---

# Player is the domain term; User is reserved for sign-in

Every person in Open Caddie is a Player, including people who have never signed in. "User" refers only to a Player's sign-in identity: the `user` table and Better Auth's `auth_account`, `auth_session` and `auth_verification` tables, plus session and magic-link code. Golf tables reference the person through `player_id`-style columns that point at the `user` table's id. The person lives in that table because sign-in needs a user row, not because the domain calls them a User.

## Considered Options

Renaming the `user` table, and its `userId` references in the account and session tables, to `player` was rejected under Auth.js because it needed custom adapter table mappings that fought Auth.js conventions. Better Auth maps table and column names by configuration (it already maps its tables to the `auth_*` names), so that reason no longer holds; the rename is a separate question, #785. Using User everywhere was rejected: Player Index, Playing Handicap and the Players UI already say Player, so code and screens would disagree permanently, and Players who never sign in would be "Users" who never use the app. A separate User concept for non-playing people (organizers, spectators) is not planned. If one ever appears, it gets its own term rather than widening User.

## Consequences

- A golf table holding a `player_id` that references `"user".id` is deliberate.
- Platform Admin is a trait of the Player even though it is stored on the `user` row.
- Code resolves the session to a Player in one place, `getSignedInPlayer`, exported from the `players` module's server entry `src/modules/players/server.ts` (`getCurrentPlayer` adds the stored row). Code past that boundary says Player and never reads `getSession()` or `session.user`; only the sign-in files do.

## Lint guard

`local/player-domain-term` (`lint-rules/player-domain-term.mjs`, an oxlint JS plugin) fails on any declared identifier or JSX prop with a "user" word in its name. Sign-in files and third-party shapes are exempt; `lint-rules/player-domain-term.test.ts` covers its allowances, and each inline disable states its own reason.
