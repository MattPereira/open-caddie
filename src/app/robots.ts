import type { MetadataRoute } from "next";

// A crawler hit on any page that reads Postgres wakes the Neon compute, so only
// the home page and OG images (for link previews) are crawlable (ADR 0009).
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/$", "/opengraph-image", "/*/opengraph-image"],
      disallow: "/",
    },
  };
}
