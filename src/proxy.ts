import { NextResponse, type NextRequest } from "next/server";

import { renewSession } from "@/lib/auth/session";

const OPEN_PATHS = new Set([
  "/api/stats",
  "/login",
  "/opengraph-image",
  "/icon",
  "/icon.svg",
  "/apple-icon",
  "/manifest.webmanifest",
  "/robots.txt",
  "/google.svg",
  "/poipu-bay.jpg",
]);

const OPEN_FOLDERS = [
  "/api/auth/",
  "/api/cron/",
  "/pwa-icons/",
  "/screenshots/",
  "/seed/",
];

export const config = { matcher: "/((?!_next/).*)" };

export async function proxy(request: NextRequest) {
  if (isOpen(request.nextUrl.pathname) || isServerActionCall(request)) return;

  const { signedIn, setCookies } = await renewSession(request.headers);
  const response = signedIn
    ? NextResponse.next()
    : NextResponse.redirect(loginFor(request));
  for (const cookie of setCookies)
    response.headers.append("set-cookie", cookie);
  return response;
}

function loginFor(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const login = new URL("/login", request.nextUrl);
  const requested = pathname + search;
  if (requested !== "/") login.searchParams.set("callbackUrl", requested);
  return login;
}

function isOpen(pathname: string) {
  return (
    OPEN_PATHS.has(pathname) ||
    OPEN_FOLDERS.some((folder) => pathname.startsWith(folder))
  );
}

function isServerActionCall(request: NextRequest) {
  return request.method === "POST" && request.headers.has("next-action");
}
