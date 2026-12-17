import Image from "next/image";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { siteDescription, siteName } from "@/app/metadata";
import { LoginPageForm } from "./_components/login-page-form";
import { failedSignInReturnPath, returnPath } from "./return-path";
import { describeSignInError } from "./sign-in-error";

type LoginPageProps = {
  searchParams: Promise<{
    callbackUrl?: string | string[];
    error?: string;
    email?: string;
  }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { callbackUrl, error, email } = await searchParams;
  const cookieStore = await cookies();
  const returnTo =
    error !== undefined && callbackUrl === undefined
      ? failedSignInReturnPath((name) => cookieStore.get(name)?.value)
      : returnPath(callbackUrl);

  const session = await auth();
  if (session?.user?.id) redirect(returnTo);

  return (
    <main className="relative isolate flex flex-1 flex-col sm:items-center sm:justify-center sm:gap-8 sm:p-8">
      <div className="fixed inset-x-0 top-0 -z-10 h-[56svh] overflow-hidden bg-hero sm:h-full">
        <Image
          src="/poipu-bay.jpg"
          alt=""
          fill
          sizes="(min-width: 640px) max(100vw, 189vh), 106vh"
          priority
          className="object-cover object-[35%_100%] sm:scale-105 sm:object-center sm:blur-[3px]"
        />
        <div
          aria-hidden
          className="absolute inset-0 bg-linear-to-b from-black/50 via-black/15 to-black/30"
        />
      </div>
      <div className="flex min-h-52 flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-white sm:min-h-0 sm:flex-none sm:p-0">
        <h1 className="font-brand text-5xl whitespace-nowrap [text-shadow:0_2px_12px_rgb(0_0_0_/_0.6)] min-[22.5rem]:text-6xl sm:text-8xl">
          {siteName}
        </h1>
        <p className="max-w-xs text-lg text-balance [text-shadow:0_1px_8px_rgb(0_0_0_/_0.8)] sm:max-w-none">
          {siteDescription}
        </p>
      </div>
      <div className="w-full rounded-t-3xl bg-background px-6 pt-8 pb-10 sm:max-w-md sm:rounded-2xl sm:p-8">
        <LoginPageForm
          returnTo={returnTo}
          authError={
            error === undefined ? undefined : describeSignInError(error, email)
          }
        />
      </div>
    </main>
  );
}
