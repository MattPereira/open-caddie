"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { TIME_ZONE_COOKIE } from "@/lib/dates";

export function TimeZoneCookie() {
  const router = useRouter();
  useEffect(() => {
    const cookie = `${TIME_ZONE_COOKIE}=${Intl.DateTimeFormat().resolvedOptions().timeZone}`;
    if (document.cookie.split("; ").includes(cookie)) return;
    document.cookie = `${cookie}; path=/; max-age=${365 * 24 * 60 * 60}; samesite=lax`;
    router.refresh();
  }, [router]);
  return null;
}
