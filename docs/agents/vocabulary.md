# Agent vocabulary

How we talk about agents and their work. Golf terms live in `GLOSSARY.md`; board terms in [project-board.md](project-board.md#board-terms).

Agent terms not defined here or in the skill that uses them mean what the [Dictionary of AI Coding](https://github.com/mattpocock/dictionary-of-ai-coding/tree/main/dictionary) says. Quoted definitions are the dictionary's own, and its "user" is the human; when a quote and its entry differ, the entry wins.

- **[HITL](https://github.com/mattpocock/dictionary-of-ai-coding/blob/main/dictionary/Human-in-the-loop.md)** (human-in-the-loop): "A working pattern where one or more humans pair with the agent during a session — reviewing, redirecting, or collaborating in real time."
- **[AFK](https://github.com/mattpocock/dictionary-of-ai-coding/blob/main/dictionary/AFK.md)**: "A working pattern where the user kicks off a session and leaves the agent to run unattended (away from keyboard)."
- **[Factory](https://github.com/mattpocock/dictionary-of-ai-coding/blob/main/dictionary/Software%20factory.md)**: "A system of work where triggers, not humans, start agent sessions, so more work runs AFK and HITL time is saved for what needs it." Every Lane is part of it; no Lane is the factory on its own.
- **Lane**: how a card's next session runs: **HITL**, **Local AFK** (on the human's machine) or **Remote AFK** (in GitHub Actions).
- **Remote Agent Run**: one run of an agent workflow in GitHub Actions. It can hold several sessions.
- **[Ticket](https://github.com/mattpocock/dictionary-of-ai-coding/blob/main/dictionary/Ticket.md)**: "A handoff artifact scoping one session of work. Stands alone or hangs off a spec. Can block or be blocked by sibling tickets." Ours are GitHub issues, but an issue is a ticket only once it's scoped to one session: a spec, a wayfinder map, an XL issue or a raw bug report isn't one.
- **Orca worker**: a worker started with `worker-start`, which Orca tracks until it reports `worker_done`. Here, each one builds one ticket in its own worktree on the human's machine. A Chief of Staff's in-session subagent also works in Local AFK but is not an Orca worker.
