# Wiki location

On 2026-12-11, Matt decided the chief of staff's wiki lives at `docs/wiki/`, committed to the repo, and not inside `docs/factory/wiki/`. His reason: most of what it records won't be about the factory.

The same day, he chose a flat layout, with categories only in [index.md](index.md), to start lean. Folders were proposed (decisions, preferences, subsystems, session retros) and deferred until the wiki outgrows a flat list.

The factory wiki keeps CI Retros and Findings. `pull.ts --not-retroed` reads the `runs:` front matter of the pages in `docs/factory/wiki/retros/`, so pages from this wiki must not go there. This wiki links to Findings and ADRs and doesn't copy them.
