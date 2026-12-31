"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import type { MyDays, Step, VariantKey } from "./fake-data";
import { PrototypeSwitcher } from "./prototype-switcher";
import { VariantA } from "./variant-a";
import { VariantB } from "./variant-b";
import { VariantC } from "./variant-c";

export type VariantProps = {
  step: Step;
  go: (step: Step) => void;
  myDays: MyDays;
  save: (days: string[]) => void;
  isAdmin: boolean;
};

export function AvailabilityPrototype({
  variant,
  step,
  isAdmin,
}: {
  variant: VariantKey;
  step: Step;
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [myDays, setMyDays] = useState<MyDays>(null);
  const [resets, setResets] = useState(0);

  const show = (next: { variant?: VariantKey; step?: Step; admin?: boolean }) =>
    router.push(
      `?variant=${next.variant ?? variant}&step=${next.step ?? step}${(next.admin ?? isAdmin) ? "&admin=1" : ""}`,
    );
  const props: VariantProps = {
    step,
    go: (to) => show({ step: to }),
    myDays,
    save: setMyDays,
    isAdmin,
  };

  return (
    <div className="flex min-h-dvh flex-col pb-32" key={resets}>
      {variant === "D" &&
        (step === "email" ? <VariantA {...props} /> : <VariantC {...props} />)}
      {variant === "A" && <VariantA {...props} />}
      {variant === "B" && <VariantB {...props} />}
      {variant === "C" && <VariantC {...props} />}
      <PrototypeSwitcher
        variant={variant}
        step={step}
        isAdmin={isAdmin}
        myDays={myDays}
        show={show}
        reset={() => {
          setMyDays(null);
          setResets(resets + 1);
          show({ step: "email" });
        }}
      />
    </div>
  );
}
