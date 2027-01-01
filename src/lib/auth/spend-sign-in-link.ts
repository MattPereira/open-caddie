import { loginPath } from "@/app/login/return-path";
import { auth } from "./better-auth";
import { LIMITED_CODE } from "./limited";
import { LIMITED_REFUSAL, refusalOf } from "./refusal";

export async function spendSignInLink({
  token,
  returnTo,
  headers,
}: {
  token: string;
  returnTo: string;
  headers: Headers;
}): Promise<string> {
  try {
    const { headers: answer } = await auth.api.magicLinkVerify({
      query: {
        token,
        callbackURL: returnTo,
        errorCallbackURL: loginPath(returnTo),
      },
      headers,
      asResponse: true,
    });
    return pathOf(answer.get("location"));
  } catch (error) {
    if (refusalOf(error, LIMITED_REFUSAL))
      return loginPath(returnTo, LIMITED_CODE);
    throw error;
  }
}

function pathOf(location: string | null) {
  if (!location) throw new Error("Better Auth redirected a link nowhere");
  const { pathname, search } = new URL(location);
  return pathname + search;
}
