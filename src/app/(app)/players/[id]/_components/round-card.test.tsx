import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { mediaCardFallbackGolfHoleIcon } from "@/test/golf-hole-icon";
import { RoundCard } from "./round-card";

it("shows the golf-hole icon when the course has no photo", () => {
  const html = renderToStaticMarkup(
    createElement(RoundCard, {
      round: {
        date: "2026-06-01",
        courseName: "Bethpage Black",
        courseImgUrl: null,
        totalStrokes: 82,
        totalPutts: 31,
      },
    }),
  );

  expect(html).toContain(mediaCardFallbackGolfHoleIcon);
  expect(html).not.toContain("<img");
});
