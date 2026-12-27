import { currentCheckout } from "@/db/env";
import { ensureWorktreeDatabase } from "@/db/local-databases";

import { currentE2eServers } from "../dev/e2e-servers";

await ensureWorktreeDatabase(
  currentE2eServers().databaseUrl,
  currentCheckout().path,
  process.env,
);
