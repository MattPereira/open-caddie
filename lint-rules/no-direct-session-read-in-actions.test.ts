import { beforeAll, describe, expect, it } from "vitest";

import { lintFixtures, type Diagnostic } from "./lint-fixtures";
import { required } from "../src/lib/required";

const RULE = "local/no-direct-session-read-in-actions";

const ACTION_HEADER =
  '"use server";\nimport * as players from "@/modules/players/server";\nimport { authedAction, getCurrentPlayer, getSignedInPlayer } from "@/modules/players/server";\n';

const FIXTURES = {
  "src/app/(app)/rounds/actions.ts": `${ACTION_HEADER}export async function a() {\n  const actor = await getSignedInPlayer();\n  return actor;\n}\n`,
  "src/app/(app)/courses/actions.ts": `${ACTION_HEADER}export async function a() {\n  return getCurrentPlayer();\n}\n`,
  "src/app/(app)/clubs/actions.ts": `${ACTION_HEADER}export async function a() {\n  return players.getSignedInPlayer();\n}\n`,
  "src/app/actions.ts": `${ACTION_HEADER}export async function a() {\n  return getCurrentPlayer();\n}\n`,
  "src/app/(app)/matches/actions.ts": `${ACTION_HEADER}export const a = authedAction(schema, (actor) => actor.id);\n`,
  "src/app/(app)/players/actions.ts": `${ACTION_HEADER}export async function a() {\n  // oxlint-disable-next-line local/no-direct-session-read-in-actions -- reason\n  return getCurrentPlayer();\n}\n`,
  "src/app/(app)/players/page.tsx":
    'import { getCurrentPlayer } from "@/modules/players/server";\nexport default async function P() {\n  await getCurrentPlayer();\n  return null;\n}\n',
  "src/modules/players/lib/authed-action.ts":
    "export async function a() {\n  return getSignedInPlayer();\n}\n",
};

let results: Map<string, Diagnostic[]>;
beforeAll(async () => {
  results = await lintFixtures(FIXTURES);
}, 30_000);

const hits = (path: keyof typeof FIXTURES) =>
  required(results.get(path), path).filter((d) => d.rule === RULE);

describe("no-direct-session-read-in-actions lint rule", () => {
  it.each([
    ["src/app/(app)/rounds/actions.ts", "getSignedInPlayer"],
    ["src/app/(app)/courses/actions.ts", "getCurrentPlayer"],
    ["src/app/(app)/clubs/actions.ts", "getSignedInPlayer"],
    ["src/app/actions.ts", "getCurrentPlayer"],
  ] as const)("rejects a direct session read in %s", (path, name) => {
    expect(hits(path)).toHaveLength(1);
    expect(hits(path)[0].message).toContain(`${name}()`);
    expect(hits(path)[0].message).toMatch(/authedAction\(\)/);
  });

  it.each([
    "src/app/(app)/matches/actions.ts",
    "src/app/(app)/players/actions.ts",
    "src/app/(app)/players/page.tsx",
    "src/modules/players/lib/authed-action.ts",
  ] as const)("allows %s", (path) => {
    expect(hits(path)).toEqual([]);
  });
});
