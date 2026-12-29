"use client";

import type { ErrorInfo } from "next/error";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { errorDigest } from "@/modules/bug-reports";
import { recordClientError } from "@/modules/bug-reports/client";

export default function AppError({ error, retry }: ErrorInfo) {
  const digest = errorDigest(error);

  useEffect(() => {
    recordClientError("boundary", error, digest);
  }, [error, digest]);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="text-sm text-muted-foreground">
        This page hit an error. Try again, or report it from the menu.
      </p>
      {digest ? (
        <p className="font-mono text-xs text-muted-foreground">
          Error {digest}
        </p>
      ) : null}
      <Button onClick={() => retry()}>Try again</Button>
    </main>
  );
}
