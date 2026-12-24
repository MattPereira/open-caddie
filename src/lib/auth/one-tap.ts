import { isPasskeyDevice } from "./passkey-device";

const HOSTNAMES_GOOGLE_KNOWS = new Set(["opencaddie.app", "localhost"]);

function isOnOriginGoogleKnows(requestHeaders: Headers) {
  const url = URL.parse(`https://${requestHeaders.get("host")}`);
  return url !== null && HOSTNAMES_GOOGLE_KNOWS.has(url.hostname);
}

export function oneTapClientId(requestHeaders: Headers): string | null {
  if (
    isPasskeyDevice(requestHeaders) ||
    !isOnOriginGoogleKnows(requestHeaders)
  ) {
    return null;
  }
  return process.env.AUTH_GOOGLE_ID || null;
}
