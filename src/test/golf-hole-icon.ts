import { GolfHoleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

export const mediaCardFallbackGolfHoleIcon = renderToStaticMarkup(
  createElement(HugeiconsIcon, {
    icon: GolfHoleIcon,
    size: 32,
    "aria-hidden": true,
  }),
);
