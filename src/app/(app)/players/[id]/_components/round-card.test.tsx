import { GolfHoleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { RoundCard } from "./round-card";

const golfHoleIcon = renderToStaticMarkup(
  createElement(HugeiconsIcon, {
    icon: GolfHoleIcon,
    size: 32,
    "aria-hidden": true,
  }),
);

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

  expect(html).toContain(golfHoleIcon);
  expect(html).not.toContain("<img");
});
