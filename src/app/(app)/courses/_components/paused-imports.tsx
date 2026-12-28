import Link from "next/link";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

export function PausedImports({
  imports,
}: {
  imports: { id: string; courseName: string }[];
}) {
  if (imports.length === 0) return null;

  return (
    <section
      aria-labelledby="paused-imports-heading"
      className="flex flex-col gap-3"
    >
      <h2 id="paused-imports-heading" className="text-lg font-semibold">
        Imports to finish
      </h2>
      <ul className="divide-y overflow-hidden rounded-xl border bg-card">
        {imports.map(({ id, courseName }) => (
          <li key={id}>
            <Link
              href={`/courses/imports/${id}`}
              className="flex min-h-12 items-center gap-3 px-4 py-3 outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
            >
              <span className="min-w-0 flex-1 font-medium wrap-break-word">
                {courseName}
              </span>
              <HugeiconsIcon
                icon={ArrowRight01Icon}
                size={16}
                className="shrink-0 text-muted-foreground"
                aria-hidden
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
