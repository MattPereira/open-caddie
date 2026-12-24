---
status: accepted
date: 2026-12-24
---

# Sign-in is rate-limited by IP address, in Postgres

Better Auth's rate limit is on, counted in `auth_rate_limit` so that every Vercel instance shares the counts. Each sign-in email carries a 6-digit code with 3 wrong tries, and without a limit anyone could ask for email after email: fresh tries each time, a flooded inbox and spent Resend quota.

| Endpoint                                    | Limit per IP address                                                                                                        |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `/sign-in/magic-link` (sends the email)     | 5 in 15 minutes                                                                                                             |
| `/sign-in/email-otp` (checks a code)        | 10 in 10 minutes                                                                                                            |
| `/magic-link/verify` (checks a link)        | 10 in 10 minutes                                                                                                            |
| `/one-tap/callback` (checks a Google token) | 10 in 10 minutes                                                                                                            |
| `/get-session`                              | none: it checks no secret, and signed out it must answer without Postgres ([ADR 0013](0013-every-page-requires-sign-in.md)) |
| every other endpoint, over HTTP             | Better Auth's defaults: 3 in 10 seconds under `/sign-in`, 100 in 10 seconds elsewhere                                       |

The defaults are enough for the rest. A passkey sign-in needs a signature over a one-time challenge, so there is nothing to guess and no email to send, and `/admin/impersonate-user` refuses everyone but a Platform Admin.

A Google One Tap sign-in can't be guessed either, since Google signs its token. It has a limit because Better Auth fetches Google's keys on every try, so without one anyone could make the server send request after request to Google.

Better Auth counts only HTTP requests to `/api/auth/`. The login form's Server Actions call `auth.api`, which skips that, so `limitServerCall` in `src/lib/auth/rate-limit.ts` counts those calls in the same rows, under the same `<ip>|<path>` key. The form and the endpoint share one allowance.

The address is `x-forwarded-for`, Better Auth's default, which [Vercel overwrites](https://vercel.com/docs/headers/request-headers) with the client's own to prevent spoofing. No `trustedProxies` are set, so Better Auth accepts the header only when it holds a single address. IPv6 addresses count by their /64.

## Considered options

- **Memory storage.** Rejected: each Vercel instance would keep its own counts.
- **A limit per email address.** Possible only in our own hook, since Better Auth's key is always the IP address and path. Not built: it would let anyone use up a Player's allowance and keep them from signing in by email. So a flood of one inbox from many addresses is not stopped.
- **A setting that turns the limit off for tests.** Rejected: it could be set in production. Instead each integration-test browser has its own address, and `pnpm db:sign-in`, which refuses any database that isn't local, starts every count over. E2E signs in through it too.

## Consequences

- The window restarts with each allowed try, so a limited browser waits the full window after its last allowed one. Refused tries don't extend the wait.
- People behind one address, such as a clubhouse's Wi-Fi or a mobile carrier, share an allowance. Sessions last 400 days, so few sign in at once; raise the numbers if a club event runs into them.
- If Vercel ever sits behind another proxy, `x-forwarded-for` becomes that proxy's address and everyone shares one allowance. Change `advanced.ipAddress` in the same change.
- Every counted HTTP request to `/api/auth/` writes to Postgres.
- `limitServerCall` tells an HTTP request from an `auth.api` call by better-call's private `_flag`, so an upgrade of Better Auth could break it. The integration tests that count the form and the endpoint together fail if it does.
