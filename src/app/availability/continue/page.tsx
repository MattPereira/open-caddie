import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";

import {
  SignInScene,
  signInSceneClassName,
  signInWordmarkClassName,
} from "@/components/features/sign-in/sign-in-scene";
import { readSearchParam, type PageSearchParams } from "@/lib/search-params";
import { siteName } from "@/lib/site";
import { getEmailLinkVisit } from "@/modules/availability/server";
import { continueToAvailability } from "./actions";
import { ContinueButton } from "./_components/continue-button";

export const metadata: Metadata = { title: "Availability" };

export default async function ContinuePage({
  searchParams,
}: {
  searchParams: Promise<
    PageSearchParams<"request"> & { token?: string | string[] }
  >;
}) {
  const params = await searchParams;
  const request = readSearchParam(params, "request") ?? "";
  const token = typeof params.token === "string" ? params.token : "";

  const visit = await getEmailLinkVisit(request, await headers());
  if (visit.kind === "notFound") notFound();
  if (visit.kind === "goTo") redirect(visit.path);

  return (
    <main className={signInSceneClassName}>
      <SignInScene
        banner={<p className={signInWordmarkClassName}>{siteName}</p>}
      >
        <form
          action={continueToAvailability.bind(null, { request, token })}
          className="flex flex-col gap-6"
        >
          <h1 className="text-center text-2xl font-semibold text-balance">
            Tell the Club which days you can play golf
          </h1>
          <ContinueButton />
        </form>
      </SignInScene>
    </main>
  );
}
