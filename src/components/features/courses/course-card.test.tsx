import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { mediaCardFallbackGolfHoleIcon } from "@/test/golf-hole-icon";
import { CourseCard } from "./course-card";

it("shows the golf-hole icon when the course has no photo", () => {
  const html = renderToStaticMarkup(
    createElement(CourseCard, {
      course: {
        name: "Bethpage Black",
        rating: "77.5",
        slope: 155,
        imgUrl: null,
      },
    }),
  );

  expect(html).toContain(mediaCardFallbackGolfHoleIcon);
  expect(html).not.toContain("<img");
});
