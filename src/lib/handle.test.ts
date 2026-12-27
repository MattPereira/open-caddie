import { describe, expect, it } from "vitest";
import { handleFromName } from "./handle";

describe("handleFromName", () => {
  it("lowercases and joins words with hyphens", () => {
    expect(handleFromName("Pebble Beach Golf Links")).toBe(
      "pebble-beach-golf-links",
    );
  });

  it("strips accents", () => {
    expect(handleFromName("Club de Golf Señorío")).toBe("club-de-golf-senorio");
  });

  it("collapses runs of non-alphanumerics into one hyphen", () => {
    expect(handleFromName("St. Andrews — Old Course #1")).toBe(
      "st-andrews-old-course-1",
    );
  });

  it("trims leading and trailing hyphens", () => {
    expect(handleFromName("  ...Torrey Pines!!  ")).toBe("torrey-pines");
  });

  it("caps at 50 characters", () => {
    expect(handleFromName("a".repeat(80))).toHaveLength(50);
  });
});
