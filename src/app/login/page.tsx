import { redirect } from "next/navigation";

import {
  getIsPasskeyDevice,
  getLastSignInMethod,
  getOneTapClientId,
  getSession,
} from "@/auth";
import { siteDescription } from "@/app/metadata";
import { siteName } from "@/lib/site";
import {
  SignInScene,
  signInSceneClassName,
} from "@/components/features/sign-in/sign-in-scene";
import { LoginPageForm } from "./_components/login-page-form";
import { returnPath } from "./return-path";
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
  const returnTo = returnPath(callbackUrl);

  const session = await getSession();
  if (session?.user?.id) redirect(returnTo);

  return (
    <main className={signInSceneClassName}>
      <SignInScene
        banner={
          <>
            <h1 className="font-brand text-5xl whitespace-nowrap [text-shadow:0_2px_12px_rgb(0_0_0_/_0.6)] min-[22.5rem]:text-6xl sm:text-8xl">
              {siteName}
            </h1>
            <p className="max-w-xs text-lg text-balance [text-shadow:0_1px_8px_rgb(0_0_0_/_0.8)] sm:max-w-none">
              {siteDescription}
            </p>
          </>
        }
      >
        <LoginPageForm
          returnTo={returnTo}
          isPasskeyFirst={await getIsPasskeyDevice()}
          lastSignInMethod={await getLastSignInMethod()}
          oneTapClientId={await getOneTapClientId()}
          authError={
            error === undefined ? undefined : describeSignInError(error, email)
          }
        />
      </SignInScene>
    </main>
  );
}
