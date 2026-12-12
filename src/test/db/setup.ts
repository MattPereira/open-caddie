import { sql } from "drizzle-orm";
import { beforeAll, beforeEach } from "vitest";

import "./worker-database";

const { db } = await import("@/db");

const reset = sql`DO $$
DECLARE t text;
BEGIN
  PERFORM set_config('session_replication_role', 'replica', true);
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('DELETE FROM public.%I', t);
  END LOOP;
  PERFORM setval(s.seqrelid, s.seqstart, false)
    FROM pg_sequence s JOIN pg_class c ON c.oid = s.seqrelid
    WHERE c.relnamespace = 'public'::regnamespace;
END $$`;

async function resetDatabase() {
  await db.execute(reset);
}

beforeAll(resetDatabase);

beforeEach(async ({ task }) => {
  if (!task.tags?.includes("keeps-rows")) await resetDatabase();
});
