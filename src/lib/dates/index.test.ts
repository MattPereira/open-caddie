import { afterEach, describe, expect, it, vi } from "vitest";

import {
  formatDate,
  fromIsoDate,
  parseDateOnly,
  startOfTodayIn,
  toIsoDate,
} from ".";

describe("formatDate", () => {
  const date = new Date("2024-03-05T12:00:00.000Z");

  it.each([
    ["shorter", "03/05/24"],
    ["short", "Mar 5, 2024"],
    ["standard", "Tue, Mar 5, 2024"],
    ["long", "Tuesday, March 5, 2024"],
    ["month", "March"],
    ["monthDay", "Mar 5"],
    ["weekday", "Tuesday"],
    ["weekdayMonthDay", "Tuesday, March 5"],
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

describe("startOfTodayIn", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ["UTC", "2024-03-05T23:59:59.999Z", "2024-03-05"],
    ["America/Los_Angeles", "2024-03-06T07:30:00.000Z", "2024-03-05"],
    ["America/Los_Angeles", "2024-03-06T08:00:00.000Z", "2024-03-06"],
    ["Australia/Sydney", "2024-03-05T13:30:00.000Z", "2024-03-06"],
    ["Australia/Sydney", "2024-03-05T12:59:59.999Z", "2024-03-05"],
    ["Pacific/Kiritimati", "2024-12-31T10:00:00.000Z", "2025-01-01"],
  ])("in %s at %s is midnight UTC of %s", (timeZone, now, today) => {
    expect(startOfTodayIn(timeZone, new Date(now))).toEqual(
      new Date(`${today}T00:00:00.000Z`),
    );
  });

  it.each([
    ["no timezone", undefined],
    ["an empty timezone", ""],
    ["an unknown timezone", "Mars/Olympus_Mons"],
  ])("falls back to UTC, not the server's timezone, for %s", (_, timeZone) => {
    vi.stubEnv("TZ", "Pacific/Kiritimati");

    expect(
      startOfTodayIn(timeZone, new Date("2024-03-05T23:30:00.000Z")),
    ).toEqual(new Date("2024-03-05T00:00:00.000Z"));
  });

  it("leaves the moment it was given untouched", () => {
    const now = new Date("2024-03-05T23:59:59.999Z");

    startOfTodayIn("Asia/Tokyo", now);

    expect(now).toEqual(new Date("2024-03-05T23:59:59.999Z"));
  });
});
