"use client";

import { useEffect, type ComponentProps } from "react";

import { Tabs } from "@/components/ui/tabs";
import { useAppSearchParams } from "@/lib/search-params/use-app-search-params";

type UrlTabsProps = Omit<
  ComponentProps<typeof Tabs>,
  "defaultValue" | "onValueChange" | "value"
> & {
  defaultValue: string;
  values: readonly string[];
};

export function UrlTabs({ defaultValue, values, ...props }: UrlTabsProps) {
  const searchParams = useAppSearchParams();
  const selectedValue = getSelectedValue(
    searchParams.get("tab"),
    values,
    defaultValue,
  );

  useEffect(() => {
    if (searchParams.get("tab") === selectedValue) return;

    window.history.replaceState(
      null,
      "",
      searchParams.pathWith({ tab: selectedValue }),
    );
  }, [searchParams, selectedValue]);

  function handleValueChange(nextValue: string) {
    window.history.replaceState(
      null,
      "",
      searchParams.pathWith({ tab: nextValue }),
    );
  }

  return (
    <Tabs value={selectedValue} onValueChange={handleValueChange} {...props} />
  );
}

function getSelectedValue(
  value: string | undefined,
  values: readonly string[],
  defaultValue: string,
) {
  return value && values.includes(value) ? value : defaultValue;
}
