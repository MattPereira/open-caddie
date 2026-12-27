import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GolfHoleIcon } from "@hugeicons/core-free-icons";
import { describe, expect, it } from "vitest";

import { mediaCardFallbackGolfHoleIcon } from "@/test/golf-hole-icon";

import { MediaCard } from "./media-card";

function render(props: Parameters<typeof MediaCard>[0]) {
  return renderToStaticMarkup(createElement(MediaCard, props));
}

describe("MediaCard", () => {
  it("is a link when it has an href", () => {
    const html = render({
      fallbackIcon: GolfHoleIcon,
      header: "Bethpage Black",
      href: "/courses/bethpage-black",
    });

    expect(html).toContain('href="/courses/bethpage-black"');
    expect(html).not.toContain("<button");
  });

  it("is a button when it has only an onClick", () => {
    const html = render({
      fallbackIcon: GolfHoleIcon,
      header: "Bethpage Black",
      onClick: () => {},
    });

    expect(html).toContain('<button type="button"');
    expect(html).not.toContain("href=");
  });

  it("is neither a link nor a button without an href or onClick", () => {
    const html = render({ fallbackIcon: GolfHoleIcon, header: "Bethpage" });

    expect(html).not.toContain("<button");
    expect(html).not.toContain("href=");
  });

  it("shows the photo instead of the fallback icon when it has one", () => {
    const html = render({
      fallbackIcon: GolfHoleIcon,
      imageUrl: "/bethpage.jpg",
      imageAlt: "Bethpage Black",
      header: "Bethpage Black",
    });

    expect(html).toContain('alt="Bethpage Black"');
    expect(html).not.toContain("<svg");
  });

  it("shows the fallback icon when it has no photo", () => {
    const html = render({
      fallbackIcon: GolfHoleIcon,
      header: "Bethpage Black",
    });

    expect(html).toContain(mediaCardFallbackGolfHoleIcon);
    expect(html).not.toContain("<img");
  });

  it("gives a photo with no alt text an empty alt", () => {
    const html = render({
      fallbackIcon: GolfHoleIcon,
      imageUrl: "/bethpage.jpg",
    });

    expect(html).toContain('alt=""');
  });

  it("keeps a badge's own variant", () => {
    const html = render({
      fallbackIcon: GolfHoleIcon,
      badges: [{ label: "Live", variant: "secondary" }],
    });

    expect(html).toContain('data-variant="secondary"');
  });

  it("draws the media it is given in place of a photo", () => {
    const html = render({
      media: createElement("span", { "data-testid": "logo" }),
      header: "Mulligan Mafia",
    });

    expect(html).toContain('data-testid="logo"');
    expect(html).not.toContain("<img");
  });

  it("shows its title, body, badges and end slot", () => {
    const html = render({
      fallbackIcon: GolfHoleIcon,
      header: "Bethpage Black",
      badges: [{ label: "Live" }],
      endSlot: createElement("span", null, "12'"),
      children: createElement("p", null, "4 rounds"),
    });

    expect(html).toContain('data-slot="card-title"');
    expect(html).toContain("Bethpage Black");
    expect(html).toContain("4 rounds");
    expect(html).toContain('data-slot="badge" data-variant="outline"');
    expect(html).toContain("Live");
    expect(html).toContain("12&#x27;");
  });

  it("leaves out the title and badges when it has none", () => {
    const html = render({ fallbackIcon: GolfHoleIcon });

    expect(html).not.toContain('data-slot="card-title"');
    expect(html).not.toContain('data-slot="badge"');
  });
});
