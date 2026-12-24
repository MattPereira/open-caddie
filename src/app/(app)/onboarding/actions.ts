"use server";

import { redirect } from "next/navigation";
import { refreshSession } from "@/auth";
import { authedAction, completeOnboarding } from "@/modules/players/server";
import { OnboardingSchema } from "./schema";

export const submitOnboarding = authedAction(
  OnboardingSchema,
  async (player, { firstName, lastName }): Promise<{ error: string }> => {
    const result = await completeOnboarding(player.id, { firstName, lastName });
    if (!result.ok) return { error: result.error };

    await refreshSession();

    redirect("/");
  },
  {
    refuse: ({ reason, error }) =>
      reason === "signed-out" ? redirect("/") : { error },
  },
);
