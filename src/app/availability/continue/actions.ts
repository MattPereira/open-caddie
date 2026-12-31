"use server";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { continueFromEmailLink } from "@/modules/availability/server";

export async function continueToAvailability(link: {
  request: string;
  token: string;
}) {
  const path = await continueFromEmailLink(link, await headers());
  if (!path) notFound();
  redirect(path);
}
