import type { NextAuthRequest } from "next-auth";
import {
  NextResponse,
  type NextFetchEvent,
  type NextRequest,
} from "next/server";

import { auth } from "@/auth";
import { getSignedInPlayer } from "@/modules/players/server";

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

const renewSession = auth((_request: NextAuthRequest, _event: NextFetchEvent) =>
  NextResponse.next(),
);

export async function proxy(request: NextRequest, event: NextFetchEvent) {
  const { pathname, search } = request.nextUrl;
  if (isOpen(pathname) || isServerActionCall(request)) return;
  if (await getSignedInPlayer()) return renewSession(request, event);

  const login = new URL("/login", request.nextUrl);
  const requested = pathname + search;
  if (requested !== "/") login.searchParams.set("callbackUrl", requested);
  return NextResponse.redirect(login);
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
