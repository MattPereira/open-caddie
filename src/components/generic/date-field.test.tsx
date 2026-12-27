import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { useForm } from "react-hook-form";
import { expect, it } from "vitest";

import { Form } from "@/components/ui/form";
import { DateField } from "./date-field";

function Harness({ date }: { date: string }) {
  const form = useForm({ defaultValues: { date } });
  return (
    <Form {...form}>
      <DateField />
    </Form>
  );
}

it("names the chosen date on the field", () => {
  const html = renderToStaticMarkup(
    createElement(Harness, { date: "2027-01-15" }),
  );

  expect(html).toContain('aria-label="Date, Fri, Jan 15, 2027"');
});
