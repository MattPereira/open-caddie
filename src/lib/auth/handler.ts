import { loginPath, returnPath } from "@/app/login/return-path";
import { auth } from "./better-auth";
import { LIMITED_CODE, LIMITED_MESSAGE } from "./limited";
import { LINK_PATH } from "./rate-limit";

function limitedLoginPath(link: URL) {
  const returnTo = returnPath(
    link.searchParams.get("callbackURL") ?? undefined,
  );
  const [path, search] = loginPath(returnTo).split("?");
  const params = new URLSearchParams(search);
  params.set("error", LIMITED_CODE);
  return `${path}?${params}`;
}

export async function handleAuthRequest(request: Request) {
  const response = await auth.handler(request);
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
