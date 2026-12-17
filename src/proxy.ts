import { NextResponse, type NextRequest } from "next/server";

import { getSignedInPlayer } from "@/modules/players/server";

const OPEN_PATHS = new Set([
  "/login",
  "/opengraph-image",
  "/icon",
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
  const { pathname, search } = request.nextUrl;
  if (isOpen(pathname) || isServerActionCall(request)) return;
  if (await getSignedInPlayer()) return;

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
