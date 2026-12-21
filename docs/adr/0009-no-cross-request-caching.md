---
status: accepted
date: 2026-12-02
---

# No cross-request caching; server actions refresh the page

Every page reads Postgres on each request; nothing is cached across requests. A server action calls `refresh()` once after its write so the page the user is on re-renders, and modules never invalidate anything or name routes. This replaces a tag-invalidated home cache and the `revalidatePath` calls in module writes: every page was already `force-dynamic`, so those calls only re-rendered the current page while making modules know app routes, and the one cache (`getHomeEvents`) protected only the home page — not the OG image routes that were the likely cause of Neon wakes.

Anonymous traffic is kept off Postgres by requiring sign-in ([ADR 0013](0013-every-page-requires-sign-in.md)), not by a cache. The one exception is `GET /api/stats`, a signed-out endpoint returning only the Player count, which the CDN caches for a day.

## Considered options

- **Next 16 Cache Components** (`cacheComponents`, `"use cache"` + `cacheTag`, writes call `updateTag`) needs every `force-dynamic` page and cookie-reading layout restructured. Deferred until the cost is justified.
- **Keep `unstable_cache` for the home page** was rejected: legacy in Next 16, and it didn't cover the traffic that wakes Neon.
