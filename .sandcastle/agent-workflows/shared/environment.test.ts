import { describe, expect, it } from "vitest";
import { environmentPrompt } from "./environment";

const LINKED_ISSUES =
  "`gh` has no token here, for you or your subagents. The issues and PRs your ticket or spec names, and its parent, are in /tmp/linked-issues.md: context only, not work to build. If something you need isn't there, say so in your output.";
const WAITING =
  "Wait on work with a call that blocks until it's done, never a fixed `sleep`. Run `pnpm check` and `pnpm test:mutation` in the foreground with a long Bash timeout (up to 600000 ms). Run a subagent with `run_in_background: false` when your next step needs its result. To wait on a background command, run a foreground loop with a deadline, `timeout <seconds> bash -c 'until <done>; do sleep 5; done'`, and if it hits the deadline, read the log before deciding whether to wait again.";

describe("environmentPrompt", () => {
  it.each(["dev", "build"] as const)(
    "tells a %s role gh has no token and where the linked issues are",
    (serverMode) => {
      expect(environmentPrompt({ serverMode, bugReports: [] })).toContain(
        LINKED_ISSUES,
      );
    },
  );

  it.each(["dev", "build"] as const)(
    "tells a %s role to wait on work with a blocking call, never a fixed sleep",
    (serverMode) => {
      expect(environmentPrompt({ serverMode, bugReports: [] })).toContain(
        WAITING,
      );
    },
  );

  it("tells a dev role its edits show on the seed's server, with no Bug Report text", () => {
    const text = environmentPrompt({ serverMode: "dev", bugReports: [] });

    expect(text).toContain("http://localhost:3000");
    expect(text).toContain("`next dev`");
    expect(text).toContain("/tmp/app-3000.log");
    expect(text).not.toContain("Bug Report");
  });

  it("tells a build role the server shows the code as the job started, not its edits", () => {
    const text = environmentPrompt({ serverMode: "build", bugReports: [] });

    expect(text).toContain("http://localhost:3000");
    expect(text).toContain("not your edits");
    expect(text).not.toContain("`next dev`");
    expect(text).not.toContain("db:migrate");
  });

  it("renders a dev role's block with one Bug Report, line by line", () => {
    expect(environmentPrompt({ serverMode: "dev", bugReports: [12] })).toBe(
      [
        "The app is already running on the seed at http://localhost:3000, as `next dev`: your edits show without a restart. A route's first visit can take seconds to compile.",
        "Don't start, stop or restart a server, or run `pnpm build` (it breaks the running servers; CI builds). A server's log, crashes and restarts included, is /tmp/app-<port>.log, e.g. /tmp/app-3000.log.",
        "After adding a migration, run `pnpm db:migrate`; the server picks it up without a restart.",
        LINKED_ISSUES,
        WAITING,
        "",
        "Bug Report #12 has a snapshot: prod as it was when the report was filed, with this branch's migrations on top. It runs at http://localhost:3012 the same way. A URL from the report maps onto it: `https://<prod host>/players/7` is `http://localhost:3012/players/7`.",
        '- Sign in: `DATABASE_URL="${DATABASE_URL%/*}/open_caddie_bug_12" AUTH_URL=http://localhost:3012 pnpm -s db:sign-in admin`. For a Player, pass their email from the `user` table instead of `admin`.',
        "- Its server starts cold, so its first visits are the slow ones.",
        '- After adding a migration: `DATABASE_URL="${DATABASE_URL%/*}/open_caddie_bug_12" pnpm db:migrate`.',
        "- A row the report points at that is missing was gone when it was filed: say so.",
        "- Sign-in sessions and linked accounts are not copied. `pnpm check` runs on the seed, not the snapshot.",
      ].join("\n"),
    );
  });

  it("renders a build role's block with one Bug Report, line by line", () => {
    expect(environmentPrompt({ serverMode: "build", bugReports: [12] })).toBe(
      [
        "The app is already running on the seed at http://localhost:3000, as a build of the code as it was when the job started, not your edits.",
        "Don't start, stop or restart a server, or run `pnpm build` (it breaks the running servers; CI builds). A server's log, crashes and restarts included, is /tmp/app-<port>.log, e.g. /tmp/app-3000.log.",
        LINKED_ISSUES,
        WAITING,
        "",
        "Bug Report #12 has a snapshot: prod as it was when the report was filed, with this branch's migrations on top. It runs at http://localhost:3012 the same way. A URL from the report maps onto it: `https://<prod host>/players/7` is `http://localhost:3012/players/7`.",
        '- Sign in: `DATABASE_URL="${DATABASE_URL%/*}/open_caddie_bug_12" AUTH_URL=http://localhost:3012 pnpm -s db:sign-in admin`. For a Player, pass their email from the `user` table instead of `admin`.',
        "- A row the report points at that is missing was gone when it was filed: say so.",
        "- Sign-in sessions and linked accounts are not copied. `pnpm check` runs on the seed, not the snapshot.",
      ].join("\n"),
    );
  });

  it("gives each Bug Report its snapshot's address and the commands aimed at it", () => {
    const text = environmentPrompt({ serverMode: "dev", bugReports: [12, 7] });

    expect(text).toContain("Bug Report #12");
    expect(text).toContain("http://localhost:3012");
    expect(text).toContain(
      'DATABASE_URL="${DATABASE_URL%/*}/open_caddie_bug_12" AUTH_URL=http://localhost:3012 pnpm -s db:sign-in admin',
    );
    expect(text).toContain(
      'DATABASE_URL="${DATABASE_URL%/*}/open_caddie_bug_12" pnpm db:migrate',
    );
    expect(text).toContain("Bug Report #7");
    expect(text).toContain("http://localhost:3007");
  });

  it("gives a build role no migrate command for a Bug Report", () => {
    const text = environmentPrompt({ serverMode: "build", bugReports: [12] });

    expect(text).toContain("http://localhost:3012");
    expect(text).not.toContain("db:migrate");
  });
});
