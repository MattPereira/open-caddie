"use server";

import { redirect } from "next/navigation";
import { unstable_update } from "@/auth";
import { authedAction, completeOnboarding } from "@/modules/players/server";
import { OnboardingSchema } from "./schema";

export const submitOnboarding = authedAction(
  OnboardingSchema,
  async (player, { firstName, lastName }): Promise<{ error: string }> => {
    const result = await completeOnboarding(player.id, { firstName, lastName });
    if (!result.ok) return { error: result.error };

    await unstable_update({
      // oxlint-disable-next-line local/player-domain-term -- Auth.js session shape
      user: {
        username: result.username,
        firstName,
        lastName,
        name: `${firstName} ${lastName}`,
      },
    });

    redirect("/");
  },
  {
    refuse: ({ reason, error }) =>
      reason === "signed-out" ? redirect("/") : { error },
  },
);
