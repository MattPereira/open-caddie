import { beforeAll, describe, expect, it } from "vitest";

import { lintFixtures, type Diagnostic } from "./lint-fixtures";
import { required } from "../src/lib/required";

const RULE = "local/round-table-writes";

const ROUND_WRITES = "src/modules/rounds/lib/writes.ts";
const SCORECARD_WRITES = "src/modules/rounds/lib/scorecard-writes.ts";

const IMPORTS =
  'import { db } from "@/db";\nimport { greenies, roundScores, rounds } from "@/db/schema";\n';

const EVERY_WRITE = `${IMPORTS}await db.insert(rounds).values({});
await db.update(rounds).set({});
await db.delete(rounds);
await db.insert(roundScores).values({});
await db.update(roundScores).set({});
await db.delete(roundScores);
await db.insert(greenies).values({});
await db.update(greenies).set({});
await db.delete(greenies);
`;

const FIXTURES = {
  [ROUND_WRITES]: EVERY_WRITE,
  [SCORECARD_WRITES]: EVERY_WRITE,
  "src/modules/matches/lib/writes.ts": EVERY_WRITE,
  "src/modules/rounds/lib/reads.ts": `${IMPORTS}await db.insert(rounds).values({});\n`,
  "src/modules/matches/aliased.ts": `import { db } from "@/db";\nimport { rounds as r, greenies as g } from "@/db/schema";\nawait db.delete(r);\nawait db.insert(g).values({});\n`,
  "src/modules/matches/namespaced.ts": `import { db } from "@/db";\nimport * as schema from "@/db/schema";\nawait db.delete(schema.rounds);\nawait db.update(schema.roundScores).set({});\n`,
  "src/modules/matches/in-transaction.ts": `${IMPORTS}await db.transaction(async (tx) => { await tx.insert(roundScores).values({}); });\n`,
  "src/db/relative.ts": `import { db } from "@/db";\nimport { rounds } from "./schema";\nawait db.insert(rounds).values({});\n`,
  "src/modules/matches/raw-sql.ts": `import { db } from "@/db";\nimport { sql } from "drizzle-orm";\nimport { greenies, rounds } from "@/db/schema";\nawait db.execute(sql\`delete from rounds where id = \${1}\`);\nawait db.execute(sql\`INSERT INTO "round_scores" (hole) values (1)\`);\nawait db.execute(sql\`update \${greenies} set feet = 1\`);\nawait db.execute(sql.raw("delete from public.rounds"));\nawait db.execute(sql\`select 1 from \${rounds} for update\`);\n`,
  "src/modules/rounds/lib/raw-sql-reads.ts": `import { db } from "@/db";\nimport { sql } from "drizzle-orm";\nawait db.execute(sql\`select id from rounds where id = \${1} for update\`);\nawait db.execute(sql\`delete from courses where id = \${1}\`);\n`,
  "src/modules/matches/reads.ts": `${IMPORTS}await db.select().from(rounds).innerJoin(greenies, undefined);\nawait db.$count(roundScores);\n`,
  "src/modules/matches/other-tables.ts": `import { db } from "@/db";\nimport { matches } from "@/db/schema";\nawait db.insert(matches).values({});\n`,
  "src/modules/matches/local-rounds.ts": `import { db } from "@/db";\nconst rounds = [];\nrounds.push(1);\nawait db.delete(rounds);\n`,
};

let results: Map<string, Diagnostic[]>;
beforeAll(async () => {
  results = await lintFixtures(FIXTURES);
}, 30_000);

const hits = (path: keyof typeof FIXTURES) =>
  required(results.get(path), path).filter((d) => d.rule === RULE);

const messages = (path: keyof typeof FIXTURES) =>
  hits(path).map((d) => d.message);

describe("round-table-writes lint rule", () => {
  it("lets writes.ts insert, update and delete Rounds, and nothing else", () => {
    expect(messages(ROUND_WRITES)).toEqual([
      expect.stringMatching(/insert\(roundScores\).*scorecard-writes\.ts/),
      expect.stringMatching(/update\(roundScores\)/),
      expect.stringMatching(/delete\(roundScores\)/),
      expect.stringMatching(/insert\(greenies\)/),
      expect.stringMatching(/update\(greenies\)/),
      expect.stringMatching(/delete\(greenies\)/),
    ]);
  });

  it("lets scorecard-writes.ts write scores, Greenies and Round settings, but not create or delete a Round", () => {
    expect(messages(SCORECARD_WRITES)).toEqual([
      expect.stringMatching(/insert\(rounds\).*rounds\/lib\/writes\.ts/),
      expect.stringMatching(/delete\(rounds\).*rounds\/lib\/writes\.ts/),
    ]);
  });

  it("rejects every Round table write from another module", () => {
    expect(hits("src/modules/matches/lib/writes.ts")).toHaveLength(9);
  });

  it("rejects a write from another file in the rounds module", () => {
    expect(hits("src/modules/rounds/lib/reads.ts")).toHaveLength(1);
  });

  it.each([
    ["an aliased import", "src/modules/matches/aliased.ts", 2],
    ["a namespace import", "src/modules/matches/namespaced.ts", 2],
    ["a transaction", "src/modules/matches/in-transaction.ts", 1],
    ["a relative schema import", "src/db/relative.ts", 1],
    ["raw SQL", "src/modules/matches/raw-sql.ts", 4],
  ] as const)("rejects a write through %s", (_, path, count) => {
    expect(hits(path)).toHaveLength(count);
  });

  it.each([
    "src/modules/matches/reads.ts",
    "src/modules/matches/other-tables.ts",
    "src/modules/matches/local-rounds.ts",
    "src/modules/rounds/lib/raw-sql-reads.ts",
  ] as const)("allows %s", (path) => {
    expect(hits(path)).toEqual([]);
  });
});
