import { afterEach, expect, it, vi } from "vitest";

const cookieStore = new Map<string, string>();

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      cookieStore.has(name)
        ? { name, value: cookieStore.get(name) }
        : undefined,
  }),
}));

const { getPlayerDateOf, getPlayerToday } = await import("./server");

afterEach(() => {
  cookieStore.clear();
  vi.useRealTimers();
});

it("is the Player's local date, from the timezone cookie", async () => {
  vi.useFakeTimers({ now: new Date("2030-06-16T06:30:00Z") });
  cookieStore.set("time-zone", "America/Los_Angeles");

  expect(await getPlayerToday()).toEqual(new Date("2030-06-15T00:00:00Z"));
});

it("is the UTC date when the Player has no timezone cookie", async () => {
  vi.useFakeTimers({ now: new Date("2030-06-16T06:30:00Z") });

  expect(await getPlayerToday()).toEqual(new Date("2030-06-16T00:00:00Z"));
});

it("is the Player's local date of a past moment", async () => {
  cookieStore.set("time-zone", "America/Los_Angeles");

  expect(await getPlayerDateOf(new Date("2030-01-02T06:30:00Z"))).toEqual(
    new Date("2030-01-01T00:00:00Z"),
  );
});
