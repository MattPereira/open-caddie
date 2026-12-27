import { currentCheckout, loadDatabaseUrl } from "@/db/env";
import { ensureWorktreeDatabase } from "@/db/local-databases";

await ensureWorktreeDatabase(
  loadDatabaseUrl(),
  currentCheckout().path,
  process.env,
);
