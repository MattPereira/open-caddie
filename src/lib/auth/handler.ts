import { loginPath, returnPath } from "@/app/login/return-path";
import { auth } from "./better-auth";
import { LIMITED_CODE, LIMITED_MESSAGE } from "./limited";
import { rememberingPasskeyDevice } from "./passkey-device";
import { LINK_PATH } from "./rate-limit";

function limitedLoginPath(link: URL) {
  const returnTo = returnPath(
    link.searchParams.get("callbackURL") ?? undefined,
  );
  return loginPath(returnTo, LIMITED_CODE);
}

export async function handleAuthRequest(request: Request) {
  const response = await rememberingPasskeyDevice(request, auth.handler);
  if (response.status !== 429) return response;
  const url = new URL(request.url);
  if (!url.pathname.endsWith(LINK_PATH)) {
    return Response.json(
      { code: LIMITED_CODE, message: LIMITED_MESSAGE },
      { status: 429, headers: response.headers },
    );
  }
  return new Response(null, {
    status: 302,
    headers: { location: limitedLoginPath(url) },
  });
}
