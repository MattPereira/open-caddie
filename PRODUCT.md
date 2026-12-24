# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary: the Scorer on the course.** A recreational golfer mid-round, phone in hand between shots, entering per-hole strokes, putts and Greenies for their Pairing or Match. Afterward they check the Tournament Leaderboard, Standings, Course Records and their Player Index.
- **Secondary: Club organizers (Platform Admins).** They set up Seasons, Point Rules, Tournaments, Pairings, Courses and Scorecard Imports, and they also do this mainly from a phone.

The product is mobile-first and also supports desktop.

## Product Purpose

Open Caddie records golf Courses, Rounds, Matches, Tournaments and Club Standings in one place, so a club group can run its whole season without spreadsheets. Success means scores go in quickly and correctly on the course, and the Standings, handicaps and records that follow from them can be trusted.

## Positioning

- **Scorecard photo import.** A model parses a photographed scorecard into a Course's tees and holes, or into a Round's per-hole scores. An eval harness measures model choice.
- **Derived standings.** Standings are rebuilt from the underlying Rounds, never stored, so correcting a score months later reorders the table.
- **Per-club Point Rules.** Each Club sets what each result is worth in Standings points.
- **One record for everything.** USGA-style handicaps, match formats (Singles, Three-Ball, Four-Ball), Tournament Skins and all-time Course Records all come from the same Rounds.

## Operating Context

- Scoring happens outdoors during play, one-handed, in short bursts between shots.
- Round setup and imports use phone photos of paper scorecards.
- Seasons are numbered, Club-owned collections of Tournaments with no calendar meaning.
- Matches are casual and standalone, with no Club or Season.
- Domain vocabulary is defined in `GLOSSARY.md`. Use its terms: Player rather than user, Greenie rather than closie, and so on.

## Capabilities and Constraints

- Free and open source hobby project.
- In production for one club. The code is multi-club so another group could adopt it.
- Stack: Next.js App Router, React, Tailwind v4, shadcn/ui on Radix, Motion, and Postgres (Neon) via Drizzle. Better Auth with Google and email sign-in. AI SDK via AI Gateway. Hosted on Vercel.
- Every page requires sign-in, so browsing signed out can't wake the database (ADR 0013).
- Installable PWA (`src/app/manifest.ts`).

## Brand Commitments

- Name: **Open Caddie**.
- The wordmark uses the brand script font Damion (`src/app/fonts.ts`, `--font-brand`), as seen in the README hero image.
- Brand icon: `src/app/brand-icon.tsx`.

## Evidence on Hand

- One real club: **Contra Costa Golf Club**, with 36 users.
- Product screenshots are in `public/screenshots/`.
- There are no testimonials, press or other clubs. Do not fabricate them.

## Product Principles

1. **The course comes first.** Entering a score mid-round on a phone must be fast, legible and hard to get wrong.
2. **Admin work happens on mobile too.** Setup flows can't assume a desk or a big screen.
3. **Rounds are the source of truth.** Everything else (Standings, handicaps, records) is derived from them and stays correctable.
4. **Use golf's own language precisely.** Follow `GLOSSARY.md`, and keep USGA-style rules faithful.
5. **Built for a real group, open to others.** Serve the club using it today without hard-coding that club in.
