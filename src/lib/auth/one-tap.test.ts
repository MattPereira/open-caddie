import { beforeEach, expect, it, vi } from "vitest";

import { oneTapClientId } from "./one-tap";

beforeEach(() => {
  vi.stubEnv("AUTH_GOOGLE_ID", "google-client");
  return () => vi.unstubAllEnvs();
});

function requestTo(host: string, cookie?: string) {
  return new Headers({ host, ...(cookie && { cookie }) });
}

it.each(["opencaddie.app", "localhost", "localhost:3000", "localhost:3100"])(
  "offers One Tap on %s",
  (host) => {
    expect(oneTapClientId(requestTo(host))).toBe("google-client");
  },
);

it.each([
  "open-caddie-git-one-tap-804-matt.vercel.app",
  "open-caddie.vercel.app",
  "www.opencaddie.app",
  "opencaddie.app.evil.test",
  "localhost.evil.test",
  "127.0.0.1:3000",
  "not a host",
])("offers none on %s, whose origin Google hasn't been given", (host) => {
  expect(oneTapClientId(requestTo(host))).toBeNull();
});

it("offers none to a request that names no host", () => {
  expect(oneTapClientId(new Headers())).toBeNull();
});

it("still offers One Tap after a log out", () => {
  expect(oneTapClientId(requestTo("opencaddie.app", "signed-out=1"))).toBe(
    "google-client",
  );
});

it("offers none on a device whose login page leads with a passkey", () => {
  expect(
    oneTapClientId(requestTo("opencaddie.app", "passkey-on-device=1")),
  ).toBeNull();
});

it.each([undefined, ""])(
  "offers none when the app has no Google client: %j",
  (clientId) => {
    vi.stubEnv("AUTH_GOOGLE_ID", clientId);

    expect(oneTapClientId(requestTo("opencaddie.app"))).toBeNull();
  },
);
