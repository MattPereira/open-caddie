---
status: accepted
date: 2026-12-16
---

# Every page requires sign-in

A signed-out request to any page or preview image redirects to `/login`, which is also the welcome page, then returns to the requested page after sign-in. `src/proxy.ts` makes the check from the session's signed cookies, so a signed-out request reads no Postgres. Anything not on its list of open paths needs a session, so a new page is closed by default and a new file in `public/` must be added to the list.

Neon's free plan allows 100 CU-hours a month, any request that reads Postgres wakes the compute for at least 5 minutes, and by 2026-12-16 crawlers and scrapers were keeping production awake 20 or more hours a day.

## Considered options

- **Public pages, with crawlers kept out by config.** We did this (ADR 0005, now deleted, then ADR 0009) so shared links opened without an account, and dropped it. `robots.txt` only stops bots that honor it, and the Vercel Firewall rule both ADRs relied on to block AI bots wasn't on until 2026-12-16, when Bot Protection was set to challenge and AI Bots to deny.
- **Separate welcome page at `/`.** Rejected: one more page to build, and one more click to reach the sign-in form.
- **Anonymous cache for home, Matches and Tournaments.** Rejected: it keeps shared links open, but scrapers walk hundreds of detail pages and the first visit to each still reads Postgres. It also adds clearing rules and refills after every write.
- **Cache Components.** Rejected: about 33 files change before anything is cached, and its remote cache starts empty after each deployment.
- **Firewall alone.** Rejected: it depends on spotting scrapers that pose as browsers.
- **Neon's paid plan.** Still the fallback if the quota runs out first.

## Consequences

- People without an account can't open shared links, and those links preview as `/login` with the site-wide image.
- The proxy is an extra layer. Pages and Server Actions keep their own permission checks.
- Server Action calls pass the proxy, because a redirect would replace the action's "You must be signed in." with a generic failure when a session expires mid-Round. `authedAction` refuses them from the cookie cache, so they read no Postgres either. An action that skips it must make its own check before reading.
- Signed-out sign-in attempts still read Postgres, to look up the Player and to count tries ([ADR 0014](0014-sign-in-is-rate-limited.md)).
- Because every visit needs a session, one lasts 400 days (the longest Chrome keeps a cookie) and the proxy extends it once a day while a Player uses the app. Sessions are stored in Postgres, and Better Auth caches each one in a signed cookie for 5 minutes. The proxy decides from the session cookie and that cache: a request with no session cookie, or one whose signature fails, is signed out before any Postgres read, and a signed-in one reads Postgres only when its cache has run out, at most once every 5 minutes. So a lost or shared device's session can be ended remotely by deleting its row, and it stops working within 5 minutes.
- A page still loading while a Player signs out can deliver its renewed cookie cache afterwards, and the proxy would trust it for up to 5 minutes, though the session is gone from Postgres. So signing out leaves a `signed-out` cookie, `src/lib/auth/session.ts` treats any request that carries it as signed out before reading the session, and signing in removes it.
