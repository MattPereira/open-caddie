import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { mediaCardFallbackGolfHoleIcon } from "@/test/golf-hole-icon";
import { EventCard } from "./event-card";

it("shows the golf-hole icon when the course has no photo", () => {
  const html = renderToStaticMarkup(
    createElement(EventCard, {
      event: {
        date: "2026-06-01",
        courseName: "Bethpage Black",
        courseImgUrl: null,
      },
    }),
  );

  expect(html).toContain(mediaCardFallbackGolfHoleIcon);
  expect(html).not.toContain("<img");
});
