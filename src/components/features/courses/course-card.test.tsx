import { GolfHoleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { CourseCard } from "./course-card";

const golfHoleIcon = renderToStaticMarkup(
  createElement(HugeiconsIcon, {
    icon: GolfHoleIcon,
    size: 32,
    "aria-hidden": true,
  }),
);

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

  expect(html).toContain(golfHoleIcon);
  expect(html).not.toContain("<img");
});
