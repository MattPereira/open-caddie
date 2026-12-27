import { createHash } from "node:crypto";

import {
  type Checkout,
  currentCheckout,
  worktreeE2eDatabaseName,
} from "@/db/env";

const MAIN_CHECKOUT = {
  name: "open_caddie_e2e",
  port: 3100,
  seedRoutesName: "open-caddie-e2e-seed-routes.txt",
};
const PORT_BASE = 4200;
const PORT_PAIRS = 400;

export function e2eServers(
  checkout: Checkout,
  env: Record<string, string | undefined>,
) {
  const { name, port, seedRoutesName } = checkout.linked
    ? worktreeServers(checkout.path)
    : MAIN_CHECKOUT;
  return {
    port,
    unreachablePort: port + 1,
    databaseUrl:
      env.E2E_DATABASE_URL ?? `postgresql:///${name}?host=/var/run/postgresql`,
    seedRoutesName,
  };
}

export const currentE2eServers = () =>
  e2eServers(currentCheckout(), process.env);

function worktreeServers(path: string) {
  const name = worktreeE2eDatabaseName(path);
  const hash = createHash("sha256").update(path).digest().readUInt32BE(0);
  return {
    name,
    port: PORT_BASE + 2 * (hash % PORT_PAIRS),
    seedRoutesName: `${name}-seed-routes.txt`,
  };
}
