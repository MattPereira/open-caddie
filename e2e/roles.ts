import path from "node:path";

// Each role is a fixed seed-world identity (scripts/seed/), so tests know who
// they are signed in as without asking the app. auth-setup signs in every role
// here once per run.
export const roles = {
  player: { email: "rory@example.com", name: "Rory McEagle" },
  // Scorer is a relation to a Round, not an account type: Collin plays the
  // seed's unfinished Three-Ball at Mauna Kea, so he can score its Rounds.
  scorer: { email: "collin@example.com", name: "Collin Mulligan" },
  platformAdmin: { email: "admin@example.com", name: "Pat Admin" },
  // In no Club and no seed Round, and no other test asserts on him, so a test
  // can start Rounds as him without disturbing anyone else's seed data.
  roundStarter: { email: "casey@example.com", name: "Casey Divot" },
} as const;

export type Role = keyof typeof roles;

export function storageStatePath(role: Role) {
  return path.join(import.meta.dirname, ".auth", `${role}.json`);
}
