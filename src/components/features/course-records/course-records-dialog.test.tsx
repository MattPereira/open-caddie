import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CourseRecordsDialog } from "./course-records-dialog";

const render = (trigger: "button" | "icon") =>
  renderToStaticMarkup(
    <CourseRecordsDialog courseName="Bethpage Black" trigger={trigger}>
      records
    </CourseRecordsDialog>,
  );

describe("CourseRecordsDialog", () => {
  it("server-renders a labelled button trigger", () => {
    const html = render("button");

    expect(html).toMatch(/<button[^>]*aria-haspopup="dialog"/);
    expect(html).toContain("Course records</button>");
  });

  it("server-renders an icon trigger named by its aria-label", () => {
    const html = render("icon");

    expect(html).toMatch(
      /<button[^>]*aria-label="Course records"[^>]*aria-haspopup="dialog"|<button[^>]*aria-haspopup="dialog"[^>]*aria-label="Course records"/,
    );
    expect(html).not.toContain("Course records</button>");
  });
});
