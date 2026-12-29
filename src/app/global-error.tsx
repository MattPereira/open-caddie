"use client";

import type { ErrorInfo } from "next/error";
import { useEffect } from "react";

import { errorDigest } from "@/modules/bug-reports";
import { recordClientError } from "@/modules/bug-reports/client";
import "./globals.css";

export default function GlobalError({ error, retry }: ErrorInfo) {
  const digest = errorDigest(error);

  useEffect(() => {
    recordClientError("boundary", error, digest);
  }, [error, digest]);

  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center font-sans">
        <title>Something went wrong</title>
        <h1 className="text-xl font-semibold">Something went wrong</h1>
        <p className="text-sm text-muted-foreground">
          Open Caddie hit an error. Try again.
        </p>
        {digest ? (
          <p className="font-mono text-xs text-muted-foreground">
            Error {digest}
          </p>
        ) : null}
        <button
          type="button"
          onClick={() => retry()}
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Try again
        </button>
      </body>
    </html>
  );
}
