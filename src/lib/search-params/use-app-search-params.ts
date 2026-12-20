"use client";

import { useMemo } from "react";
import { usePathname, useSearchParams } from "next/navigation";

import {
  pathWithSearchParams,
  type AppSearchParamName,
  type AppSearchParams,
} from ".";

export function useAppSearchParams() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  return useMemo(
    () => ({
      get: (name: AppSearchParamName): string | undefined =>
        searchParams.get(name) ?? undefined,
      pathWith: (changes: Partial<AppSearchParams>): string =>
        pathWithSearchParams(
          pathname,
          changes,
          new URLSearchParams(searchParams.toString()),
        ),
    }),
    [pathname, searchParams],
  );
}
