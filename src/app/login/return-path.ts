const ANY_ORIGIN = "http://localhost";

export function returnPath(callbackUrl: string | string[] | undefined) {
  if (typeof callbackUrl !== "string" || !callbackUrl.startsWith("/")) {
    return "/";
  }
  const url = URL.parse(callbackUrl, ANY_ORIGIN);
  if (url?.origin !== ANY_ORIGIN || url.pathname.startsWith("//")) return "/";
  return url.pathname + url.search;
}

export function failedSignInPath(returnTo: string) {
  if (returnTo === "/") return "/login";
  return `/login?${new URLSearchParams({ callbackUrl: returnTo })}`;
}
