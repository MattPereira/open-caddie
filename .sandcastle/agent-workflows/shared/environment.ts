export type ServerMode = "dev" | "build";

const serving: Record<ServerMode, string> = {
  dev: "as `next dev`: your edits show without a restart. A route's first visit can take seconds to compile.",
  build:
    "as a build of the code as it was when the job started, not your edits.",
};

const bugReport = (n: number, serverMode: ServerMode): string[] => {
  const url = `http://localhost:${3000 + n}`;
  const db = `DATABASE_URL="\${DATABASE_URL%/*}/open_caddie_bug_${n}"`;
  return [
    "",
    `Bug Report #${n} has a snapshot: prod as it was when the report was filed, with this branch's migrations on top. It runs at ${url} the same way. A URL from the report maps onto it: \`https://<prod host>/players/7\` is \`${url}/players/7\`.`,
    `- Sign in: \`${db} AUTH_URL=${url} pnpm -s db:sign-in admin\`. For a Player, pass their email from the \`user\` table instead of \`admin\`.`,
    ...(serverMode === "dev"
      ? [
          "- Its server starts cold, so its first visits are the slow ones.",
          `- After adding a migration: \`${db} pnpm db:migrate\`.`,
        ]
      : []),
    "- A row the report points at that is missing was gone when it was filed: say so.",
    "- Sign-in sessions and linked accounts are not copied. `pnpm check` runs on the seed, not the snapshot.",
  ];
};

export const environmentPrompt = ({
  serverMode,
  bugReports,
}: {
  serverMode: ServerMode;
  bugReports: number[];
}): string =>
  [
    `The app is already running on the seed at http://localhost:3000, ${serving[serverMode]}`,
    "Don't start, stop or restart a server, or run `pnpm build` (it breaks the running servers; CI builds). A server's log, crashes and restarts included, is /tmp/app-<port>.log, e.g. /tmp/app-3000.log.",
    ...(serverMode === "dev"
      ? [
          "After adding a migration, run `pnpm db:migrate`; the server picks it up without a restart.",
        ]
      : []),
    "`gh` has no token here, for you or your subagents. The issues and PRs your ticket or spec names, and its parent, are in /tmp/linked-issues.md: context only, not work to build. If something you need isn't there, say so in your output.",
    "Wait on work with a call that blocks until it's done, never a fixed `sleep`. Run `pnpm check` and `pnpm test:mutation` in the foreground with a long Bash timeout (up to 600000 ms). Run a subagent with `run_in_background: false` when your next step needs its result. To wait on a background command, run a foreground loop with a deadline, `timeout <seconds> bash -c 'until <done>; do sleep 5; done'`, and if it hits the deadline, read the log before deciding whether to wait again.",
    ...bugReports.flatMap((n) => bugReport(n, serverMode)),
  ].join("\n");
