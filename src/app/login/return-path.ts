const ANY_ORIGIN = "http://localhost";

export function returnPath(callbackUrl: string | string[] | undefined) {
  if (typeof callbackUrl !== "string" || !callbackUrl.startsWith("/")) {
    return "/";
  }
  const url = URL.parse(callbackUrl, ANY_ORIGIN);
  if (url?.origin !== ANY_ORIGIN || url.pathname.startsWith("//")) return "/";
  return url.pathname + url.search;
}

const CALLBACK_COOKIES = [
  "__Secure-authjs.callback-url",
  "authjs.callback-url",
];

export function failedSignInReturnPath(
  readCookie: (name: string) => string | undefined,
) {
  const callbackUrl = CALLBACK_COOKIES.map(readCookie).find(Boolean);
  const url = callbackUrl && URL.parse(callbackUrl);
  return url ? returnPath(url.pathname + url.search) : "/";
}
