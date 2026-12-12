import { sql } from "drizzle-orm";

import { db, type Transaction } from "@/db";

export function withTransaction<T>(fn: (tx: Transaction) => Promise<T>) {
  return db.transaction(fn);
}

export async function warmConnections(count: number) {
  await Promise.all(
    Array.from({ length: count }, () => db.execute(sql`select 1`)),
  );
}
