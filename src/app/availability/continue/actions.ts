"use server";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { continueFromEmailLink } from "@/modules/availability/server";

const EmailLinkSchema = z.object({ request: z.string(), token: z.string() });

export async function continueToAvailability(
  input: z.input<typeof EmailLinkSchema>,
) {
  const link = EmailLinkSchema.safeParse(input);
  if (!link.success) notFound();
  const path = await continueFromEmailLink(link.data, await headers());
  if (!path) notFound();
  redirect(path);
}
