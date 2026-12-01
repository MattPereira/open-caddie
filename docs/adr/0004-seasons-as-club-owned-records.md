---
status: accepted
date: 2026-07-24
---

# Model Seasons as Club-owned records

Every Tournament references a Season record owned by a Club, instead of carrying its own season number. A Season has a permanent Club-relative number, and a Club's Current Season is simply its highest-numbered one. This supports empty Seasons and makes a Tournament's Club derivable through its Season, without calendar boundaries.

## Considered Options

- **A `club_id` and season number on each Tournament.** Simpler, but it cannot represent an empty Season or enforce its lifecycle without duplicating the Club/Season relationship.
- **Date-derived Seasons.** Rejected: the Club's September boundary would add configuration and date-entry constraints without improving how Tournaments are created.
- **Storing which Season is current**, so a Club could point it back at a lower-numbered Season. Rejected: Past Seasons stay editable and may receive Tournaments, so there is no need to repoint. Stored currency would duplicate what the highest number already says and need its own constraint to stay single.

## Consequences

No Season deletion is offered. This is a product decision, not a schema constraint: deleting a Club's highest-numbered Season is the one operation that would move its Current Season backwards, so reintroducing deletion means revisiting this ADR.
