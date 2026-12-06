import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { db } from "@/db";
import * as schema from "@/db/schema";

import {
  baseDatabaseName,
  runDatabaseName,
  templateName,
  workerNamePattern,
} from "./databases";

const baseName = baseDatabaseName(process.env);
const runName = runDatabaseName(process.env);

async function currentDatabase() {
  const { rows } = await db.execute<{ name: string }>(
    sql`select current_database() as name`,
  );
  return rows[0].name;
}

describe("db test isolation", () => {
  it("connects to a worker database, not the template or the configured one", async () => {
    const name = await currentDatabase();
    expect(name).not.toBe(baseName);
    expect(name).not.toBe(templateName(runName));
    expect(name).toMatch(workerNamePattern(runName));
  });

  // These run in order: each later one proves the earlier one's row was cleared.
  it("lets a test insert a row", async () => {
    await db
      .insert(schema.courses)
      .values({ handle: "isolation-course", name: "Isolation Course" });
    expect(await db.$count(schema.courses)).toBe(1);
  });

  it("starts the next test with that row gone", async () => {
    expect(await db.$count(schema.courses)).toBe(0);
  });

  it("restarts ids, so the next test's first row gets id 1", async () => {
    const [course] = await db
      .insert(schema.courses)
      .values({ handle: "isolation-course", name: "Isolation Course" })
      .returning({ id: schema.courses.id });
    expect(course.id).toBe(1);
  });

  it("keeps the migrations table through the reset", async () => {
    const { rows } = await db.execute<{ count: number }>(
      sql`select count(*)::int as count from drizzle.__drizzle_migrations`,
    );
    expect(rows[0].count).toBeGreaterThan(0);
  });
});
