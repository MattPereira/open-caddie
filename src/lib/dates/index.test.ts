import { describe, expect, it } from "vitest";

import {
  formatDate,
  fromIsoDate,
  parseDateOnly,
  startOfTodayUtc,
  toIsoDate,
} from ".";

describe("formatDate", () => {
  const date = new Date("2024-03-05T12:00:00.000Z");

  it.each([
    ["shorter", "03/05/24"],
    ["short", "Mar 5, 2024"],
    ["standard", "Tue, Mar 5, 2024"],
    ["long", "Tuesday, March 5, 2024"],
  ] as const)("formats the %s style", (style, expected) => {
    expect(formatDate(date, style)).toBe(expected);
  });

  it("defaults to the long style", () => {
    expect(formatDate(date)).toBe("Tuesday, March 5, 2024");
  });

  it("formats in the given locale", () => {
    expect(formatDate(date, "short", "en-GB")).toBe("5 Mar 2024");
  });

  it("reads a yyyy-mm-dd string as that calendar day", () => {
    expect(formatDate("2024-03-05", "short")).toBe("Mar 5, 2024");
  });

  it("formats in UTC whatever the time of day", () => {
    expect(formatDate("2024-03-05T23:30:00-05:00", "short")).toBe(
      "Mar 6, 2024",
    );
  });
});

describe("toIsoDate", () => {
  it("pads the month and day", () => {
    expect(toIsoDate(new Date("2024-03-05T00:00:00.000Z"))).toBe("2024-03-05");
  });

  it("uses the UTC day", () => {
    expect(toIsoDate(new Date("2024-12-31T23:59:59.999Z"))).toBe("2024-12-31");
  });
});

describe("fromIsoDate", () => {
  it("reads yyyy-mm-dd as midnight UTC", () => {
    expect(fromIsoDate("2024-03-05")).toEqual(
      new Date("2024-03-05T00:00:00.000Z"),
    );
  });

  it.each(["2024-3-5", "x2024-03-05", "2024-03-05x", "", "24-03-05"])(
    "refuses %j",
    (value) => {
      expect(fromIsoDate(value)).toBeUndefined();
    },
  );
});

describe("parseDateOnly", () => {
  it("reads yyyy-mm-dd as midnight UTC", () => {
    expect(parseDateOnly("2024-03-05")).toEqual(
      new Date("2024-03-05T00:00:00.000Z"),
    );
  });
});

describe("startOfTodayUtc", () => {
  it("is midnight UTC of the given moment's UTC day", () => {
    const now = new Date("2024-03-05T23:59:59.999Z");

    expect(startOfTodayUtc(now)).toEqual(new Date("2024-03-05T00:00:00.000Z"));
    expect(now).toEqual(new Date("2024-03-05T23:59:59.999Z"));
  });
});
