import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CourseRecordsDialog } from "./course-records-dialog";

const render = (
  trigger: ComponentProps<typeof CourseRecordsDialog>["trigger"],
) =>
  renderToStaticMarkup(
    <CourseRecordsDialog courseName="Bethpage Black" trigger={trigger}>
      records
    </CourseRecordsDialog>,
  );

describe("CourseRecordsDialog", () => {
  it("server-renders a labelled button trigger", () => {
    const html = render("labelled");

    expect(html).toMatch(/<button[^>]*aria-haspopup="dialog"/);
    expect(html).toContain("Course records</button>");
  });

  it("server-renders an icon trigger named by its aria-label", () => {
    const html = render("icon");

    const tag = html.match(/<button[^>]*aria-haspopup="dialog"[^>]*>/)?.[0];
    expect(tag).toContain('aria-label="Course records"');
    expect(html).not.toContain("Course records</button>");
  });
});
