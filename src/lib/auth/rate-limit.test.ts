import { beforeEach, expect, it, vi } from "vitest";

const counted = vi.hoisted(() => ({ keys: [] as string[] }));

vi.mock("@/db", () => ({
  db: {
    insert: () => ({
      values: ({ key }: { key: string }) => {
        counted.keys.push(key);
        return {
          onConflictDoUpdate: () => ({ returning: async () => [{ key }] }),
        };
      },
    }),
  },
}));

beforeEach(() => {
  counted.keys = [];
  vi.resetModules();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("TEST", "");
});

async function keyCountedFor(headers: Record<string, string>) {
  const { limitServerCall } = await import("./rate-limit");
  await limitServerCall({
    path: "/sign-in/magic-link",
    headers: new Headers(headers),
    context: { options: {} },
  } as Parameters<typeof limitServerCall>[0]);
  return counted.keys;
}

it("counts a browser by the address Vercel gives", async () => {
  expect(await keyCountedFor({ "x-forwarded-for": "192.0.2.1" })).toEqual([
    "192.0.2.1|/sign-in/magic-link",
  ]);
});

it.each<Record<string, string>>([
  {},
  { "x-forwarded-for": "192.0.2.1, 192.0.2.2" },
])(
  "counts requests with no single address together, under Better Auth's key: %j",
  async (headers) => {
    expect(await keyCountedFor(headers)).toEqual([
      "no-trusted-ip|/sign-in/magic-link",
    ]);
  },
);
