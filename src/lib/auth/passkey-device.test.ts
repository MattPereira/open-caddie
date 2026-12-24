import { expect, it } from "vitest";

import { isPasskeyDevice, rememberingPasskeyDevice } from "./passkey-device";

const SIGN_IN = "/api/auth/passkey/verify-authentication";

async function cookiesSetBy(
  response: Response,
  { path = SIGN_IN, body = {}, cookie = "last-sign-in-method=magic-link" } = {},
) {
  const answered = await rememberingPasskeyDevice(
    new Request(`https://opencaddie.test${path}`, {
      method: "POST",
      headers: { cookie },
      body: JSON.stringify(body),
    }),
    async () => response,
  );
  expect(answered).toBe(response);
  return answered.headers.getSetCookie();
}

const ON_DEVICE = { response: { authenticatorAttachment: "platform" } };

it("remembers a device whose own passkey was accepted", async () => {
  expect(await cookiesSetBy(Response.json({}), { body: ON_DEVICE })).toEqual([
    "passkey-on-device=1; Max-Age=34560000; Path=/; HttpOnly; SameSite=Lax",
  ]);
});

it.each([
  {},
  { response: {} },
  { response: { authenticatorAttachment: "cross-platform" } },
])("sets nothing for an accepted answer of %j", async (body) => {
  expect(await cookiesSetBy(Response.json({}), { body })).toEqual([]);
});

it("forgets only the device after an email sign-in", async () => {
  const refused = Response.json({ code: "PASSKEY_NOT_FOUND" }, { status: 401 });

  expect(await cookiesSetBy(refused)).toEqual([
    "passkey-on-device=; Max-Age=0; Path=/",
  ]);
});

it("also forgets a last sign-in by passkey", async () => {
  const refused = Response.json({ code: "PASSKEY_NOT_FOUND" }, { status: 401 });

  expect(
    await cookiesSetBy(refused, { cookie: "last-sign-in-method=passkey" }),
  ).toEqual([
    "passkey-on-device=; Max-Age=0; Path=/",
    "last-sign-in-method=; Max-Age=0; Path=/",
  ]);
});

it.each([
  {
    refusal: "another code",
    response: () => Response.json({ code: "UNAUTHORIZED" }, { status: 401 }),
  },
  {
    refusal: "a failure with no JSON",
    response: () => new Response("Bad gateway", { status: 502 }),
  },
])("sets nothing after $refusal", async ({ response }) => {
  expect(await cookiesSetBy(response())).toEqual([]);
});

it("leaves every other endpoint alone", async () => {
  expect(
    await cookiesSetBy(Response.json({}), {
      path: "/api/auth/sign-out",
      body: ON_DEVICE,
    }),
  ).toEqual([]);
});

it("knows no passkey on a browser with no cookies", () => {
  expect(isPasskeyDevice(new Headers())).toBe(false);
});

it("knows a passkey from a last sign-in by passkey alone", () => {
  expect(
    isPasskeyDevice(new Headers({ cookie: "last-sign-in-method=passkey" })),
  ).toBe(true);
});
