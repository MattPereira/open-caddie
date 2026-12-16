# AI vocabulary

Use these terms for agents and how they work. For any other agent term, use the meaning in the skill you're running, then the [Dictionary of AI Coding](https://github.com/mattpocock/dictionary-of-ai-coding/tree/main/dictionary)'s. A linked term is the dictionary's, with what it means in this repo added.

Golf terms are in `GLOSSARY.md`; board terms are in [project-board.md](project-board.md#board-terms).

## How work runs

- **[HITL](https://github.com/mattpocock/dictionary-of-ai-coding/blob/main/dictionary/Human-in-the-loop.md)** (human-in-the-loop): one or more humans work with the agent during the session, reviewing, redirecting or collaborating in real time.
- **[AFK](https://github.com/mattpocock/dictionary-of-ai-coding/blob/main/dictionary/AFK.md)** (away from keyboard): the human starts a session and leaves the agent to run unattended.
- **Lane**: how a card's next session runs: **HITL**, **Local AFK** (on the human's machine) or **Remote AFK** (in GitHub Actions).
- **[Factory](https://github.com/mattpocock/dictionary-of-ai-coding/blob/main/dictionary/Software%20factory.md)**: the system of work where triggers, not humans, start sessions, so that more work runs AFK and HITL time goes to what needs it. It spans all three Lanes; no Lane is the factory on its own.

## Units of work

- **[Ticket](https://github.com/mattpocock/dictionary-of-ai-coding/blob/main/dictionary/Ticket.md)**: a GitHub issue scoped to one session. It stands alone or hangs off a spec, and can block or be blocked by sibling tickets. A spec, a wayfinder map, an XL issue or a raw bug report is an issue but not a ticket.
- **Remote Agent Run**: one run of an agent workflow in GitHub Actions. It can hold several sessions.
- **Orca worker**: an agent started with `worker-start`, which Orca tracks until it reports `worker_done`. Each one builds one ticket in its own worktree, in Local AFK. A subagent inside the Chief of Staff's session also works in Local AFK but is not an Orca worker.
