import { db, type Transaction } from "@/db";

class Rollback extends Error {}

export async function rolledBack<T>(work: (tx: Transaction) => Promise<T>) {
  const outcome: { value?: T } = {};
  await db
    .transaction(async (tx) => {
      outcome.value = await work(tx);
      throw new Rollback();
    })
    .catch((e: unknown) => {
      if (!(e instanceof Rollback)) throw e;
    });
  return outcome.value as T;
}
