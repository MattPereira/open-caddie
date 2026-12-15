import { beforeAll, describe, expect, it } from "vitest";

import { lintFixtures, type Diagnostic } from "./lint-fixtures";
import { required } from "../src/lib/required";

const RULE = "eslint/no-restricted-imports";

const FIXTURES = {
  "src/app/(app)/rounds/actions.ts":
    'import { editEvent } from "@/modules/rounds/server";\nexport const a = editEvent;\n',
  "src/modules/players/lib/writes.ts":
    'import { insertEventRounds } from "@/modules/rounds/server";\nexport const a = insertEventRounds;\n',
  "src/modules/clubs/lib/writes.ts":
    'import { deleteEventRounds as d } from "@/modules/rounds/server";\nexport const a = d;\n',
  "src/app/(app)/courses/actions.ts":
    'import * as rounds from "@/modules/rounds/server";\nexport const a = rounds;\n',
  "src/app/(app)/players/actions.ts":
    'import { editEvent } from "../../../modules/rounds/server";\nexport const a = editEvent;\n',
  "src/app/(app)/clubs/page.tsx":
    'export { editEvent } from "@/modules/rounds/server";\n',
  "src/modules/tournaments/lib/writes.ts":
    'import { editEvent, insertEventRounds } from "@/modules/rounds/server";\nexport const a = [editEvent, insertEventRounds];\n',
  "src/modules/matches/lib/writes.ts":
    'import { deleteEventRounds, editEvent, insertEventRounds } from "@/modules/rounds/server";\nexport const a = [deleteEventRounds, editEvent, insertEventRounds];\n',
  "src/modules/rounds/tests/x.integration.test.ts":
    'import * as eventRounds from "@/modules/rounds/server";\nexport const a = eventRounds;\n',
  "src/app/(app)/matches/actions.ts":
    'import { createRound, recordScorecardChanges } from "@/modules/rounds/server";\nexport const a = [createRound, recordScorecardChanges];\n',
};

let results: Map<string, Diagnostic[]>;
beforeAll(async () => {
  results = await lintFixtures(FIXTURES);
}, 30_000);

const hits = (path: keyof typeof FIXTURES) =>
  required(results.get(path), path).filter((d) => d.rule === RULE);

describe("Event Round write imports", () => {
  it.each([
    ["src/app/(app)/rounds/actions.ts", "editEvent"],
    ["src/modules/players/lib/writes.ts", "insertEventRounds"],
    ["src/modules/clubs/lib/writes.ts", "deleteEventRounds"],
    ["src/app/(app)/courses/actions.ts", "editEvent"],
    ["src/app/(app)/players/actions.ts", "editEvent"],
    ["src/app/(app)/clubs/page.tsx", "editEvent"],
  ] as const)("rejects %s importing %s", (path, name) => {
    expect(hits(path)).toHaveLength(1);
    expect(hits(path)[0].message).toContain(name);
  });

  it.each([
    "src/modules/tournaments/lib/writes.ts",
    "src/modules/matches/lib/writes.ts",
    "src/modules/rounds/tests/x.integration.test.ts",
    "src/app/(app)/matches/actions.ts",
  ] as const)("allows %s", (path) => {
    expect(hits(path)).toEqual([]);
  });
});
