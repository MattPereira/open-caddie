import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { siteDescription, siteName } from "@/app/metadata";
import { LoginPageForm } from "./_components/login-page-form";
import { failedSignInReturnPath, returnPath } from "./return-path";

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
    <main className="flex flex-1 flex-col items-center justify-center gap-10 p-6">
      <div className="flex max-w-sm flex-col items-center gap-3 text-center">
        <h1 className="font-brand text-6xl">{siteName}</h1>
        <p className="text-lg text-balance text-foreground/80">
          {siteDescription}
        </p>
      </div>
      <LoginPageForm
        returnTo={returnTo}
        hasAuthError={error !== undefined}
        rejectedEmail={email}
      />
    </main>
  );
}
