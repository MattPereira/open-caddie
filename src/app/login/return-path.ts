const ANY_ORIGIN = "http://localhost";

export function returnPath(callbackUrl: string | string[] | undefined) {
  if (typeof callbackUrl !== "string" || !callbackUrl.startsWith("/")) {
    return "/";
  }
  const url = URL.parse(callbackUrl, ANY_ORIGIN);
  if (url?.origin !== ANY_ORIGIN || url.pathname.startsWith("//")) return "/";
  return url.pathname + url.search;
}

export function loginPath(returnTo: string, error?: string) {
  const params = new URLSearchParams({
    ...(returnTo !== "/" && { callbackUrl: returnTo }),
    ...(error && { error }),
  });
  return params.size > 0 ? `/login?${params}` : "/login";
}
