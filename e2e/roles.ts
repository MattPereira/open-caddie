import path from "node:path";

export const roles = {
  player: { email: "rory@example.com", name: "Rory McEagle" },
  liveMatchPlayer: { email: "collin@example.com", name: "Collin Mulligan" },
  platformAdmin: { email: "admin@example.com", name: "Pat Admin" },
  unattachedPlayer: { email: "casey@example.com", name: "Casey Divot" },
} as const;

export type Role = keyof typeof roles;

export function storageStatePath(role: Role) {
  return path.join(import.meta.dirname, ".auth", `${role}.json`);
}
