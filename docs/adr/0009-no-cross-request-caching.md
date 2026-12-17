---
status: accepted, superseded by ADR-0013 where it covers anonymous traffic
date: 2026-12-02
---

# No cross-request caching; server actions refresh the page

Every page reads Postgres on each request; nothing is cached across requests. A server action calls `refresh()` once after its write so the page the user is on re-renders, and modules never invalidate anything or name routes. This replaces ADR 0005's tag-invalidated home cache and the `revalidatePath` calls in module writes: every page was already `force-dynamic`, so those calls only re-rendered the current page while making modules know app routes, and the one cache (`getHomeEvents`) protected only the home page — not the OG image routes that were the likely cause of Neon wakes.

Anonymous traffic is still kept off Postgres where it's cheap to do so, by config rather than code: `robots.txt` disallows detail pages and the Vercel Firewall blocks known AI bots. The home page and OG images stay crawlable and read Postgres.

## Considered options

- **Next 16 Cache Components** (`cacheComponents`, `"use cache"` + `cacheTag`, writes call `updateTag`) is the best-practice way to serve anonymous traffic without waking Neon, but needs every `force-dynamic` page and cookie-reading layout restructured. Deferred until the cost is justified.
- **Keep `unstable_cache` for the home page** was rejected: legacy in Next 16, and it didn't cover the traffic that wakes Neon.
- **OG images without DB reads** (static image, or details passed in the URL) was rejected for now to keep detailed link previews.

## Consequences

Any anonymous hit on the home page or an OG image can wake the Neon compute. If the free-tier quota is hit again, revisit with Cache Components and/or DB-free OG images.
