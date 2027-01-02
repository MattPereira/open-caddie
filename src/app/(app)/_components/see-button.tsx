import Link from "next/link";

import { Button } from "@/components/ui/button";

export function SeeButton({
  href,
  text,
  label,
}: {
  href: string;
  text: string;
  label?: string;
}) {
  return (
    <Button asChild size="2xl" variant="secondary">
      <Link href={href} aria-label={label}>
        {text}
      </Link>
    </Button>
  );
}
