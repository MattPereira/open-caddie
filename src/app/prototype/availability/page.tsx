import type { Metadata } from "next";

import { AvailabilityPrototype } from "./availability-prototype";
import { STEPS, VARIANTS } from "./fake-data";

export const metadata: Metadata = {
  title: "Prototype: which days can you play?",
  robots: { index: false },
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ variant?: string; step?: string; admin?: string }>;
}) {
  const { variant, step, admin } = await searchParams;
  return (
    <AvailabilityPrototype
      variant={VARIANTS.find((v) => v.key === variant)?.key ?? "D"}
      step={STEPS.find((s) => s === step) ?? "email"}
      isAdmin={admin === "1"}
    />
  );
}
