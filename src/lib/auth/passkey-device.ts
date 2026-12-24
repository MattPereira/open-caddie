import { parseCookies } from "better-auth/cookies";
import {
  LAST_SIGN_IN_METHOD_COOKIE,
  lastSignInMethod,
} from "./last-sign-in-method";
import { SESSION_SECONDS } from "./lifetimes";

const PASSKEY_DEVICE_COOKIE = "passkey-on-device";

const REGISTER_PATH = "/passkey/verify-registration";
const SIGN_IN_PATH = "/passkey/verify-authentication";

const REMEMBER = `${PASSKEY_DEVICE_COOKIE}=1; Max-Age=${SESSION_SECONDS}; Path=/; HttpOnly; SameSite=Lax`;

function expire(name: string) {
  return `${name}=; Max-Age=0; Path=/`;
}

export function isPasskeyDevice(requestHeaders: Headers) {
  if (lastSignInMethod(requestHeaders) === "passkey") return true;
  const cookieHeader = requestHeaders.get("cookie");
  return (
    cookieHeader !== null &&
    parseCookies(cookieHeader).has(PASSKEY_DEVICE_COOKIE)
  );
}

async function isHeldByDevice(request: Request) {
  const { response } = (await request.json()) as {
    response?: { authenticatorAttachment?: string };
  };
  return response?.authenticatorAttachment === "platform";
}

async function isUnknownPasskey(response: Response) {
  if (response.status !== 401) return false;
  const { code } = (await response.clone().json()) as { code?: string };
  return code === "PASSKEY_NOT_FOUND";
}

async function deviceCookies(request: Request, response: Response) {
  if (response.ok) return (await isHeldByDevice(request)) ? [REMEMBER] : [];
  if (!(await isUnknownPasskey(response))) return [];
  return [
    expire(PASSKEY_DEVICE_COOKIE),
    ...(lastSignInMethod(request.headers) === "passkey"
      ? [expire(LAST_SIGN_IN_METHOD_COOKIE)]
      : []),
  ];
}

export async function rememberingPasskeyDevice(
  request: Request,
  handle: (request: Request) => Promise<Response>,
) {
  const { pathname } = new URL(request.url);
  if (!pathname.endsWith(REGISTER_PATH) && !pathname.endsWith(SIGN_IN_PATH)) {
    return handle(request);
  }
  const answer = request.clone();
  const response = await handle(request);
  for (const cookie of await deviceCookies(answer, response)) {
    response.headers.append("set-cookie", cookie);
  }
  return response;
}
