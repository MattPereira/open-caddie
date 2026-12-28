---
status: accepted
date: 2026-07-10
---

# Server-owned Course Scorecard Imports

Course Scorecard Imports are persisted, resumable server-side workflows behind one deep module. Clean imports publish automatically, while unsafe imports pause for explicit input from the Player who started the import or a Platform Admin. New- and existing-course changes publish atomically, and existing-course imports preserve historical hole data and referenced tee identities.

## Considered options

- Client-owned drafts were rejected because workflow rules and recovery leak into forms.
- Progressive writes were rejected because existing courses can become partially updated.
- Stateless retries were rejected because missing metadata and review decisions must survive refreshes.

## Consequences

This concentrates policy and tests at one interface and prevents partial publication. It requires persisted import state, staged-image ownership, concurrency checks, expiry cleanup, and more server-side implementation.
