import { db } from "@/db";
import { players } from "@/db/schema";

export async function insertPlayer(
  email: string | null,
  { isEmailVerified = false } = {},
) {
  const [player] = await db
    .insert(players)
    .values({ email, firstName: "Pat", lastName: "Player", isEmailVerified })
    .returning({ id: players.id });
  return player.id;
}
